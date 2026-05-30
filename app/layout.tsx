import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import Link from 'next/link';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { ThemeProvider } from '@/components/ThemeProvider';
import { ThemeToggle } from '@/components/ThemeToggle';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'ETF Screener',
  description: 'Screen and compare NSE-listed ETFs.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.className} bg-white dark:bg-[#0f1117] text-gray-900 dark:text-white min-h-screen`}>
        <ThemeProvider>
          <header className="border-b border-gray-200 dark:border-gray-800/80 bg-white/95 dark:bg-[#0a0d13]/95 backdrop-blur-sm sticky top-0 z-40">
            <div className="max-w-7xl mx-auto px-4 py-3.5 flex items-center justify-between">
              <Link href="/" className="text-lg font-bold text-gray-900 dark:text-white tracking-tight">
                ETF Screener
              </Link>
              <nav className="flex items-center gap-1 text-sm">
                <Link href="/" className="px-3 py-1.5 rounded-lg text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5 transition-all font-medium">Screener</Link>
                <Link href="/compare" className="px-3 py-1.5 rounded-lg text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5 transition-all font-medium">Compare</Link>
                <ThemeToggle />
              </nav>
            </div>
          </header>
          <main className="max-w-7xl mx-auto px-4 py-6">
            <NuqsAdapter>{children}</NuqsAdapter>
          </main>
          <footer className="border-t border-gray-200 dark:border-gray-800 mt-12 py-6 text-center text-xs text-gray-500 dark:text-gray-600">
            Data: Yahoo Finance (.NS) · AMFI India · NSE ETFs only
          </footer>
        </ThemeProvider>
      </body>
    </html>
  );
}
