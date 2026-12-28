'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from '@/components/SessionProvider';
import {
  Search,
  LayoutDashboard,
  Users,
  GraduationCap,
  Trophy,
  Calendar,
  BarChart3,
  BookOpen,
  Code2,
  Compass,
  Bot,
  Settings,
  ExternalLink,
  Printer,
  BrainCircuit,
  Activity,
  MessageCircleQuestion,
} from 'lucide-react';

interface PaletteAction {
  id: string;
  title: string;
  category: 'Navigation' | 'Actions' | 'External';
  icon: React.ComponentType<{ className?: string }>;
  href?: string;
  action?: () => void;
  shortcut?: string;
}

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const router = useRouter();
  const isTeacher = useSession().session?.role === 'teacher';
  const inputRef = useRef<HTMLInputElement>(null);

  const actions: PaletteAction[] = [
    { id: 'dash', title: 'Dashboard & Telemetry', category: 'Navigation', icon: LayoutDashboard, href: '/' },
    { id: 'activity', title: 'Class Activity: working, stuck, silent', category: 'Navigation', icon: Activity, href: '/activity' },
    { id: 'questions', title: 'Student Questions', category: 'Navigation', icon: MessageCircleQuestion, href: '/questions' },
    { id: 'students', title: 'Students Roster', category: 'Navigation', icon: Users, href: '/students' },
    { id: 'ai_coach', title: 'AI Coach & Weak Topic Diagnostics', category: 'Navigation', icon: BrainCircuit, href: '/analytics' },
    { id: 'solutions', title: 'Solved Archive & Code Vault', category: 'Navigation', icon: Code2, href: '/solutions' },
    { id: 'assignments', title: 'Problem Sets & Homework', category: 'Navigation', icon: BookOpen, href: '/assignments' },
    { id: 'leaderboard', title: 'Classroom Leaderboard', category: 'Navigation', icon: Trophy, href: '/leaderboard' },
    { id: 'contests', title: 'Codeforces Contests Schedule', category: 'Navigation', icon: Calendar, href: '/contests' },
    { id: 'analytics', title: 'Classroom Analytics Overview', category: 'Navigation', icon: BarChart3, href: '/analytics' },
    { id: 'classes', title: 'Classrooms Management', category: 'Navigation', icon: GraduationCap, href: '/classes' },
    { id: 'showcase', title: 'Product Tour', category: 'Navigation', icon: Compass, href: '/showcase' },
    { id: 'telegram', title: 'Telegram Bot Cockpit', category: 'Navigation', icon: Bot, href: '/telegram' },
    { id: 'settings', title: 'System & Bot Settings', category: 'Navigation', icon: Settings, href: '/settings' },
    {
      id: 'print',
      title: 'Print Official Report Card',
      category: 'Actions',
      icon: Printer,
      action: () => window.print(),
      shortcut: '⌘P',
    },
    {
      id: 'bot_ext',
      title: 'Open @CodeForcesStudents_Bot',
      category: 'External',
      icon: ExternalLink,
      action: () => window.open('https://t.me/CodeForcesStudents_Bot', '_blank'),
    },
    {
      id: 'coach_ext',
      title: 'View Coach @AbubakrJ on Codeforces',
      category: 'External',
      icon: ExternalLink,
      action: () => window.open('https://codeforces.com/profile/AbubakrJ', '_blank'),
    },
  ];

  const filtered = actions.filter(
    (a) =>
      a.title.toLowerCase().includes(query.toLowerCase()) ||
      a.category.toLowerCase().includes(query.toLowerCase())
  );

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape' && open) {
        e.preventDefault();
        setOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  }, [open]);

  function execute(action: PaletteAction) {
    setOpen(false);
    if (action.action) {
      action.action();
    } else if (action.href) {
      router.push(action.href);
    }
  }

  function handleKeyDownInInput(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % (filtered.length || 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filtered.length) % (filtered.length || 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[selectedIndex]) {
        execute(filtered[selectedIndex]);
      }
    }
  }

  if (!open || !isTeacher) return null;

  // Instantaneous 0ms open/close — keyboard-initiated actions must never animate
  return (
    <div
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-50 flex items-start justify-center pt-20 sm:pt-24 px-4 bg-black/60 backdrop-blur-sm print:hidden"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Spotlight Command Palette"
        className="w-full max-w-lg rounded-2xl glass-panel-elevated border border-white/[0.12] overflow-hidden"
      >
        {/* Spotlight Search Input */}
        <div className="flex items-center px-4 py-3 border-b border-white/[0.08] gap-3">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            autoFocus
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDownInInput}
            placeholder="Jump to page or action"
            className="w-full bg-transparent text-sm text-white placeholder-zinc-500 focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded text-[11px] bg-white/[0.06] border border-white/[0.1] text-zinc-400 font-mono">
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div className="max-h-80 overflow-y-auto p-2 space-y-0.5 custom-scrollbar">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500">
              No matching commands for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((action, idx) => {
              const Icon = action.icon;
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => execute(action)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-[12px] text-left text-[13px] select-none transition-colors duration-100 ${
                    isSelected
                      ? 'bg-blue-600/20 text-white border border-blue-500/30'
                      : 'text-zinc-300 hover:bg-white/[0.04] border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-[9px] flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-blue-600 text-white'
                          : 'bg-white/[0.05] text-zinc-400 border border-white/[0.06]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <span className="font-medium truncate">{action.title}</span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 ml-3">
                    <span className="caption-label text-[10px] text-zinc-500">
                      {action.category}
                    </span>
                    {action.shortcut && (
                      <kbd className="px-1.5 py-0.5 rounded-[6px] text-[10px] bg-white/[0.06] border border-white/[0.1] text-zinc-300 font-mono">
                        {action.shortcut}
                      </kbd>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Restraint Status Footer */}
        <div className="px-4 py-2 border-t border-white/[0.07] bg-black/25 flex items-center justify-between text-[11px] text-zinc-500 tabular-nums">
          <div className="flex items-center gap-2">
            <span>↑↓ Navigate</span>
            <span>&middot;</span>
            <span>↵ Open</span>
          </div>
          <span>{filtered.length} commands</span>
        </div>
      </div>
    </div>
  );
}
