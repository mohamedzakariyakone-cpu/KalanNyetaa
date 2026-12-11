import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { ROLES_CONFIG, type RoleType } from './app/config/roles'

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  })

  const url = request.nextUrl.clone()
  const pathname = url.pathname

  // Autoriser la page /offline sans redirection serveur
  if (pathname === '/offline') {
    return response
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: ({
        get(name: string) {
          return request.cookies.get(name)?.value
        },
        set(name: string, value: string, options?: any) {
          try {
            ;(response as any).cookies.set(name, value, options)
          } catch {
            ;(response as any).cookies.set({ name, value, ...options })
          }
        },
        delete(name: string, options?: any) {
          try {
            ;(response as any).cookies.delete(name)
          } catch {
            ;(response as any).cookies.set(name, '', { ...(options || {}), expires: new Date(0) })
          }
        },
      } as unknown) as any,
    }
  )

  let user: any = null
  try {
    const { data } = await supabase.auth.getUser()
    user = data?.user ?? null
  } catch {
    // En cas d'erreur réseau temporaire côté serveur, laisser passer sans crash 500
    return response
  }

  const redirectWithCookies = (target: URL) => {
    const redirectResponse = NextResponse.redirect(target)
    response.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie)
    })
    return redirectResponse
  }

  // 🔒 CAS 1 : L'UTILISATEUR N'EST PAS CONNECTÉ À SUPABASE
  if (!user) {
    if (pathname !== '/login') {
      url.pathname = '/login'
      if (pathname !== '/') {
        url.searchParams.set('redirect', pathname)
      }
      return redirectWithCookies(url)
    }
    return response
  }

  // ✅ CAS 2 : L'UTILISATEUR EST BIEN CONNECTÉ À SUPABASE
  if (pathname === '/login') {
    return redirectWithCookies(new URL('/', request.url))
  }

  // 🔐 PROTECTION SUPER ADMIN (/super_admin et éventuel alias /super-admin)
  if (pathname.startsWith('/super_admin') || pathname.startsWith('/super-admin')) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle()

    if (profile?.role !== 'super_admin') {
      return redirectWithCookies(new URL('/dashboard', request.url))
    }

    if (pathname.startsWith('/super-admin')) {
      return redirectWithCookies(new URL('/super_admin', request.url))
    }

    return response
  }

  // 🔐 SÉCURITÉ DES RÔLES LOCAUX (PROTECTION ANTI-FORÇAGE D'URL)
  const userRoleCookie = request.cookies.get('userRole')?.value as RoleType | undefined

  if (pathname !== '/' && !userRoleCookie) {
    return redirectWithCookies(new URL('/', request.url))
  }

  if (userRoleCookie && pathname !== '/') {
    const roleConfig = ROLES_CONFIG[userRoleCookie]

    if (roleConfig) {
      const isPageAllowed = roleConfig.allowedPages.some(
        (allowedPath) => pathname === allowedPath || pathname.startsWith(`${allowedPath}/`)
      )

      if (!isPageAllowed) {
        return redirectWithCookies(new URL('/dashboard', request.url))
      }
    }
  }

  return response
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|manifest\\.json|sw\\.js|swe-worker|swe-worker-.*\\.js|swe-worker-.*|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
