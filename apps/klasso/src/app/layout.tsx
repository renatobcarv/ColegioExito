import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Klasso', template: '%s · Klasso' },
  description: 'Klasso — gestão comercial da TEC Mais Valparaíso de Goiás',
  robots: { index: false, follow: false },
  icons: { icon: '/brand/symbol.svg' },
};
export const viewport: Viewport = { themeColor: '#0C1729', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
