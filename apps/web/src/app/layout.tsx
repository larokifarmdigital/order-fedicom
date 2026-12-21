import type { Metadata, Viewport } from 'next';
import { GeistMono } from 'geist/font/mono';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { Providers } from '@/shared/providers/Providers';
import './globals.css';

// Fuentes locales (en el repo o en node_modules): ni al compilar ni al usar la web hace falta internet.
// Gilroy: la de la marca Larokifarm (la misma que su backoffice).
const gilroy = localFont({
  src: [
    { path: '../shared/assets/fonts/Gilroy-Regular.ttf', weight: '100 600', style: 'normal' },
    { path: '../shared/assets/fonts/Gilroy-Black.ttf', weight: '700 900', style: 'normal' },
  ],
  variable: '--fuente-gilroy',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Larokifarm · Pedidos',
  description: 'Pedidos de las farmacias a Larokifarm',
};

export const viewport: Viewport = { themeColor: '#1265b5' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={`${gilroy.variable} ${GeistMono.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
