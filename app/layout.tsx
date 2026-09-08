import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { Analytics } from '@vercel/analytics/next'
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
  title: { default: 'Trends WD Size Chart', template: '%s | Trends WD Size Chart' },
  description: 'Manage women and kids garment size charts with measurements, status workflow, and PNG export.',
  applicationName: 'Trends WD Size Chart',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const isProd = process.env.NODE_ENV === 'production'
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
        {isProd ? <SpeedInsights /> : null}
        {isProd ? <Analytics /> : null}
      </body>
    </html>
  )
}
