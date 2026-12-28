'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Trophy,
  Users,
  Calendar,
  BarChart3,
  Bot,
  ArrowLeft,
  Home,
  Compass,
} from 'lucide-react';

export default function NotFound() {
  const router = useRouter();

  const quickLinks = [
    {
      href: '/',
      title: 'Dashboard Overview',
      desc: 'Live telemetry, classroom feed and activity',
      icon: LayoutDashboard,
    },
    {
      href: '/students',
      title: 'Students Directory',
      desc: 'Enrolled students, handles and ratings',
      icon: Users,
    },
    {
      href: '/leaderboard',
      title: 'Class Leaderboard',
      desc: 'Rankings, rating tiers and top solvers',
      icon: Trophy,
    },
    {
      href: '/contests',
      title: 'Contest Schedule',
      desc: 'Upcoming Codeforces rounds and timers',
      icon: Calendar,
    },
    {
      href: '/analytics',
      title: 'Classroom Analytics',
      desc: 'Rating distributions and progress trends',
      icon: BarChart3,
    },
    {
      href: '/telegram',
      title: 'Telegram Bot Hub',
      desc: 'Live notifications and bot commands',
      icon: Bot,
    },
  ];

  return (
    <div className="min-h-[75vh] flex flex-col items-center justify-center py-10 px-4">
      <div className="w-full max-w-3xl glass-panel rounded-2xl p-8 sm:p-10 text-center space-y-8">
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-white/[0.04] border border-white/[0.08] text-zinc-400 text-xs font-medium font-mono">
            HTTP 404
          </div>

          <div className="space-y-2">
            <h1 className="text-5xl sm:text-6xl font-medium font-mono tracking-tight text-white tabular-nums">
              404
            </h1>
            <h2 className="text-xl font-medium text-white flex items-center justify-center gap-2">
              <Compass className="w-5 h-5 text-zinc-400" strokeWidth={1.5} />
              Page not found
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto leading-relaxed">
              The page, student profile, or route you are looking for does not exist or has moved.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              onClick={() => router.back()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1a1e28] hover:bg-[#222734] text-zinc-200 hover:text-white border border-white/10 text-xs font-medium transition-colors"
            >
              <ArrowLeft className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
              <span>Go back</span>
            </button>

            <Link
              href="/"
              className="btn-primary px-5 py-2"
            >
              <Home className="w-4 h-4" strokeWidth={1.5} />
              <span>Return to dashboard</span>
            </Link>
          </div>
        </div>

        <div className="pt-6 border-t border-white/[0.08] text-left space-y-3">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="font-medium text-zinc-300">Active sections</span>
            <span className="text-xs text-zinc-500">Select to navigate</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {quickLinks.map((link) => {
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className="group p-3 rounded-xl bg-[#161a24] border border-white/[0.08] hover:border-white/[0.16] transition-colors block"
                >
                  <div className="flex items-center gap-2.5 mb-1">
                    <div className="w-7 h-7 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
                    </div>
                    <span className="text-xs font-medium text-zinc-100 group-hover:text-white transition-colors truncate">
                      {link.title}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 line-clamp-1 pl-9">
                    {link.desc}
                  </p>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
