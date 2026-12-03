import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'TEC Mais · Gestão comercial', template: '%s · TEC Mais' },
  description: 'Gestão comercial da TEC Mais Valparaíso de Goiás',
  robots: { index: false, follow: false },
  icons: { icon: '/brand/icon.png' },
};
export const viewport: Viewport = { themeColor: '#07093D', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
