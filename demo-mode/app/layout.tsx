import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import LayoutContent from '@/components/LayoutContent'
import ThemeInit from '@/components/ThemeInit'
import { AuthProvider } from '@/context/AuthContext'
import { BusinessProfileProvider } from '@/context/BusinessProfileContext'
import { SizeVariantsProvider } from '@/context/SizeVariantsContext'
import { MeasurementFieldsProvider } from '@/context/MeasurementFieldsContext'

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
})

export const maxDuration = 60

export const metadata: Metadata = {
  title: { default: 'Trends WD Size Chart (Demo)', template: '%s | Trends WD Size Chart (Demo)' },
  description:
    'Demo Mode — manage women and kids garment size charts offline with browser-local sample data.',
  applicationName: 'Trends WD Size Chart (Demo)',
  icons: {
    icon: '/favicon.png',
    apple: '/favicon.png',
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={inter.className} suppressHydrationWarning>
        <ThemeInit />
        <AuthProvider>
          <BusinessProfileProvider>
            <SizeVariantsProvider>
              <MeasurementFieldsProvider>
                <LayoutContent>{children}</LayoutContent>
              </MeasurementFieldsProvider>
            </SizeVariantsProvider>
          </BusinessProfileProvider>
        </AuthProvider>
      </body>
    </html>
  )
}
