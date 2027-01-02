'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { AnimatePresence } from 'framer-motion';
import {
  Users,
  UserPlus,
  Search,
  RefreshCw,
  Trash2,
  ExternalLink,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Code2,
  Trophy,
  Link2,
  Share2,
  Download,
  Printer,
  Copy,
  Check,
  Activity,
  KeyRound,
  LineChart as LineChartIcon,
} from 'lucide-react';
import { fetchApi, getAuthHeaders } from '@/lib/api';
import { getRankColor, getRankBadgeClass } from '@/lib/cf-utils';
import {
  AppleGlassCard,
  AppleMetricTile,
  AppleSegmentedControl,
  AppleTable,
  AppleTableHeader,
  AppleTableBody,
  AppleTableRow,
  AppleModalSheet,
} from '@/components/apple';
import type { Student, Classroom } from '@cf-hub/types';

const DEFAULT_AVATAR =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40' width='40' height='40'><rect width='40' height='40' rx='12' fill='%231e293b'/><circle cx='20' cy='15' r='6' fill='%2364748b'/><path d='M10 32c0-5 4.5-8 10-8s10 3 10 8' fill='%2364748b'/></svg>";

export default function StudentsPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Enroll Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [handleInput, setHandleInput] = useState('');
  const [ageInput, setAgeInput] = useState('');
  const [classInput, setClassInput] = useState('');
  const [groupInput, setGroupInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Executive Report Modal State
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportCopied, setReportCopied] = useState(false);

  // Row sync tracking
  const [syncingId, setSyncingId] = useState<string | null>(null);

  function exportStudentsCsv() {
    if (students.length === 0) return;
    const headers = [
      'Name',
      'Codeforces Handle',
      'Age',
      'Telegram',
      'Rating',
      'Rank',
      'Max Rating',
      'Solved Problems',
      'Contest Count',
      'Active',
    ];
    const rows = students.map((s) => [
      s.name,
      s.codeforcesHandle,
      s.age || '',
      s.telegramUsername ? `@${s.telegramUsername}` : '',
      s.stats?.rating || 0,
      s.stats?.rank || 'unrated',
      s.stats?.maxRating || 0,
      s.stats?.solvedCount || 0,
      s.stats?.contestCount || 0,
      s.active ? 'Yes' : 'No',
    ]);
    const escapeCsv = (val: string | number) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const content = [
      headers.map(escapeCsv).join(','),
      ...rows.map((row) => row.map(escapeCsv).join(',')),
    ].join('\r\n');
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cf-students-roster-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function loadData() {
    try {
      setLoading(true);
      const [studentsData, classesData] = await Promise.all([
        fetchApi<Student[]>('/api/students'),
        fetchApi<Classroom[]>('/api/classes'),
      ]);
      setStudents(studentsData);
      setClasses(classesData);
      if (classesData.length > 0 && !classInput) {
        setClassInput(classesData[0].id);
      }

      // Self-healing vault sync, for a signed-in teacher only: a visitor's browser must not re-enroll
      // removed students. Skipped in demo mode, which would enroll demo students for real.
      if (
        typeof window !== 'undefined' &&
        getAuthHeaders().Authorization &&
        Array.isArray(studentsData) &&
        !studentsData.some((s) => s.id.startsWith('demo-student-'))
      ) {
        try {
          const vault: any[] = JSON.parse(localStorage.getItem('cf_roster_vault') || '[]');
          const vaultHandles = new Set(vault.map((v) => (v.handle || '').toLowerCase()));
          const serverHandles = new Set(
            studentsData.map((s) => (s.codeforcesHandle || '').toLowerCase())
          );

          let vaultUpdated = false;
          for (const s of studentsData) {
            const h = (s.codeforcesHandle || '').toLowerCase();
            if (h && h !== 'abubakrj' && !vaultHandles.has(h)) {
              vault.push({ name: s.name, handle: s.codeforcesHandle, classId: s.classId });
              vaultHandles.add(h);
              vaultUpdated = true;
            }
          }
          if (vaultUpdated) {
            localStorage.setItem('cf_roster_vault', JSON.stringify(vault));
          }

          const missing = vault.filter(
            (v) => v.handle && !serverHandles.has(v.handle.toLowerCase())
          );
          if (missing.length > 0) {
            Promise.all(
              missing.map((m) =>
                fetchApi('/api/students', {
                  method: 'POST',
                  body: JSON.stringify({
                    name: m.name,
                    codeforcesHandle: m.handle,
                    classId:
                      m.classId || (classesData[0] ? classesData[0].id : 'class-algorithms-2026'),
                  }),
                }).catch(() => null)
              )
            ).then(() => {
              fetchApi<Student[]>('/api/students')
                .then(setStudents)
                .catch(() => {});
            });
          }
        } catch {}
      }
    } catch (err: any) {
      console.error('Error loading data:', err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!nameInput.trim() || !handleInput.trim() || !classInput) {
      setModalError('Please fill in student name, Codeforces handle, and class.');
      return;
    }

    try {
      setSubmitting(true);
      setModalError(null);
      await fetchApi('/api/students', {
        method: 'POST',
        body: JSON.stringify({
          name: nameInput.trim(),
          codeforcesHandle: handleInput.trim(),
          classId: classInput,
          group: groupInput.trim() || undefined,
          age: ageInput ? parseInt(ageInput, 10) : undefined,
        }),
      });

      // Save to local vault
      if (typeof window !== 'undefined') {
        try {
          const vault: any[] = JSON.parse(localStorage.getItem('cf_roster_vault') || '[]');
          if (!vault.some((v) => v.handle.toLowerCase() === handleInput.trim().toLowerCase())) {
            vault.push({
              name: nameInput.trim(),
              handle: handleInput.trim(),
              classId: classInput,
            });
            localStorage.setItem('cf_roster_vault', JSON.stringify(vault));
          }
        } catch {}
      }

      setNameInput('');
      setHandleInput('');
      setAgeInput('');
      setGroupInput('');
      setIsModalOpen(false);
      await loadData();
    } catch (err: any) {
      setModalError(err.message || 'Failed to add student. Please verify the Codeforces handle.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSyncStudent(id: string) {
    try {
      setSyncingId(id);
      await fetchApi(`/api/students/${id}/sync`, { method: 'POST' });
      await loadData();
    } catch (err: any) {
      alert(`Sync failed: ${err.message}`);
    } finally {
      setSyncingId(null);
    }
  }

  function showInvite(name: string, handle: string, code?: string) {
    if (!code) return alert('Set the teacher key (ADMIN_API_KEY) first.');
    const link = `${window.location.origin}/join?code=${code}&handle=${encodeURIComponent(handle)}`;
    // A prompt, so that the link can be copied in every browser
    prompt(`Personal link for ${name}. Send it to them only: it lets them choose a password.`, link);
  }

  async function handleResetPassword(id: string, name: string, handle: string) {
    if (!confirm(`Reset the password of "${name}"? They are signed out and need their personal link to join again.`)) return;
    try {
      const { joinCode } = await fetchApi<{ joinCode: string }>(`/api/auth/student?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      showInvite(name, handle, joinCode);
    } catch (err: any) {
      alert(`The password was not reset: ${err.message}`);
    }
  }

  async function handleDeleteStudent(id: string, name: string, handle: string) {
    if (
      !confirm(
        `Are you sure you want to remove student "${name}" (@${handle}) from the classroom?`
      )
    )
      return;
    try {
      await fetchApi(`/api/students/${id}`, { method: 'DELETE' });

      // Clean local storage vault so student does not get restored automatically
      if (typeof window !== 'undefined') {
        try {
          const vault: any[] = JSON.parse(localStorage.getItem('cf_roster_vault') || '[]');
          const updatedVault = vault.filter(
            (v) => (v.handle || '').toLowerCase() !== (handle || '').toLowerCase()
          );
          localStorage.setItem('cf_roster_vault', JSON.stringify(updatedVault));
        } catch {}
      }

      setStudents((prev) =>
        prev.filter(
          (s) => s.id !== id && s.codeforcesHandle.toLowerCase() !== handle.toLowerCase()
        )
      );
      await loadData();
    } catch (err: any) {
      alert(`Delete failed: ${err.message}`);
    }
  }

  const activeCount = useMemo(() => students.filter((s) => s.active).length, [students]);
  const inactiveCount = students.length - activeCount;

  const avgRating = useMemo(() => {
    const rated = students.filter((s) => (s.stats?.rating || 0) > 0);
    if (rated.length === 0) return 0;
    return Math.round(rated.reduce((acc, s) => acc + (s.stats?.rating || 0), 0) / rated.length);
  }, [students]);

  const totalSolved = useMemo(
    () => students.reduce((acc, s) => acc + (s.stats?.solvedCount || 0), 0),
    [students]
  );

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const matchesSearch =
        s.name.toLowerCase().includes(search.toLowerCase()) ||
        s.codeforcesHandle.toLowerCase().includes(search.toLowerCase());
      const matchesClass = selectedClass ? s.classId === selectedClass : true;
      const matchesStatus =
        statusFilter === 'all' ? true : statusFilter === 'active' ? s.active : !s.active;
      return matchesSearch && matchesClass && matchesStatus;
    });
  }, [students, search, selectedClass, statusFilter]);

  return (
    <div className="space-y-6 pb-12">
      {/* Restraint Apple Header Card */}
      <AppleGlassCard elevation="elevated" padding="lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="caption-label text-[11px] text-zinc-400">Classroom Directory</div>
            <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
              Student Roster & Live Tracking
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-xl leading-relaxed">
              Manage enrolled Codeforces handles, synchronize ratings on demand, and export official performance reports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setReportModalOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 glass-pill text-zinc-200 hover:text-white rounded-[12px] text-xs font-medium"
              title="Open printable Executive Briefing"
            >
              <Share2 className="w-3.5 h-3.5 text-blue-400" />
              <span>Executive Report</span>
            </button>

            <button
              type="button"
              onClick={exportStudentsCsv}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 glass-pill text-zinc-200 hover:text-white rounded-[12px] text-xs font-medium"
              title="Download CSV roster"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>CSV</span>
            </button>

            <Link
              href="/classes"
              className="inline-flex items-center gap-2 px-3.5 py-2.5 glass-pill text-zinc-200 hover:text-white rounded-[12px] text-xs font-medium"
              title="Each class has its own invite link and code"
            >
              <Link2 className="w-3.5 h-3.5 text-zinc-400" />
              <span>Invite Students</span>
            </Link>

            <button
              type="button"
              onClick={() => {
                setModalError(null);
                setIsModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-[12px] text-xs font-semibold shadow-sm shadow-blue-950/40"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Enroll Student</span>
            </button>
          </div>
        </div>
      </AppleGlassCard>

      {/* Summary Metric Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <AppleMetricTile
          label="Enrolled Students"
          value={students.length}
          icon={<Users className="w-4 h-4" />}
          accentColor="blue"
          sublabel={`${classes.length || 1} active classroom cohorts`}
        />
        <AppleMetricTile
          label="Active Solvers"
          value={activeCount}
          icon={<Activity className="w-4 h-4" />}
          accentColor="emerald"
          sublabel={
            students.length > 0
              ? `${Math.round((activeCount / students.length) * 100)}% roster participation`
              : 'No students yet'
          }
        />
        <AppleMetricTile
          label="Rated Average"
          value={avgRating || '—'}
          icon={<LineChartIcon className="w-4 h-4" />}
          accentColor="purple"
          sublabel="Official Codeforces rating mean"
        />
        <AppleMetricTile
          label="Cumulative Solves"
          value={totalSolved}
          icon={<Code2 className="w-4 h-4" />}
          accentColor="amber"
          sublabel="Verified accepted problems"
        />
      </div>

      {/* Filter & Segmented Status Bar */}
      <AppleGlassCard padding="sm" className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-2.5 text-zinc-500" />
          <input aria-label="Search students"
            type="text"
            placeholder="Search student name or @handle..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full glass-input rounded-[12px] pl-9 pr-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-500"
          />
        </div>

        <select aria-label="Classroom"
          value={selectedClass}
          onChange={(e) => setSelectedClass(e.target.value)}
          className="glass-input rounded-[12px] px-3.5 py-2 text-xs text-zinc-200 md:w-56"
        >
          <option value="" className="bg-zinc-900">
            All Classrooms
          </option>
          {classes.map((c) => (
            <option key={c.id} value={c.id} className="bg-zinc-900">
              {c.name}
            </option>
          ))}
        </select>

        <AppleSegmentedControl
          layoutId="students-status-filter"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'All', badge: students.length },
            { value: 'active', label: 'Active', badge: activeCount },
            { value: 'inactive', label: 'Inactive', badge: inactiveCount },
          ]}
        />
      </AppleGlassCard>

      {/* Roster Table */}
      <AppleGlassCard padding="none" className="overflow-hidden">
        {loading ? (
          <div className="p-16 text-center text-zinc-400 flex flex-col items-center justify-center gap-3">
            <RefreshCw className="w-5 h-5 animate-spin text-blue-400" />
            <p className="text-xs font-medium">Loading student telemetry...</p>
          </div>
        ) : (
          <AppleTable
            className="border-0 rounded-none bg-transparent"
            isEmpty={filteredStudents.length === 0}
            emptyState={
              <div className="space-y-2 py-6">
                <Users className="w-7 h-7 text-zinc-600 mx-auto" />
                <p className="text-sm font-semibold text-zinc-200">
                  No students match current filters
                </p>
                <p className="text-xs text-zinc-500">
                  Adjust your search query or enroll a new Codeforces handle above.
                </p>
              </div>
            }
          >
            <AppleTableHeader>
              <tr>
                <th className="py-3.5 px-5">Student</th>
                <th className="py-3.5 px-4">Classroom</th>
                <th className="py-3.5 px-4 text-right">Rating</th>
                <th className="py-3.5 px-4">Rank Tier</th>
                <th className="py-3.5 px-4 text-right">Solved</th>
                <th className="py-3.5 px-4 text-right">Contests</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-5 text-right">Actions</th>
              </tr>
            </AppleTableHeader>
            <AppleTableBody>
              <AnimatePresence initial={false}>
                {filteredStudents.map((s) => (
                  <AppleTableRow key={s.id} layoutAnimation>
                    <td className="py-4 px-5">
                      <div className="flex items-center gap-3.5">
                        <img
                          src={
                            s.stats?.avatar
                              ? s.stats.avatar.startsWith('//')
                                ? `https:${s.stats.avatar}`
                                : s.stats.avatar
                              : DEFAULT_AVATAR
                          }
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            (e.target as HTMLImageElement).onerror = null;
                            (e.target as HTMLImageElement).src = DEFAULT_AVATAR;
                          }}
                          alt={s.codeforcesHandle}
                          className="w-10 h-10 rounded-[12px] object-cover border border-white/10 bg-black/40 shrink-0"
                        />
                        <div className="min-w-0">
                          <Link
                            href={`/students/${s.id}`}
                            className="font-semibold text-zinc-100 hover:text-blue-400 transition-colors block truncate"
                          >
                            {s.name}
                          </Link>
                          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                            <span
                              className={`text-xs font-mono ${getRankColor(s.stats?.rank)}`}
                            >
                              @{s.codeforcesHandle}
                            </span>
                            {s.age && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/[0.06] text-zinc-300 border border-white/[0.08] font-medium tabular-nums">
                                {s.age}y
                              </span>
                            )}
                            {s.group && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.04] text-zinc-400 border border-white/[0.06]">
                                {s.group}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      <span className="text-xs px-2.5 py-1 rounded-[8px] bg-white/[0.04] border border-white/[0.07] text-zinc-300 inline-block max-w-[11rem] truncate align-middle">
                        {s.className || 'General'}
                      </span>
                    </td>

                    <td className="py-4 px-4 text-right tabular-nums">
                      <span className={`text-sm font-semibold ${getRankColor(s.stats?.rank)}`}>
                        {s.stats?.rating || '—'}
                      </span>
                      {s.stats?.maxRating ? (
                        <span className="text-[11px] text-zinc-500 block">
                          max {s.stats.maxRating}
                        </span>
                      ) : null}
                    </td>

                    <td className="py-4 px-4">
                      <span
                        className={`text-[11px] px-2.5 py-0.5 rounded-full border capitalize ${getRankBadgeClass(
                          s.stats?.rank
                        )}`}
                      >
                        {s.stats?.rank || 'unrated'}
                      </span>
                    </td>

                    <td className="py-4 px-4 text-right tabular-nums">
                      <span className="inline-flex items-center justify-end gap-1.5 font-semibold text-zinc-200 text-xs">
                        <Code2 className="w-3.5 h-3.5 text-purple-400" />
                        {s.stats?.solvedCount ?? '—'}
                      </span>
                    </td>

                    <td className="py-4 px-4 text-right tabular-nums">
                      <span className="inline-flex items-center justify-end gap-1.5 text-zinc-400 text-xs">
                        <Trophy className="w-3.5 h-3.5 text-amber-400" />
                        {s.stats?.contestCount ?? '—'}
                      </span>
                    </td>

                    <td className="py-4 px-4">
                      {s.active ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3" /> Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500 bg-white/[0.03] border border-white/[0.06] px-2.5 py-0.5 rounded-full">
                          <XCircle className="w-3 h-3" /> Inactive
                        </span>
                      )}
                    </td>

                    <td className="py-4 px-5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => handleSyncStudent(s.id)}
                          disabled={syncingId === s.id}
                          title="Sync Codeforces Telemetry"
                          className="p-2 rounded-[10px] text-zinc-400 hover:text-blue-400 hover:bg-white/[0.06] disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`w-4 h-4 ${
                              syncingId === s.id ? 'animate-spin text-blue-400' : ''
                            }`}
                          />
                        </button>

                        <Link
                          href={`/students/${s.id}`}
                          title="Open Student Profile & AI Coach"
                          className="p-2 rounded-[10px] text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </Link>

                        <button
                          type="button"
                          onClick={() => showInvite(s.name, s.codeforcesHandle, s.joinCode)}
                          title="Personal Invite Link"
                          aria-label={`Show the personal invite link of ${s.name}`}
                          className="p-2 rounded-[10px] text-zinc-400 hover:text-blue-400 hover:bg-white/[0.06]"
                        >
                          <Link2 className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleResetPassword(s.id, s.name, s.codeforcesHandle)}
                          title="Reset Password"
                          aria-label={`Reset the password of ${s.name}`}
                          className="p-2 rounded-[10px] text-zinc-400 hover:text-amber-400 hover:bg-white/[0.06]"
                        >
                          <KeyRound className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteStudent(s.id, s.name, s.codeforcesHandle)}
                          title="Remove Student"
                          className="p-2 rounded-[10px] text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </AppleTableRow>
                ))}
              </AnimatePresence>
            </AppleTableBody>
          </AppleTable>
        )}
      </AppleGlassCard>

      {/* Enroll Student Modal Sheet */}
      <AppleModalSheet
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Enroll Student Handle"
        subtitle="Validate a Codeforces handle and link live rating & submission telemetry."
        maxWidth="md"
      >
        <form onSubmit={handleAddStudent} className="space-y-4 text-xs">
          {modalError && (
            <div className="p-3.5 rounded-[12px] bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{modalError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Student Full Name
              </label>
              <input aria-label="Student full name"
                type="text"
                required
                placeholder="e.g. Alice Johnson"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="w-full glass-input rounded-[12px] px-3.5 py-2.5 text-zinc-100 placeholder:text-zinc-500 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Age (Optional)
              </label>
              <input aria-label="Age"
                type="number"
                min="5"
                max="100"
                placeholder="17"
                value={ageInput}
                onChange={(e) => setAgeInput(e.target.value)}
                className="w-full glass-input rounded-[12px] px-3.5 py-2.5 text-zinc-100 placeholder:text-zinc-500 text-xs tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Codeforces Handle
            </label>
            <input aria-label="Codeforces handle"
              type="text"
              required
              placeholder="e.g. tourist, Benq, jiangly"
              value={handleInput}
              onChange={(e) => setHandleInput(e.target.value)}
              className="w-full glass-input rounded-[12px] px-3.5 py-2.5 text-zinc-100 placeholder:text-zinc-500 text-xs font-mono"
            />
            <p className="text-[11px] text-zinc-500 mt-1">
              Verified directly against the official Codeforces API.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Classroom
              </label>
              <select aria-label="Classroom"
                value={classInput}
                onChange={(e) => setClassInput(e.target.value)}
                className="w-full glass-input rounded-[12px] px-3.5 py-2.5 text-zinc-100 text-xs"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id} className="bg-zinc-900 text-white">
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Cohort / Group (Optional)
              </label>
              <input aria-label="Cohort or group"
                type="text"
                placeholder="e.g. Div. 1 Prep"
                value={groupInput}
                onChange={(e) => setGroupInput(e.target.value)}
                className="w-full glass-input rounded-[12px] px-3.5 py-2.5 text-zinc-100 placeholder:text-zinc-500 text-xs"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 rounded-[11px] text-xs font-medium text-zinc-400 hover:text-white hover:bg-white/[0.06]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-[11px] text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              <span>{submitting ? 'Verifying Handle...' : 'Enroll Student'}</span>
            </button>
          </div>
        </form>
      </AppleModalSheet>

      {/* Executive Report Modal Sheet */}
      <AppleModalSheet
        open={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        title="Classroom Roster & Performance Briefing"
        subtitle="Algorithms & Competitive Programming 2026 · Lead Instructor Abubakr Juraev"
        maxWidth="xl"
        footer={
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-[11px] text-zinc-500 tabular-nums">
              Generated{' '}
              {new Date().toLocaleDateString('en-US', {
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const md =
                    `# Classroom Student Roster Report\n` +
                    `*Date:* ${new Date().toLocaleDateString()}\n` +
                    `*Coach:* Abubakr Juraev\n` +
                    `*Total Enrolled:* ${students.length}\n` +
                    `*Active Members:* ${activeCount}\n\n` +
                    `## Student Standings\n` +
                    students
                      .slice()
                      .sort((a, b) => (b.stats?.rating || 0) - (a.stats?.rating || 0))
                      .map(
                        (s, i) =>
                          `${i + 1}. **${s.name}** (@${s.codeforcesHandle}) - Rating: ${
                            s.stats?.rating || 0
                          } (${s.stats?.rank || 'unrated'}), Solved: ${s.stats?.solvedCount || 0}`
                      )
                      .join('\n');
                  navigator.clipboard.writeText(md);
                  setReportCopied(true);
                  setTimeout(() => setReportCopied(false), 2000);
                }}
                className="px-3.5 py-2 rounded-[11px] glass-pill text-xs font-medium text-zinc-200 hover:text-white inline-flex items-center gap-1.5"
              >
                {reportCopied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{reportCopied ? 'Copied Markdown' : 'Copy Markdown'}</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-[11px] bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / Save PDF</span>
              </button>
            </div>
          </div>
        }
      >
        <div className="space-y-6 text-zinc-200 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
            <div className="p-3.5 rounded-[14px] bg-white/[0.03] border border-white/[0.08] space-y-1">
              <span className="caption-label text-[10px] text-zinc-400">Total Students</span>
              <div className="text-xl font-semibold text-white">{students.length}</div>
            </div>
            <div className="p-3.5 rounded-[14px] bg-white/[0.03] border border-white/[0.08] space-y-1">
              <span className="caption-label text-[10px] text-zinc-400">Active Solvers</span>
              <div className="text-xl font-semibold text-emerald-400">{activeCount}</div>
            </div>
            <div className="p-3.5 rounded-[14px] bg-white/[0.03] border border-white/[0.08] space-y-1">
              <span className="caption-label text-[10px] text-zinc-400">Rated Average</span>
              <div className="text-xl font-semibold text-blue-400">{avgRating}</div>
            </div>
            <div className="p-3.5 rounded-[14px] bg-white/[0.03] border border-white/[0.08] space-y-1">
              <span className="caption-label text-[10px] text-zinc-400">Problems Solved</span>
              <div className="text-xl font-semibold text-amber-400">{totalSolved}</div>
            </div>
          </div>

          <div className="space-y-2">
            <span className="caption-label text-[10px] text-zinc-400 block">
              Ranked Roster ({students.length})
            </span>
            <AppleTable>
              <AppleTableHeader>
                <tr>
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Student</th>
                  <th className="py-2.5 px-3">Handle</th>
                  <th className="py-2.5 px-3 text-right">Rating</th>
                  <th className="py-2.5 px-3">Rank</th>
                  <th className="py-2.5 px-3 text-right">Solved</th>
                  <th className="py-2.5 px-3 text-right">Contests</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </AppleTableHeader>
              <AppleTableBody>
                {students
                  .slice()
                  .sort((a, b) => (b.stats?.rating || 0) - (a.stats?.rating || 0))
                  .map((s, idx) => (
                    <AppleTableRow key={s.id}>
                      <td className="py-2.5 px-3 text-zinc-500 text-xs">{idx + 1}</td>
                      <td className="py-2.5 px-3 font-medium text-zinc-100 text-xs">{s.name}</td>
                      <td className="py-2.5 px-3 font-mono text-blue-400 text-xs">
                        @{s.codeforcesHandle}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-semibold text-xs ${getRankColor(
                          s.stats?.rank || 'unrated'
                        )}`}
                      >
                        {s.stats?.rating || 0}
                      </td>
                      <td className="py-2.5 px-3 capitalize text-xs text-zinc-400">
                        {s.stats?.rank || 'unrated'}
                      </td>
                      <td className="py-2.5 px-3 text-right text-emerald-400 font-medium text-xs">
                        {s.stats?.solvedCount || 0}
                      </td>
                      <td className="py-2.5 px-3 text-right text-zinc-300 text-xs">
                        {s.stats?.contestCount || 0}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                            s.active
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                              : 'bg-white/[0.04] text-zinc-500 border border-white/[0.08]'
                          }`}
                        >
                          {s.active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                    </AppleTableRow>
                  ))}
              </AppleTableBody>
            </AppleTable>
          </div>
        </div>
      </AppleModalSheet>
    </div>
  );
}
