'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  BarChart3,
  BookOpen,
  Bot,
  Calendar,
  Code2,
  ExternalLink,
  GraduationCap,
  LayoutDashboard,
  Menu,
  MessageCircleQuestion,
  Search,
  Settings,
  Trophy,
  Users,
} from 'lucide-react';
import { useSession } from '@/components/SessionProvider';
import { useTheme } from '@/components/ThemeProvider';
import { getAuthHeaders } from '@/lib/api';
import { pageAllowed } from '@/lib/page-access';

const LINKS = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/students', label: 'Students', icon: Users },
  { href: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { href: '/assignments', label: 'Problem Sets', icon: BookOpen },
  { href: '/analytics', label: 'AI Analytics', icon: BarChart3 },
  { href: '/activity', label: 'Class Activity', icon: Activity },
  { href: '/questions', label: 'Questions', icon: MessageCircleQuestion },
  { href: '/classes', label: 'Classes', icon: GraduationCap },
  { href: '/solutions', label: 'Solved Archive', icon: Code2 },
  { href: '/contests', label: 'Contests', icon: Calendar },
  { href: '/telegram', label: 'Telegram Bot', icon: Bot },
  { href: '/settings', label: 'Settings', icon: Settings },
];

/** These sit on the bar itself for the teacher; the rest are under "More". */
const ON_BAR = ['/', '/students', '/leaderboard', '/assignments', '/analytics'];

const THEME_ACCENTS: Record<string, string> = {
  blue: 'bg-blue-600',
  purple: 'bg-violet-600',
  emerald: 'bg-emerald-600',
  amber: 'bg-amber-600',
  rose: 'bg-rose-600',
  cyan: 'bg-cyan-600',
};

const ICON_BUTTON =
  'w-9 h-9 shrink-0 rounded-xl flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/[0.08]';

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('') || '?';

/** The navigation for someone who is signed in, at the top or the bottom of the screen. */
export function AppNav() {
  const pathname = usePathname();
  const { session, signOut } = useSession();
  const { navPosition, setNavPosition } = useTheme();
  const shouldReduceMotion = useReducedMotion();
  const role = session?.role ?? null;
  const [panel, setPanel] = useState<'links' | 'account' | null>(null);
  const bar = useRef<HTMLElement>(null);
  const [avatarError, setAvatarError] = useState(false);
  const [brand, setBrand] = useState({
    academyName: 'Codeforces Classroom Hub',
    academyLogoText: 'CF',
    brandTheme: 'blue',
    teacherName: 'Teacher',
    teacherHandle: '',
    acmpId: '',
  });

  useEffect(() => {
    if (!role) return;
    fetch('/api/settings', { headers: getAuthHeaders() })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const s = data?.settings;
        if (!s) return;
        setBrand((prev) => ({
          academyName: s.academyName || prev.academyName,
          academyLogoText: s.academyLogoText || prev.academyLogoText,
          brandTheme: s.brandTheme || prev.brandTheme,
          teacherName: s.teacherName || prev.teacherName,
          teacherHandle: s.teacherHandle || prev.teacherHandle,
          acmpId: s.acmpId || prev.acmpId,
        }));
      })
      .catch(() => {});
  }, [role]);

  useEffect(() => setPanel(null), [pathname]);

  // An open panel closes on Escape or on a click anywhere else
  useEffect(() => {
    if (!panel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setPanel(null);
      bar.current?.querySelector<HTMLElement>(`[aria-controls="nav-${panel}"][aria-expanded="true"]`)?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      if (!bar.current?.contains(e.target as Node)) setPanel(null);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, [panel]);

  if (!role) return null;

  const links = LINKS.filter((link) => pageAllowed(link.href, role));
  // A student has only a few pages, so all of them fit on the bar
  const onBar = links.length <= 4 ? links : links.filter((link) => ON_BAR.includes(link.href));
  const more = links.filter((link) => !onBar.includes(link));
  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));
  const name = role === 'teacher' ? brand.teacherName : session?.student?.name || 'Student';
  const toggle = (which: 'links' | 'account') => setPanel((open) => (open === which ? null : which));

  const avatar = (
    <span className="w-8 h-8 rounded-[10px] bg-blue-600 border border-white/15 flex items-center justify-center overflow-hidden font-semibold text-xs text-white">
      {role === 'teacher' && !avatarError ? (
        <img
          src="https://userpic.codeforces.org/1970880/title/66afacde68a45195.jpg"
          referrerPolicy="no-referrer"
          alt=""
          className="w-full h-full object-cover"
          onError={() => setAvatarError(true)}
        />
      ) : (
        initials(name)
      )}
    </span>
  );

  return (
    <header ref={bar} className={`nav-bar print:hidden nav-bar-${navPosition}`}>
      <div className="relative max-w-7xl mx-auto">
        <div className="liquid-chrome rounded-[22px] h-14 px-2.5 flex items-center gap-2">
          <Link href={role === 'teacher' ? '/' : '/leaderboard'} className="flex items-center gap-2.5 min-w-0 shrink-0">
            <span
              className={`w-9 h-9 rounded-xl flex items-center justify-center font-semibold text-xs text-white ${
                THEME_ACCENTS[brand.brandTheme] || THEME_ACCENTS.blue
              }`}
            >
              {brand.academyLogoText}
            </span>
            <span className="hidden xl:block font-semibold text-[13px] tracking-tight text-white whitespace-nowrap">
              {brand.academyName}
            </span>
          </Link>

          <nav aria-label="Main" className="hidden lg:flex items-center gap-1 mx-auto">
            {onBar.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                aria-current={isActive(href) ? 'page' : undefined}
                className={`relative z-10 flex items-center gap-2 h-9 px-3 rounded-xl text-[13px] whitespace-nowrap transition-colors duration-150 ${
                  isActive(href) ? 'text-white font-medium' : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]'
                }`}
              >
                {isActive(href) && (
                  <motion.span
                    layoutId="nav-active"
                    transition={
                      shouldReduceMotion ? { duration: 0.1 } : { type: 'spring', stiffness: 380, damping: 34, mass: 0.8 }
                    }
                    className="absolute inset-0 -z-10 rounded-xl liquid-pill"
                  />
                )}
                <Icon className={`w-4 h-4 ${isActive(href) ? 'text-blue-400' : 'text-zinc-500'}`} />
                {label}
              </Link>
            ))}
            {more.length > 0 && (
              <button
                type="button"
                onClick={() => toggle('links')}
                aria-expanded={panel === 'links'}
                aria-controls="nav-links"
                className={`flex items-center gap-2 h-9 px-3 rounded-xl text-[13px] whitespace-nowrap hover:bg-white/[0.05] ${
                  more.some((link) => isActive(link.href)) ? 'text-white font-medium liquid-pill' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Menu className="w-4 h-4" />
                More
              </button>
            )}
          </nav>

          <div className="flex items-center gap-1 ml-auto lg:ml-0">
            {role === 'teacher' && (
              <button
                type="button"
                onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }))}
                aria-label="Search (Ctrl K)"
                title="Search (Ctrl K)"
                className={ICON_BUTTON}
              >
                <Search className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => toggle('links')}
              aria-expanded={panel === 'links'}
              aria-controls="nav-links"
              aria-label="Menu"
              className={`${ICON_BUTTON} lg:!hidden`}
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => toggle('account')}
              aria-expanded={panel === 'account'}
              aria-controls="nav-account"
              aria-label="Your account"
              className="w-10 h-10 shrink-0 rounded-xl flex items-center justify-center hover:bg-white/[0.08]"
            >
              {avatar}
            </button>
          </div>
        </div>

        {panel === 'links' && (
          <nav id="nav-links" aria-label="All pages" className="nav-panel w-[26rem]">
            <div className="grid grid-cols-2 gap-1">
              {links.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setPanel(null)}
                  aria-current={isActive(href) ? 'page' : undefined}
                  // On a wide screen the ones already on the bar are not repeated
                  className={`${onBar.some((l) => l.href === href) ? 'lg:hidden' : ''} flex items-center gap-2.5 h-11 px-3 rounded-xl text-[13px] ${
                    isActive(href) ? 'text-white font-medium liquid-pill' : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive(href) ? 'text-blue-400' : 'text-zinc-500'}`} />
                  <span className="truncate">{label}</span>
                </Link>
              ))}
            </div>
          </nav>
        )}

        {panel === 'account' && (
          <div id="nav-account" className="nav-panel w-72 space-y-3">
            <div className="flex items-center gap-3 px-1">
              {avatar}
              <div className="min-w-0">
                <span className="block text-sm font-semibold text-white truncate">{name}</span>
                <span className="block text-[11px] text-zinc-400 truncate">
                  {role === 'teacher'
                    ? 'Lead Instructor'
                    : `@${session?.student?.codeforcesHandle} · ${session?.student?.className}`}
                </span>
              </div>
            </div>

            {role === 'teacher' && (brand.teacherHandle || brand.acmpId) && (
              <div className="flex gap-1.5">
                {brand.teacherHandle && (
                  <a
                    href={`https://codeforces.com/profile/${brand.teacherHandle}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] text-[11px]"
                  >
                    <span className="font-mono text-blue-400 truncate">@{brand.teacherHandle}</span>
                    <ExternalLink className="w-3 h-3 text-zinc-500 shrink-0" />
                  </a>
                )}
                {brand.acmpId && (
                  <a
                    href={`https://acmp.ru/index.asp?main=user&id=${brand.acmpId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] text-[11px] text-amber-400 tabular-nums"
                  >
                    ACMP #{brand.acmpId}
                  </a>
                )}
              </div>
            )}

            <div className="pt-2 border-t border-white/[0.08] space-y-1.5">
              <span className="block px-1 text-[11px] text-zinc-400">Navigation bar</span>
              <div className="grid grid-cols-2 gap-1">
                {(['top', 'bottom'] as const).map((position) => (
                  <button
                    key={position}
                    type="button"
                    onClick={() => setNavPosition(position)}
                    aria-pressed={navPosition === position}
                    className={`h-8 rounded-lg text-xs capitalize ${
                      navPosition === position ? 'text-white font-medium liquid-pill' : 'text-zinc-400 hover:bg-white/[0.06]'
                    }`}
                  >
                    {position}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={signOut}
              className="w-full h-9 text-xs font-medium text-rose-400 bg-rose-500/10 hover:bg-rose-500/15 border border-rose-500/20 rounded-lg"
            >
              Sign Out
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
