import './globals.css';
import '@fontsource-variable/inter';
import type { Metadata, Viewport } from 'next';
import AppShell from './shell';

export const metadata: Metadata = { title: 'MOV Monitor · PENRO Cagayan' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
