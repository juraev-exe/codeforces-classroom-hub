import './globals.css';
import './liquid-glass.css';
import { LiquidBackground } from '@/components/LiquidBackground';
import { AppNav } from '@/components/AppNav';
import { CommandPalette } from '@/components/CommandPalette';
import { ThemeProvider } from '@/components/ThemeProvider';
import { PageGate, SessionProvider } from '@/components/SessionProvider';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Codeforces Classroom Hub | Live Student Telemetry',
  description: 'Track student problem solving, contest ratings, and Codeforces telemetry in real-time.',
  icons: {
    icon: '/favicon.svg',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="theme-glass min-h-screen bg-background text-zinc-100 font-sans antialiased selection:bg-blue-500/30 selection:text-blue-100">
        <ThemeProvider>
         <SessionProvider>
          <LiquidBackground />
          <CommandPalette />
          <div className="flex flex-col min-h-screen print:min-h-0">
            <AppNav />
            <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 print:p-0 print:m-0 print:max-w-none">
              <PageGate>{children}</PageGate>
            </main>
            <footer className="mt-auto border-t border-white/[0.08] bg-white/[0.02] backdrop-blur-xl py-4 text-xs text-zinc-500 print:hidden">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500/90" />
                  <span className="font-medium text-zinc-400">Codeforces Classroom Hub</span>
                  <span className="text-zinc-700">&middot;</span>
                  <span className="text-zinc-500">Academic Telemetry</span>
                </div>
                <p className="text-zinc-500 text-xs tabular-nums">
                  Live Codeforces API &middot; {new Date().getFullYear()}
                </p>
              </div>
            </footer>
          </div>
         </SessionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
