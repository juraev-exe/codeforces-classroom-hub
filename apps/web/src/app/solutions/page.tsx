'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Code2,
  Search,
  ExternalLink,
  Copy,
  Check,
  Filter,
  CheckCircle2,
  Flame,
  Award,
  Layers,
  FileCode,
  X,
  Tag,
  ArrowUpRight,
  BookOpen,
} from 'lucide-react';
import solvedProblemsData from '@/data/solved_problems.json';

interface SolvedProblem {
  id: string;
  title: string;
  code: string;
  contestId: number | null;
  index: string;
  category: string;
  platform: string;
  url: string;
  rating: number;
  tags: string[];
  relativePath: string;
  lineCount: number;
  codeContent: string;
}

const solvedProblems = solvedProblemsData as SolvedProblem[];

export default function SolutionsPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedProblem, setSelectedProblem] = useState<SolvedProblem | null>(null);
  const [copied, setCopied] = useState(false);

  // Filter solutions
  const filteredProblems = useMemo(() => {
    return solvedProblems.filter((p) => {
      const matchesCategory =
        selectedCategory === 'all' ||
        (selectedCategory === 'beginner' && p.category.includes('Beginner')) ||
        (selectedCategory === 'contests' && p.category.includes('Contest')) ||
        (selectedCategory === 'leetcode' && p.platform === 'LeetCode') ||
        (selectedCategory === 'acmp' && p.platform === 'ACMP');

      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.platform.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q));

      return matchesCategory && matchesSearch;
    });
  }, [searchQuery, selectedCategory]);

  const stats = useMemo(() => {
    const total = solvedProblems.length;
    const beginner = solvedProblems.filter((p) => p.category.includes('Beginner')).length;
    const contests = solvedProblems.filter((p) => p.category.includes('Contest')).length;
    const leetcode = solvedProblems.filter((p) => p.platform === 'LeetCode').length;
    const acmp = solvedProblems.filter((p) => p.platform === 'ACMP').length;
    return { total, beginner, contests, leetcode, acmp };
  }, []);

  function handleCopy(text: string) {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function getRatingBadge(rating: number) {
    if (rating >= 1400) return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30';
    if (rating >= 1200) return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    if (rating >= 1000) return 'bg-green-500/15 text-green-300 border-green-500/30';
    return 'bg-zinc-500/15 text-zinc-300 border-zinc-500/30';
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 glass-panel border border-white/[0.08] shadow-2xl">
        <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Verified Solved Archive</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight flex items-center gap-3">
              C++ Practice Solutions Library
            </h1>
            <p className="text-sm text-zinc-400 max-w-2xl">
              Curated repository of tested C++ solutions across Codeforces Beginner 100, competitive contest rounds, and LeetCode problems from <code className="text-zinc-300 font-mono text-xs bg-white/[0.05] px-1.5 py-0.5 rounded">Basics-projects</code>.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/analytics"
              className="px-4 py-2.5 rounded-xl glass-pill hover:bg-white/[0.08] text-zinc-200 text-xs font-semibold border border-white/10 flex items-center gap-2 transition"
            >
              <span>View Analytics</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400" />
            </Link>
          </div>
        </div>
      </div>

      {/* KPI Stats Ribbon */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="glass-panel p-4 rounded-2xl border border-white/[0.08] space-y-1">
          <div className="flex items-center justify-between text-zinc-400 text-xs">
            <span>Total Solved</span>
            <Code2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-white font-mono">{stats.total}</div>
          <div className="text-[11px] text-zinc-500">Across all platforms</div>
        </div>

        <div className="glass-panel p-4 rounded-2xl border border-white/[0.08] space-y-1">
          <div className="flex items-center justify-between text-zinc-400 text-xs">
            <span>CF Beginner 100</span>
            <BookOpen className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-black text-blue-400 font-mono">{stats.beginner}</div>
          <div className="text-[11px] text-zinc-500">Standard practice list</div>
        </div>

        <div className="glass-panel p-4 rounded-2xl border border-white/[0.08] space-y-1">
          <div className="flex items-center justify-between text-zinc-400 text-xs">
            <span>Contest Rounds</span>
            <Flame className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-black text-amber-400 font-mono">{stats.contests}</div>
          <div className="text-[11px] text-zinc-500">Div 2/3 contest solves</div>
        </div>

        <div className="glass-panel p-4 rounded-2xl border border-white/[0.08] space-y-1">
          <div className="flex items-center justify-between text-zinc-400 text-xs">
            <span>LeetCode & ACMP</span>
            <Award className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-2xl font-black text-purple-400 font-mono">{stats.leetcode + stats.acmp}</div>
          <div className="text-[11px] text-zinc-500">{stats.leetcode} LC &bull; {stats.acmp} ACMP</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="glass-panel p-4 rounded-2xl border border-white/[0.08] flex flex-col sm:flex-row items-center justify-between gap-4">
        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {[
            { id: 'all', label: 'All Problems', count: stats.total },
            { id: 'beginner', label: 'Beginner 100', count: stats.beginner },
            { id: 'contests', label: 'Contests', count: stats.contests },
            { id: 'leetcode', label: 'LeetCode', count: stats.leetcode },
            { id: 'acmp', label: 'ACMP', count: stats.acmp },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap flex items-center gap-1.5 ${
                selectedCategory === cat.id
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              <span>{cat.label}</span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-black/40 text-zinc-300">
                {cat.count}
              </span>
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search problems, codes, tags..."
            className="w-full pl-9 pr-4 py-2 bg-black/40 border border-white/10 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500/50 transition font-mono"
          />
        </div>
      </div>

      {/* Solutions Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredProblems.map((prob) => (
          <div
            key={prob.relativePath}
            className="glass-panel p-4 rounded-2xl border border-white/[0.08] hover:border-emerald-500/30 transition-all hover:-translate-y-0.5 space-y-3 group flex flex-col justify-between"
          >
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold px-2 py-0.5 rounded-lg bg-white/[0.06] text-zinc-200 border border-white/10">
                  {prob.code || prob.index || prob.platform}
                </span>

                <span
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border ${getRatingBadge(
                    prob.rating
                  )}`}
                >
                  ★ {prob.rating}
                </span>
              </div>

              <div>
                <h3 className="text-sm font-bold text-white group-hover:text-emerald-300 transition line-clamp-1">
                  {prob.title}
                </h3>
                <p className="text-[11px] text-zinc-400 font-mono mt-0.5">
                  {prob.category} &bull; {prob.lineCount} lines
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => setSelectedProblem(prob)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/25 font-semibold text-[11px] transition active:scale-95"
              >
                <FileCode className="w-3.5 h-3.5" />
                <span>View C++ Code</span>
              </button>

              {prob.url && (
                <a
                  href={prob.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 text-zinc-400 hover:text-white transition text-[11px]"
                  title="Open on official website"
                >
                  <span>Problem</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        ))}
      </div>

      {filteredProblems.length === 0 && (
        <div className="text-center py-12 glass-panel rounded-3xl border border-white/[0.08] text-zinc-500 space-y-2">
          <Code2 className="w-8 h-8 mx-auto text-zinc-600" />
          <p className="text-sm font-semibold text-zinc-400">No solutions found matching "{searchQuery}"</p>
          <button
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('all');
            }}
            className="text-xs text-emerald-400 hover:underline"
          >
            Clear filters
          </button>
        </div>
      )}

      {/* Code Viewer Modal */}
      {selectedProblem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="relative w-full max-w-3xl max-h-[85vh] bg-[#0c0d12] border border-white/10 rounded-3xl shadow-2xl flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-white/10 flex items-center justify-between bg-white/[0.02]">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    {selectedProblem.code || selectedProblem.platform}
                  </span>
                  <h2 className="text-base font-bold text-white">{selectedProblem.title}</h2>
                </div>
                <p className="text-xs text-zinc-400 font-mono">
                  {selectedProblem.category} &bull; {selectedProblem.lineCount} lines &bull; GNU C++17
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(selectedProblem.codeContent)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-zinc-200 text-xs font-semibold transition border border-white/10 active:scale-95"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-300">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Code</span>
                    </>
                  )}
                </button>

                {selectedProblem.url && (
                  <a
                    href={selectedProblem.url}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-zinc-300 hover:text-white transition border border-white/10"
                    title="Open problem on platform"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedProblem(null)}
                  className="p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-zinc-400 hover:text-white transition border border-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Code Body */}
            <div className="flex-1 overflow-y-auto p-5 font-mono text-xs text-emerald-300 bg-black/60 selection:bg-emerald-500/30">
              <pre className="leading-relaxed whitespace-pre-wrap">{selectedProblem.codeContent}</pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
