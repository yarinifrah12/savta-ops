import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || 'https://masoudi.lee-bar.co.il'),
  title: 'סבתא מסעודי',
  description: 'מערכת הזמנות ללקוחות עסקיים',
  openGraph: { title: 'סבתא מסעודי', description: 'מערכת הזמנות ללקוחות עסקיים', images: ['/logo.png'], locale: 'he_IL', type: 'website' },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#3b1f14' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Amatic+SC:wght@700&family=Assistant:wght@400;600;700&display=swap"
        />
      </head>
      <body>
        <a className="skip" href="#main">
          דילוג לתוכן
        </a>
        {children}
      </body>
    </html>
  );
}
