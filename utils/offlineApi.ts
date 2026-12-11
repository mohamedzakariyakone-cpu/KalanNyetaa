import {
  supabase,
  notifyOfflineWriteBlocked,
  isNetworkFailureError,
  OFFLINE_WRITE_MESSAGE,
} from '@/utils/supabase'
import { getCacheInvalidationManager } from '@/utils/cacheInvalidation'
import { getLocalCache, setLocalCache } from '@/utils/offlineStorage'

export type OfflineFetchResult<T = any> = {
  data: T | null
  error: any
  isFromCache?: boolean
  isOffline?: boolean
}

export type OfflineFetchOptions = {
  cacheOnOnline?: boolean
  cacheDuration?: number // en secondes
  forceRefresh?: boolean
}

/**
 * Récupère toutes les lignes d'une requête Supabase en paginant automatiquement
 * par tranches de 1000 lignes (contourne la limite par défaut de PostgREST).
 */
export async function fetchAllRows<T = any>(
  buildQuery: (from: number, to: number) => Promise<{ data: T[] | null; error: any }>,
  pageSize = 1000
): Promise<{ data: T[] | null; error: any }> {
  const allRows: T[] = []
  let from = 0

  while (true) {
    const to = from + pageSize - 1
    const { data, error } = await buildQuery(from, to)
    if (error) {
      return { data: allRows.length > 0 ? allRows : null, error }
    }
    const batch = data || []
    allRows.push(...batch)
    if (batch.length < pageSize) {
      break
    }
    from += pageSize
  }

  return { data: allRows, error: null }
}

/**
 * Lecture résiliente Offline-First :
 * - Hors-ligne : renvoie immédiatement le cache IndexedDB (zéro page d'erreur, expérience native)
 * - En ligne : récupère Supabase et met à jour le cache IndexedDB ; en cas de coupure réseau, retombe sur le cache
 */
export async function offlineFetch<T = any>(
  cacheKey: string,
  fetchFn: () => Promise<OfflineFetchResult<T>>,
  options?: OfflineFetchOptions
): Promise<OfflineFetchResult<T>> {
  const cacheOnOnline = options?.cacheOnOnline !== false
  const cacheDuration = options?.cacheDuration ?? 7 * 24 * 3600

  // 1. Si le navigateur est hors-ligne, lire immédiatement depuis IndexedDB
  if (typeof window !== 'undefined' && !navigator.onLine) {
    try {
      const cached = await getLocalCache<T>(cacheKey, { allowStale: true })
      if (cached !== undefined) {
        return {
          data: cached,
          error: null,
          isFromCache: true,
          isOffline: true,
        }
      }
    } catch {
      // Continuer vers fallback propre
    }

    return {
      data: null,
      error: null,
      isFromCache: false,
      isOffline: true,
    }
  }

  // 2. En ligne : tenter la requête réseau et sauvegarder en cache IndexedDB
  try {
    const result = await fetchFn()

    if (!result.error && result.data !== null && result.data !== undefined) {
      if (cacheOnOnline && typeof window !== 'undefined') {
        setLocalCache(cacheKey, result.data, { expiresIn: cacheDuration }).catch(() => {})
      }
      return {
        ...result,
        isFromCache: false,
        isOffline: false,
      }
    }

    // Si la requête renvoie une erreur réseau (ex: Wi-Fi connecté sans Internet), basculer sur le cache
    if (result.error && isNetworkFailureError(result.error) && typeof window !== 'undefined') {
      const cached = await getLocalCache<T>(cacheKey, { allowStale: true })
      if (cached !== undefined) {
        return {
          data: cached,
          error: null,
          isFromCache: true,
          isOffline: true,
        }
      }
    }

    return result
  } catch (error) {
    if (typeof window !== 'undefined') {
      try {
        const cached = await getLocalCache<T>(cacheKey, { allowStale: true })
        if (cached !== undefined) {
          return {
            data: cached,
            error: null,
            isFromCache: true,
            isOffline: true,
          }
        }
      } catch {
        // Ignorer l'erreur IndexedDB
      }
    }

    return {
      data: null,
      error,
      isOffline: typeof navigator !== 'undefined' ? !navigator.onLine : false,
    }
  }
}

export type OfflineWriteAction = 'INSERT' | 'UPDATE' | 'DELETE' | 'UPSERT'

export type OfflineWriteParams<T = any> = {
  table: string
  action: OfflineWriteAction
  payload: T
  options?: {
    keyColumn?: string
    keyValue?: string | number
    returning?: string[]
  }
  cacheKey?: string
  optimisticUpdate?: () => void
}

export type OfflineWriteResult<T = any> = {
  data: T | null
  error: any
  offline?: boolean
}

/**
 * Écriture strictement en ligne (aucune file d'attente hors-ligne) :
 * - Si hors-ligne ou erreur réseau : bloque immédiatement l'enregistrement,
 *   n'applique pas de fausse mise à jour optimiste, et affiche l'alerte de connexion requise.
 * - Si succès serveur : applique la mise à jour locale et invalide les caches.
 */
export async function offlineWrite<T = any>(
  params: OfflineWriteParams<T>
): Promise<OfflineWriteResult<T>> {
  // Blocage strict hors-ligne : aucune donnée mise en attente
  if (typeof window !== 'undefined' && !navigator.onLine) {
    notifyOfflineWriteBlocked()
    return {
      data: null,
      error: {
        code: 'OFFLINE_WRITE_BLOCKED',
        message: OFFLINE_WRITE_MESSAGE,
      },
      offline: true,
    }
  }

  try {
    let response: any

    if (params.action === 'INSERT') {
      response = await supabase
        .from(params.table)
        .insert(Array.isArray(params.payload) ? params.payload : [params.payload])
    } else if (params.action === 'UPDATE') {
      const keyColumn = params.options?.keyColumn ?? 'id'
      const keyValue = params.options?.keyValue

      if (keyValue === undefined || keyValue === null) {
        throw new Error('Missing keyValue for update')
      }

      response = await supabase
        .from(params.table)
        .update(params.payload)
        .eq(keyColumn, keyValue)
    } else if (params.action === 'DELETE') {
      const keyColumn = params.options?.keyColumn ?? 'id'
      const keyValue = params.options?.keyValue

      if (keyValue === undefined || keyValue === null) {
        throw new Error('Missing keyValue for delete')
      }

      response = await supabase.from(params.table).delete().eq(keyColumn, keyValue)
    } else if (params.action === 'UPSERT') {
      response = await supabase.from(params.table).upsert(params.payload)
    }

    if (response?.error) {
      if (isNetworkFailureError(response.error)) {
        notifyOfflineWriteBlocked()
        return {
          data: null,
          error: response.error,
          offline: true,
        }
      }
      throw response.error
    }

    // Appliquer la mise à jour UI uniquement une fois confirmée par Supabase
    if (params.optimisticUpdate) {
      params.optimisticUpdate()
    }

    const manager = getCacheInvalidationManager()
    if (params.cacheKey) {
      manager.invalidateKeys([params.cacheKey], `realtime:${params.table}`)
    }
    manager.invalidatePattern(new RegExp(`^${params.table}(?:[:_]|$)`), `realtime:${params.table}`)

    return {
      data: response?.data ?? (params.payload as T),
      error: null,
      offline: false,
    }
  } catch (error) {
    if (isNetworkFailureError(error)) {
      notifyOfflineWriteBlocked()
      return {
        data: null,
        error,
        offline: true,
      }
    }

    console.error(`Write error for ${params.table}:`, error)
    return {
      data: null,
      error,
      offline: false,
    }
  }
}
