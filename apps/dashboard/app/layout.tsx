import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'HookPilot — Webhook delivery dashboard',
  description: 'Manage HookPilot workspaces, environments, API keys, and webhook destinations.',
  applicationName: 'HookPilot',
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#eef2f4' },
    { media: '(prefers-color-scheme: dark)', color: '#081217' },
  ],
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className="bg-paper"><body>{children}</body></html>
}
