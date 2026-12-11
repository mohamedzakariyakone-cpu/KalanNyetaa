import './globals.css'
import MobileShell from '@/components/MobileShell'
import Sidebar from '@/components/Sidebar'
import ServiceWorkerRegister from '@/components/ServiceWorkerRegister' // Enregistrement du Service Worker
import PWAInstallPrompt from '@/components/PWAInstallPrompt' // Invite d'installation PWA
import RealtimeSyncInit from '@/components/RealtimeSyncInit'
import ConnectionStatus from '@/components/ConnectionStatus'
import { Inter } from 'next/font/google'
import { YearProvider } from '@/context/YearContext'
import type { Metadata, Viewport } from 'next'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })

export const metadata: Metadata = {
  title: 'KalanNyetaa - Gestion Scolaire',
  description: 'Application d\'intelligence financière and de gestion pour l\'école KalanNyetaa',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'KalanNyetaa',
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: '#F8FAFC',
  colorScheme: 'light', 
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html 
      lang="fr" 
      className={`${inter.variable} font-sans light`} 
      style={{ colorScheme: 'light' }}
      data-theme="light"
    >
      <body className="!bg-[#F8FAFC] !text-slate-900 bg-[#F8FAFC] text-slate-900 antialiased min-h-screen select-none md:select-auto">
        
        {/* Script léger bloquant le menu contextuel d'appui long uniquement sur mobile/tactile */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              document.addEventListener('contextmenu', function(e) {
                if (window.matchMedia('(hover: none) and (pointer: coarse)').matches) {
                  const tag = e.target && e.target.tagName;
                  if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
                    e.preventDefault();
                  }
                }
              }, { passive: false });
            `,
          }}
        />

        {/* ⚙️ Initialisation discrète de la PWA (Enregistrement du service worker en arrière-plan) */}
        <ServiceWorkerRegister />

        <YearProvider>
          <MobileShell>
            {/* L'enveloppe de classe pour le ciblage CSS */}
            <div className="app-sidebar">
              <Sidebar /> 
            </div>
            
            {/* CORRECTION : Utilisation directe de [&:has(#role-selection-page)]:md:pl-0 et [&:has(#login-page)]:md:pl-0
              Cela force instantanément le padding à 0 si l'une des deux pages est présente à l'écran, 
              annulant parfaitement le décalage provoqué par la barre latérale sur PC.
            */}
            <div className="admin-content flex-1 pb-28 md:pb-0 md:pl-72 [&:has(#role-selection-page)]:md:pl-0 [&:has(#login-page)]:md:pl-0 transition-all duration-150">
              {children}
            </div>
          </MobileShell>
          
          {/* 📲 Popup / Bannière de téléchargement PWA personnalisée */}
          <ConnectionStatus />
          <PWAInstallPrompt />
          <RealtimeSyncInit />
        </YearProvider>

      </body>
    </html>
  )
}