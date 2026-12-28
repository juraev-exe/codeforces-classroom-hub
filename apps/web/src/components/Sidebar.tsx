'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from '@/components/SessionProvider';
import { getAuthHeaders } from '@/lib/api';
import { pageAllowed } from '@/lib/page-access';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  Trophy,
  Calendar,
  BarChart3,
  Bot,
  Link2,
  Menu,
  X,
  ExternalLink,
  Settings,
  BookOpen,
  Code2,
  Compass,
  Search,
  Activity,
  MessageCircleQuestion,
  LogIn,
} from 'lucide-react';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  badgeTone?: 'emerald' | 'neutral';
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const navGroups: NavGroup[] = [
  {
    title: 'Core',
    items: [
      { href: '/', label: 'Dashboard', icon: LayoutDashboard },
      { href: '/activity', label: 'Class Activity', icon: Activity },
      { href: '/questions', label: 'Questions', icon: MessageCircleQuestion },
      { href: '/students', label: 'Students', icon: Users },
      { href: '/classes', label: 'Classes', icon: GraduationCap },
      { href: '/leaderboard', label: 'Leaderboard', icon: Trophy },
    ],
  },
  {
    title: 'Training & Competition',
    items: [
      { href: '/assignments', label: 'Problem Sets', icon: BookOpen },
      { href: '/solutions', label: 'Solved Archive', icon: Code2 },
      { href: '/contests', label: 'Contests', icon: Calendar },
      { href: '/analytics', label: 'AI Analytics', icon: BarChart3 },
    ],
  },
  {
    title: 'System & Tools',
    items: [
      { href: '/login', label: 'Sign In', icon: LogIn },
      { href: '/join', label: 'Join a Class', icon: Link2 },
      { href: '/showcase', label: 'Product Tour', icon: Compass },
      { href: '/telegram', label: 'Telegram Bot', icon: Bot },
      { href: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const THEME_ACCENTS: Record<string, string> = {
  blue: 'bg-blue-600 text-white shadow-sm shadow-blue-950/50',
  purple: 'bg-purple-600 text-white shadow-sm shadow-purple-950/50',
  emerald: 'bg-emerald-600 text-white shadow-sm shadow-emerald-950/50',
  amber: 'bg-amber-600 text-white shadow-sm shadow-amber-950/50',
  rose: 'bg-rose-600 text-white shadow-sm shadow-rose-950/50',
  cyan: 'bg-cyan-600 text-white shadow-sm shadow-cyan-950/50',
};

export function Sidebar() {
  const pathname = usePathname();
  const { session, signOut } = useSession();
  const role = session?.role ?? null;
  // Someone who is signed in needs no sign-in pages, and a student only their class pages
  const visibleGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(({ href }) =>
        role && pageAllowed(href, null) ? role === 'teacher' && href === '/showcase' : pageAllowed(href, role)
      ),
    }))
    .filter((group) => group.items.length > 0);
  const shouldReduceMotion = useReducedMotion();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [brand, setBrand] = useState({
    academyName: 'Codeforces Classroom Hub',
    academyTagline: 'Algorithms & Competitive Programming',
    academyLogoText: 'CF',
    brandTheme: 'blue',
    teacherName: 'Abubakr Juraev',
    teacherHandle: 'AbubakrJ',
    acmpId: '515125',
  });

  useEffect(() => {
    fetch('/api/settings', { headers: getAuthHeaders() })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.settings) {
          setBrand((prev) => ({
            ...prev,
            academyName: data.settings.academyName || prev.academyName,
            academyTagline: data.settings.academyTagline || prev.academyTagline,
            academyLogoText: data.settings.academyLogoText || prev.academyLogoText,
            brandTheme: data.settings.brandTheme || prev.brandTheme,
            teacherName: data.settings.teacherName || prev.teacherName,
            teacherHandle: data.settings.teacherHandle || prev.teacherHandle,
            acmpId: data.settings.acmpId || prev.acmpId,
          }));
        }
      })
      .catch(() => {});
  }, []);

  const renderNavContent = (scope: 'desktop' | 'mobile') => (
    <div className="flex flex-col h-full">
      {/* Brand Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/[0.06] shrink-0">
        <Link href="/" className="flex items-center gap-3 group min-w-0 pr-6 lg:pr-0">
          <div
            className={`w-8 h-8 rounded-lg ${
              THEME_ACCENTS[brand.brandTheme] || THEME_ACCENTS.blue
            } flex items-center justify-center font-semibold text-xs shrink-0`}
          >
            {brand.academyLogoText}
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-semibold text-[13px] tracking-tight text-white group-hover:text-blue-400 transition-colors truncate">
              {brand.academyName}
            </span>
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              <span className="truncate">{brand.academyTagline}</span>
            </div>
          </div>
        </Link>
      </div>

      {/* Quick Search / Spotlight Trigger */}
      <div className={role === 'teacher' ? 'px-3.5 pt-3 pb-1' : 'hidden'}>
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }));
          }}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-white/[0.035] hover:bg-white/[0.07] border border-white/[0.08] text-xs text-zinc-400 hover:text-zinc-200 group select-none"
        >
          <div className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-zinc-500 group-hover:text-zinc-300 transition-colors" />
            <span className="text-xs">Search</span>
          </div>
          <kbd className="px-1.5 py-0.5 rounded text-[11px] bg-white/[0.06] border border-white/[0.08] text-zinc-400 font-mono">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5 custom-scrollbar">
        {visibleGroups.map((group) => (
          <div key={group.title} className="space-y-1">
            <div className="px-2.5 pb-1 text-xs font-medium text-zinc-500 select-none">
              {group.title}
            </div>

            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`relative group flex items-center justify-between px-2.5 py-2 rounded-lg text-sm transition-colors duration-150 ${
                      isActive
                        ? 'text-white font-medium'
                        : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] font-normal'
                    }`}
                  >
                    {isActive && (
                      <motion.div
                        layoutId={`sidebar-active-${scope}`}
                        transition={
                          shouldReduceMotion
                            ? { duration: 0.1 }
                            : { type: 'spring', stiffness: 380, damping: 34, mass: 0.8 }
                        }
                        className="absolute inset-0 -z-10 rounded-lg bg-[#1a1e28] border border-white/[0.1]"
                      />
                    )}

                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 transition-colors ${
                          isActive ? 'text-blue-400' : 'text-zinc-500 group-hover:text-zinc-300'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>

                    {item.badge && (
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 tabular-nums ${
                          item.badgeTone === 'emerald'
                            ? 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25'
                            : isActive
                            ? 'bg-white/[0.14] text-white border-white/[0.16]'
                            : 'bg-white/[0.05] text-zinc-400 border-white/[0.08]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom Teacher Profile Card */}
      <div className="p-3 border-t border-white/[0.08] shrink-0">
        <div className="p-3 rounded-xl bg-[#11141c] border border-white/[0.08] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative shrink-0">
                {avatarError ? (
                  <div className="w-8 h-8 rounded-[10px] bg-blue-600 border border-white/15 flex items-center justify-center font-semibold text-xs text-white">
                    AJ
                  </div>
                ) : (
                  <img
                    src="https://userpic.codeforces.org/1970880/title/66afacde68a45195.jpg"
                    referrerPolicy="no-referrer"
                    alt=""
                    className="w-8 h-8 rounded-[10px] object-cover border border-white/10"
                    onError={() => setAvatarError(true)}
                  />
                )}
                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-[#0B0D13]" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-semibold text-zinc-100 truncate block">
                  {brand.teacherName}
                </span>
                <span className="text-[11px] text-zinc-400 block truncate">
                  Lead Instructor
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 pt-1 border-t border-white/[0.05]">
            <a
              href={`https://codeforces.com/profile/${brand.teacherHandle}`}
              target="_blank"
              rel="noreferrer"
              title={`Codeforces Profile (@${brand.teacherHandle})`}
              className="flex-1 flex items-center justify-between px-2 py-1 rounded-[8px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] text-[10px] text-zinc-300 group"
            >
              <span className="font-mono font-medium text-blue-400 group-hover:text-blue-300 truncate">
                @{brand.teacherHandle}
              </span>
              <ExternalLink className="w-2.5 h-2.5 text-zinc-500 group-hover:text-zinc-300 shrink-0" />
            </a>

            {brand.acmpId && (
              <a
                href={`https://acmp.ru/index.asp?main=user&id=${brand.acmpId}`}
                target="_blank"
                rel="noreferrer"
                title={`ACMP.ru Profile (#${brand.acmpId})`}
                className="flex items-center gap-1 px-2 py-1 rounded-[8px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] text-[10px] text-zinc-300 group shrink-0 tabular-nums"
              >
                <span className="text-zinc-500">ACMP</span>
                <span className="font-medium text-amber-400">#{brand.acmpId}</span>
              </a>
            )}
          </div>

          {session?.student && (
            <p className="text-[11px] text-zinc-400 truncate">
              Signed in as <span className="font-mono text-zinc-200">@{session.student.codeforcesHandle}</span>
            </p>
          )}
          {role && (
            <button
              type="button"
              onClick={signOut}
              className="w-full py-1.5 text-[11px] font-medium text-rose-400 bg-rose-500/10 hover:bg-rose-500/15 border border-rose-500/20 rounded-[8px]"
            >
              Sign Out
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Ink Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 h-screen fixed left-0 top-0 bottom-0 z-40 bg-[#07080d] border-r border-white/[0.08]">
        {renderNavContent('desktop')}
      </aside>

      {/* Mobile Top Toolbar */}
      <header className="lg:hidden sticky top-0 z-40 w-full h-14 bg-[#07080d] border-b border-white/[0.08] px-4 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-7 h-7 rounded-lg ${
              THEME_ACCENTS[brand.brandTheme] || THEME_ACCENTS.blue
            } flex items-center justify-center font-semibold text-xs shrink-0`}
          >
            {brand.academyLogoText}
          </div>
          <span className="font-semibold text-sm tracking-tight text-white truncate">
            {brand.academyName}
          </span>
        </Link>

        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="w-9 h-9 rounded-[10px] flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.08]"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>
      </header>

      {/* Mobile Spring Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-black/65 backdrop-blur-sm"
              onClick={() => setMobileOpen(false)}
            />

            <motion.div
              initial={shouldReduceMotion ? { opacity: 0 } : { x: '-100%' }}
              animate={shouldReduceMotion ? { opacity: 1 } : { x: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { x: '-100%' }}
              transition={
                shouldReduceMotion
                  ? { duration: 0.14 }
                  : { type: 'spring', stiffness: 380, damping: 36, mass: 0.85 }
              }
              className="relative w-72 max-w-[85vw] h-full bg-[#07080d] border-r border-white/[0.1] z-10 flex flex-col"
            >
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.08]"
                aria-label="Close navigation menu"
              >
                <X className="w-4 h-4" />
              </button>
              {renderNavContent('mobile')}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
