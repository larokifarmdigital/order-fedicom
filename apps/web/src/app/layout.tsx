import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import type { ReactNode } from 'react';
import { Providers } from '@/shared/providers/Providers';
import './globals.css';

// next/font descarga la fuente al compilar y la sirve desde nuestro servidor: no hace falta internet en la VPN.
const inter = Inter({ subsets: ['latin'], variable: '--fuente-inter', display: 'swap' });

export const metadata: Metadata = {
  title: 'Larokifarm · Pedidos',
  description: 'Pedidos de las farmacias a Larokifarm',
};

export const viewport: Viewport = { themeColor: '#135a3b' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={inter.variable}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
