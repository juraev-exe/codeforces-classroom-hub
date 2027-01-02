'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  GraduationCap,
  Plus,
  Users,
  Trophy,
  BarChart3,
  RefreshCw,
  Link2,
  CheckCircle2,
} from 'lucide-react';
import { fetchApi } from '@/lib/api';
import { AppleGlassCard, AppleModalSheet } from '@/components/apple';
import type { Classroom } from '@cf-hub/types';

export default function ClassesPage() {
  const [classes, setClasses] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const shouldReduceMotion = useReducedMotion();

  function copyJoinLink(c: Classroom) {
    navigator.clipboard.writeText(`${window.location.origin}/join?code=${c.joinCode}`);
    setCopiedId(c.id);
    setTimeout(() => setCopiedId(null), 2500);
  }

  async function loadClasses() {
    try {
      setLoading(true);
      const data = await fetchApi<Classroom[]>('/api/classes');
      setClasses(data);
    } catch (err: any) {
      console.error('Error loading classes:', err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadClasses();
  }, []);

  async function handleCreateClass(e: React.FormEvent) {
    e.preventDefault();
    if (!nameInput.trim()) return;

    try {
      setSubmitting(true);
      await fetchApi('/api/classes', {
        method: 'POST',
        body: JSON.stringify({
          name: nameInput.trim(),
          description: descInput.trim() || undefined,
        }),
      });

      setNameInput('');
      setDescInput('');
      setIsModalOpen(false);
      await loadClasses();
    } catch (err: any) {
      alert(`Error creating class: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-7">
      {/* Top Header Card */}
      <AppleGlassCard elevation="elevated" padding="lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="caption-label px-2.5 py-0.5 rounded-full text-[11px] bg-blue-500/10 text-blue-400 border border-blue-500/20">
                Cohorts &amp; Batches
              </span>
              <span className="text-xs text-zinc-400 tabular-nums">
                {classes.length} active classrooms
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-medium text-white tracking-tight flex items-center gap-2.5">
              <GraduationCap className="w-6 h-6 text-zinc-400" strokeWidth={1.5} />
              Classrooms &amp; Student Groups
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-xl">
              Organize student batches, track group analytics, and view class-specific rankings and contest reports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setIsModalOpen(true)}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold shadow-sm w-fit"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Class</span>
            </button>
          </div>
        </div>
      </AppleGlassCard>

      {loading ? (
        <div className="p-16 text-center text-zinc-400 flex flex-col items-center justify-center gap-3">
          <RefreshCw className="w-6 h-6 animate-spin text-blue-400" />
          <p className="text-xs font-medium">Loading classrooms...</p>
        </div>
      ) : classes.length === 0 ? (
        <AppleGlassCard padding="lg" className="py-16 text-center text-zinc-400 space-y-2">
          <GraduationCap className="w-8 h-8 text-zinc-600 mx-auto" />
          <p className="text-sm font-medium text-zinc-300">No classrooms created yet.</p>
          <p className="text-xs text-zinc-500">Click &quot;Create New Class&quot; above to create your first student batch.</p>
        </AppleGlassCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {classes.map((c) => (
            <AppleGlassCard
              key={c.id}
              elevation="flat"
              interactive
              padding="md"
              className="flex flex-col justify-between space-y-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-white tracking-tight">{c.name}</h3>
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-300 border border-blue-500/20 flex items-center gap-1 font-medium tabular-nums shrink-0">
                    <Users className="w-3 h-3" />
                    {c.studentCount || 0} students
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-2.5 line-clamp-2 leading-relaxed">
                  {c.description || 'No description provided.'}
                </p>
                <p className="text-xs text-zinc-400 mt-2.5">
                  Class code: <span className="font-mono font-semibold text-white select-all">{c.joinCode || 'set the teacher key first'}</span>
                </p>
              </div>

              <div className="pt-4 border-t border-white/[0.06] flex flex-wrap items-center gap-2.5">
                <Link
                  href={`/leaderboard?classId=${c.id}`}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl glass-pill hover:bg-white/[0.08] text-xs font-semibold text-zinc-200 transition active:scale-[0.98]"
                >
                  <Trophy className="w-3.5 h-3.5 text-amber-400" />
                  Leaderboard
                </Link>
                <Link
                  href={`/analytics?classId=${c.id}`}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl glass-pill hover:bg-white/[0.08] text-xs font-semibold text-zinc-200 transition active:scale-[0.98]"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-blue-400" />
                  Analytics
                </Link>
                <button
                  onClick={() => copyJoinLink(c)}
                  title="Copy direct invite link for this classroom"
                  className="px-3 py-2.5 rounded-lg glass-pill text-xs font-medium text-zinc-300 hover:text-white flex items-center justify-center gap-1.5"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    {copiedId === c.id ? (
                      <motion.span
                        key="copied"
                        initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                        animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                        exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                        transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
                        className="inline-flex"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.5} />
                      </motion.span>
                    ) : (
                      <motion.span
                        key="link"
                        initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                        animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                        exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                        transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
                        className="inline-flex"
                      >
                        <Link2 className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.5} />
                      </motion.span>
                    )}
                  </AnimatePresence>
                  <span>{copiedId === c.id ? 'Copied' : 'Invite'}</span>
                </button>
              </div>
            </AppleGlassCard>
          ))}
        </div>
      )}

      {/* Create Class Modal */}
      <AppleModalSheet
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Create New Classroom"
        subtitle="Organize a new competitive programming cohort or training batch."
        maxWidth="md"
      >
        <form onSubmit={handleCreateClass} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Classroom Name
            </label>
            <input aria-label="Classroom name"
              type="text"
              required
              placeholder="e.g. Competitive Programming Batch 2026"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="w-full glass-input rounded-xl px-3.5 py-2.5 text-zinc-200 placeholder:text-zinc-600 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Description
            </label>
            <textarea aria-label="Description"
              rows={3}
              placeholder="Optional details, target contest ratings, schedule..."
              value={descInput}
              onChange={(e) => setDescInput(e.target.value)}
              className="w-full glass-input rounded-xl px-3.5 py-2.5 text-zinc-200 placeholder:text-zinc-600 text-xs resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-400 hover:text-white hover:bg-white/[0.05]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold shadow-sm disabled:opacity-50 flex items-center gap-1.5"
            >
              {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              {submitting ? 'Creating...' : 'Create Classroom'}
            </button>
          </div>
        </form>
      </AppleModalSheet>
    </div>
  );
}
