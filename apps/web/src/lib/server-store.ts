import os from 'os';
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { databaseRequired, supabase, supabaseReady } from './supabase';
import {
  escapeHtml,
  getDailyPotd,
  getSolvedProblemKeySet,
  getTashkentDateParts,
  getWebUrl,
  parseIdList,
  sendHtmlMessage,
} from './telegram-utils';
import { diagnoseStudentSync, parseSafeTags } from './ai-coach/ai-coach.service';
import type {
  Assignment,
  AssignmentProblem,
  AssignmentWithProgress,
  StudentAssignmentProgress,
  AppSettings,
  BrandTheme,
  LeaderboardMetric,
  DensityMode,
  PotdTarget,
  Student,
  StudentDetailResponse,
  CFRatingChange,
  SubmissionRecord,
  ContestParticipationRecord,
  LeaderboardEntry,
} from '@cf-hub/types';

export type { AppSettings, BrandTheme, LeaderboardMetric, DensityMode, PotdTarget };

export interface ClassroomData {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  studentCount?: number;
}

export interface StudentStatsData {
  id: string;
  studentId: string;
  rating: number;
  rank: string;
  maxRating: number;
  maxRank: string;
  solvedCount: number;
  contestCount: number;
  avatar: string;
  lastSyncedAt: string;
  lastOnlineTimeSeconds?: number;
}

export interface StudentData {
  id: string;
  name: string;
  codeforcesHandle: string;
  classId: string;
  className?: string;
  group?: string;
  age?: number;
  telegramChatId?: number | string;
  telegramUsername?: string;
  potdStreak?: number;
  lastPotdDate?: string;
  notifyEnabled?: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  stats: StudentStatsData | null;
  submissions?: any[];
  contestParticipations?: any[];
}

function getStorageFile(): string {
  if (process.env.VERCEL) {
    return path.join(os.tmpdir(), 'cf_hub_store_v1.json');
  }
  const localFile = path.resolve(process.cwd(), 'classroom_data.json');
  try {
    if (fs.existsSync(localFile)) {
      fs.accessSync(localFile, fs.constants.W_OK);
      return localFile;
    }
    fs.writeFileSync(localFile, '', { flag: 'a' });
    return localFile;
  } catch {
    return path.join(os.tmpdir(), 'cf_hub_store_v1.json');
  }
}

const STORAGE_FILE = getStorageFile();

// Initial state
const INITIAL_CLASSES: ClassroomData[] = [
  {
    id: 'class-algorithms-2026',
    name: 'Algorithms & Competitive Programming 2026',
    description:
      'Official competitive programming and algorithms training batch led by Abubakr Juraev.',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: new Date().toISOString(),
    studentCount: 1,
  },
];

const INITIAL_STUDENTS: StudentData[] = [
  {
    id: '46427f87-007e-4327-bca3-e9e9b3056a9c',
    name: 'Abubakr Juraev',
    codeforcesHandle: 'AbubakrJ',
    classId: 'class-algorithms-2026',
    className: 'Algorithms & Competitive Programming 2026',
    group: 'Teacher & Lead',
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: new Date().toISOString(),
    stats: {
      id: 'stats-abubakrj',
      studentId: '46427f87-007e-4327-bca3-e9e9b3056a9c',
      rating: 693,
      rank: 'newbie',
      maxRating: 693,
      maxRank: 'newbie',
      solvedCount: 58,
      contestCount: 1,
      avatar: 'https://userpic.codeforces.org/1970880/title/66afacde68a45195.jpg',
      lastSyncedAt: new Date().toISOString(),
    },
    submissions: [],
    contestParticipations: [],
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  teacherName: 'Abubakr Juraev',
  teacherHandle: 'AbubakrJ',
  teacherTitle: 'Lead Algorithms & CP Coach',
  acmpId: '515125',
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || '',
  telegramAdminIds: process.env.TELEGRAM_ADMIN_IDS || '',
  contestAlertEnabled: true,
  contestAlertMinutesBefore: 30,
  ratingDigestEnabled: true,
  pollIntervalMinutes: 30,
  cfApiKey: process.env.CODEFORCES_API_KEY || '',
  cfApiSecret: process.env.CODEFORCES_API_SECRET || '',
  lastNotifiedContestIds: [],

  // White-label & Academy Branding
  academyName: 'Codeforces Classroom Hub',
  academyTagline: 'Algorithms & Competitive Programming 2026',
  academyLogoText: 'CF',
  brandTheme: 'blue',

  // Leaderboard & Competition Customization
  leaderboardRankingMetric: 'rating',
  showUnratedInLeaderboard: true,
  minRatingFilter: 0,

  // Telegram Bot Customization
  telegramWelcomeMessage: "Welcome to Coach Abubakr's Algorithms classroom! Solve problems, track ratings, and compete live.",
  potdRatingTarget: 'all',

  // Report Card & Certification
  reportCardIssuer: 'Lead Algorithms & CP Coach',
  reportCardAccreditation: 'Classroom Hub Verified Authenticity',
  reportCardShowSignature: true,

  // UI & Display Preferences
  densityMode: 'comfortable',
};

export interface RegistrationSession {
  step: 'waiting_name' | 'waiting_handle_or_link' | 'waiting_age' | 'waiting_confirmation';
  name?: string;
  codeforcesHandle?: string;
  age?: number;
  cfUser?: any;
  solvedCount?: number;
  classId?: string;
  updatedAt: number;
}

const DEFAULT_ASSIGNMENTS: Assignment[] = [
  {
    id: 'assign-dp-drill-1',
    title: 'Dynamic Programming Foundations: 1D & Subsequences',
    description: 'Master core transition state formulation on classic Div. 2 / Div. 3 problems.',
    classId: 'class-olympiad-2026',
    className: 'Olympiad Algorithms 2026',
    problems: [
      {
        id: '706B',
        contestId: 706,
        index: 'B',
        name: 'Interesting drink',
        rating: 1100,
        url: 'https://codeforces.com/problemset/problem/706/B',
      },
      {
        id: '455A',
        contestId: 455,
        index: 'A',
        name: 'Boredom',
        rating: 1500,
        url: 'https://codeforces.com/problemset/problem/455/A',
      },
      {
        id: '189A',
        contestId: 189,
        index: 'A',
        name: 'Cut Ribbon',
        rating: 1300,
        url: 'https://codeforces.com/problemset/problem/189/A',
      },
    ],
    dueDate: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
  },
  {
    id: 'assign-bs-pointers-2',
    title: 'Two Pointers & Binary Search on Answer',
    description: 'Precision binary search conditions and sliding window optimizations.',
    classId: 'class-olympiad-2026',
    className: 'Olympiad Algorithms 2026',
    problems: [
      {
        id: '279B',
        contestId: 279,
        index: 'B',
        name: 'Books',
        rating: 1400,
        url: 'https://codeforces.com/problemset/problem/279/B',
      },
      {
        id: '670D1',
        contestId: 670,
        index: 'D1',
        name: 'Magic Powder - 1',
        rating: 1200,
        url: 'https://codeforces.com/problemset/problem/670/D1',
      },
    ],
    dueDate: new Date(Date.now() + 4 * 24 * 3600 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 1 * 24 * 3600 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 1 * 24 * 3600 * 1000).toISOString(),
  },
];

interface StoreSchema {
  classes: ClassroomData[];
  students: StudentData[];
  settings?: AppSettings;
  registrationSessions?: Record<string, RegistrationSession>;
  assignments?: Assignment[];
  // telegram_state rows when there is no database (local runs)
  state?: Record<string, any>;
}

function loadStore(): StoreSchema {
  try {
    if (fs.existsSync(STORAGE_FILE)) {
      const data = fs.readFileSync(STORAGE_FILE, 'utf-8').trim();
      if (data) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed.classes) && Array.isArray(parsed.students)) {
          return {
            classes: parsed.classes,
            students: parsed.students,
            settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
            registrationSessions: parsed.registrationSessions || {},
            assignments: Array.isArray(parsed.assignments)
              ? parsed.assignments
              : [...DEFAULT_ASSIGNMENTS],
            state: parsed.state || {},
          };
        }
      }
    }
  } catch (err) {
    console.warn('Could not read persistent store, using initial data:', err);
  }
  return {
    classes: [...INITIAL_CLASSES],
    students: [...INITIAL_STUDENTS],
    settings: { ...DEFAULT_SETTINGS },
    registrationSessions: {},
    assignments: [...DEFAULT_ASSIGNMENTS],
  };
}

function saveStore(data: StoreSchema) {
  try {
    fs.writeFileSync(STORAGE_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Could not persist store to disk:', err);
  }
}

export interface BotConfig {
  adminIds: string[];
  groupIds: string[];
  assignments?: Assignment[];
  classes?: ClassroomData[];
  settings?: Partial<AppSettings>;
}

/** A question a student asked, stored as one telegram_state row per question. */
export interface StudentQuestion {
  id: string;
  studentId: string;
  studentName: string;
  handle: string;
  className: string;
  problem?: string;
  text: string;
  createdAt: string;
  reply?: string;
  repliedAt?: string;
}

/** The database can't be reached. Sign-in and saving must stop, not carry on with a guess. */
export class DatabaseError extends Error {
  constructor(detail: string) {
    super('The database could not be reached. Please try again later.');
    console.error('[telegram_state]', detail);
  }
}

// In-memory cache
let memoryStore = loadStore();
let supabaseHydrated = false;
let cachedBotConfig: BotConfig | null = null;
// synced: the database count already included in own + others
const rateLimits = new Map<string, { own: number; others: number; synced: number; resetAt: number }>();

export async function sendTelegramNotification(
  text: string,
  customChatId?: string,
  options?: { includeGroups?: boolean; extra?: Record<string, any> }
): Promise<{ success: boolean; error?: string; sentCount?: number }> {
  const settings = { ...DEFAULT_SETTINGS, ...(memoryStore.settings || {}) };
  const token = process.env.TELEGRAM_BOT_TOKEN || settings.telegramBotToken || '';
  if (!token) {
    return { success: false, error: 'Telegram bot token is not configured' };
  }

  let botConfig: BotConfig = cachedBotConfig || { adminIds: [], groupIds: [] };
  if (!cachedBotConfig && !customChatId) {
    try {
      botConfig = await serverStore.getBotConfig();
    } catch {}
  }

  const recipientSet = new Set<string>();
  if (customChatId) {
    recipientSet.add(String(customChatId).trim());
  } else {
    for (const id of parseIdList(process.env.TELEGRAM_ADMIN_IDS)) recipientSet.add(id);
    for (const id of parseIdList(settings.telegramAdminIds)) recipientSet.add(id);
    for (const id of botConfig.adminIds || []) {
      if (id) recipientSet.add(String(id).trim());
    }
    if (options?.includeGroups) {
      for (const gid of botConfig.groupIds || []) {
        if (gid) recipientSet.add(String(gid).trim());
      }
    }
  }

  const chatIds = Array.from(recipientSet).filter(Boolean);
  if (chatIds.length === 0) {
    return { success: false, error: 'No Telegram recipient chat ID configured' };
  }

  let lastError = '';
  let delivered = 0;

  for (const chatId of chatIds) {
    const res = await sendHtmlMessage(chatId, text, options?.extra || {}, token);
    if (!res.ok) {
      lastError = res.description || 'Failed to dispatch Telegram message';
    } else {
      delivered++;
    }
  }

  return delivered > 0
    ? { success: true, sentCount: delivered }
    : { success: false, error: lastError || 'Failed to dispatch Telegram message', sentCount: 0 };
}

export async function fetchCF<T>(endpoint: string, params: Record<string, string> = {}): Promise<T> {
  const query = new URLSearchParams(params).toString();
  const url = `https://codeforces.com/api/${endpoint}${query ? `?${query}` : ''}`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Codeforces-Classroom-Hub/1.0',
      Accept: 'application/json',
    },
    next: { revalidate: 60 },
  });

  if (!res.ok) {
    throw new Error(`Codeforces API returned HTTP ${res.status}`);
  }

  const json = await res.json();
  if (json.status !== 'OK') {
    throw new Error(json.comment || 'Codeforces API error');
  }
  return json.result as T;
}

function mapSubmission(s: any) {
  return {
    id: String(s.id),
    problemId: `${s.problem?.contestId}${s.problem?.index}`,
    problemName: s.problem?.name || 'Problem',
    contestId: s.problem?.contestId,
    index: s.problem?.index,
    rating: s.problem?.rating,
    tags: s.problem?.tags ? JSON.stringify(s.problem.tags) : '[]',
    verdict: s.verdict,
    language: s.programmingLanguage,
    passedTestCount: s.passedTestCount,
    timeConsumedMillis: s.timeConsumedMillis,
    memoryConsumedBytes: s.memoryConsumedBytes,
    submittedAt: new Date((s.creationTimeSeconds || 0) * 1000).toISOString(),
  };
}

export const serverStore = {
  // --- Strict state: these throw DatabaseError on failure, while the *BotState functions only log it ---

  async readState<T = any>(key: string): Promise<T | null> {
    if (!databaseRequired) return (memoryStore.state?.[key] as T) ?? null;
    const { data, error } = await supabase.from('telegram_state').select('value').eq('key', key).maybeSingle();
    if (error) throw new DatabaseError(`read(${key}): ${error.message}`);
    return (data?.value as T) ?? null;
  },

  async listState<T = any>(prefix: string): Promise<{ key: string; value: T }[]> {
    if (!databaseRequired) {
      return Object.entries(memoryStore.state || {}).filter(([key]) => key.startsWith(prefix)).map(([key, value]) => ({ key, value }));
    }
    // ponytail: newest 500 rows, add paging if a class ever asks more questions than that
    const { data, error } = await supabase
      .from('telegram_state')
      .select('key, value')
      .like('key', `${prefix}%`)
      .order('updated_at', { ascending: false })
      .limit(500);
    if (error) throw new DatabaseError(`list(${prefix}): ${error.message}`);
    // "_" is a wildcard for like, so check the prefix again
    return ((data || []) as { key: string; value: T }[]).filter((row) => row.key.startsWith(prefix));
  },

  async writeState(key: string, value: any): Promise<void> {
    if (!databaseRequired) {
      memoryStore.state = { ...memoryStore.state, [key]: value };
      return saveStore(memoryStore);
    }
    const { error } = await supabase
      .from('telegram_state')
      .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
    if (error) throw new DatabaseError(`write(${key}): ${error.message}`);
  },

  /** False when the key already exists, so of two people claiming a handle only one wins. */
  async createState(key: string, value: any): Promise<boolean> {
    if (!databaseRequired) {
      if (memoryStore.state?.[key]) return false;
      await this.writeState(key, value);
      return true;
    }
    const { error } = await supabase
      .from('telegram_state')
      .insert({ key, value, updated_at: new Date().toISOString() });
    if (error?.code === '23505') return false;
    if (error) throw new DatabaseError(`create(${key}): ${error.message}`);
    return true;
  },

  async removeState(keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    if (!databaseRequired) {
      for (const key of keys) delete memoryStore.state?.[key];
      return saveStore(memoryStore);
    }
    const { error } = await supabase.from('telegram_state').delete().in('key', keys);
    if (error) throw new DatabaseError(`remove: ${error.message}`);
  },

  async getBotState<T = any>(key: string): Promise<T | null> {
    try {
      const { data, error } = await supabase
        .from('telegram_state')
        .select('value')
        .eq('key', key)
        .maybeSingle();
      if (error) {
        console.warn(`[telegram_state] get(${key}) error:`, error.message);
        return null;
      }
      return (data?.value as T) ?? null;
    } catch (err: any) {
      console.warn(`[telegram_state] get(${key}) exception:`, err?.message || err);
      return null;
    }
  },

  async setBotState<T = any>(key: string, value: T): Promise<void> {
    try {
      const { error } = await supabase
        .from('telegram_state')
        .upsert(
          { key, value: value as any, updated_at: new Date().toISOString() },
          { onConflict: 'key' }
        );
      if (error) {
        console.error(`[telegram_state] set(${key}) error:`, error.message);
      }
    } catch (err: any) {
      console.error(`[telegram_state] set(${key}) exception:`, err?.message || err);
    }
  },

  async deleteBotState(key: string): Promise<void> {
    try {
      const { error } = await supabase.from('telegram_state').delete().eq('key', key);
      if (error) {
        console.warn(`[telegram_state] delete(${key}) error:`, error.message);
      }
    } catch (err: any) {
      console.warn(`[telegram_state] delete(${key}) exception:`, err?.message || err);
    }
  },

  async getBotConfig(): Promise<BotConfig> {
    const remote = await this.getBotState<Partial<BotConfig>>('bot_config');
    // null can also mean a failed read; keep the last known config so a later save can't wipe it
    if (!remote && cachedBotConfig) return cachedBotConfig;
    const merged: BotConfig = {
      adminIds: Array.isArray(remote?.adminIds) ? remote!.adminIds.map(String) : [],
      groupIds: Array.isArray(remote?.groupIds) ? remote!.groupIds.map(String) : [],
      assignments: Array.isArray(remote?.assignments) ? remote!.assignments : undefined,
      classes: Array.isArray(remote?.classes) ? remote!.classes : undefined,
      settings: remote?.settings,
    };
    cachedBotConfig = merged;
    if (merged.assignments) memoryStore.assignments = merged.assignments;
    if (merged.classes && !this.isDemoActive()) memoryStore.classes = merged.classes;
    if (merged.settings) memoryStore.settings = { ...this.getSettings(), ...merged.settings };
    return merged;
  },

  async saveBotConfig(partial: Partial<BotConfig>): Promise<BotConfig> {
    // Read it fresh: another server may have saved a class or problem set since this one last looked
    const current = await this.readState<Partial<BotConfig>>('bot_config');
    const next: BotConfig = { adminIds: [], groupIds: [], ...current, ...partial };
    await this.writeState('bot_config', next);
    cachedBotConfig = next;
    return next;
  },

  async getSentAlerts(): Promise<Set<string>> {
    const arr = await this.getBotState<string[]>('sent_alerts');
    const settings = this.getSettings();
    const set = new Set<string>([
      ...(Array.isArray(arr) ? arr.map(String) : []),
      ...(settings.lastNotifiedContestIds || []).map(String),
    ]);
    return set;
  },

  async markAlertsSent(keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    const existing = await this.getBotState<string[]>('sent_alerts');
    const list = Array.isArray(existing) ? existing.map(String) : [];
    const seen = new Set(list);
    for (const k of keys) {
      if (!seen.has(k)) {
        seen.add(k);
        list.push(k);
      }
    }
    const capped = list.slice(-300);
    await this.setBotState('sent_alerts', capped);
  },

  async checkAndIncrementRateLimit(
    id: string,
    limitPerHour: number
  ): Promise<{ allowed: boolean; remaining: number }> {
    const key = `ratelimit:${id}`;
    const now = Date.now();
    if (rateLimits.size > 1000) {
      rateLimits.forEach((v, k) => { if (now > v.resetAt) rateLimits.delete(k); });
    }

    // Each request takes its place in memory before any await, so parallel requests can't all slip
    // through. The database adds what other server instances have let in.
    let entry = rateLimits.get(key);
    if (!entry || now > entry.resetAt) {
      entry = { own: 0, others: 0, synced: 0, resetAt: now + 3600 * 1000 };
      rateLimits.set(key, entry);
    }
    const place = ++entry.own;
    if (place + entry.others > limitPerHour) return { allowed: false, remaining: 0 };

    const remote = await this.getBotState<{ count: number; resetAt: number }>(key);
    if (remote && typeof remote.resetAt === 'number' && now <= remote.resetAt) {
      entry.others += Math.max(0, remote.count - entry.synced);
      entry.resetAt = remote.resetAt;
    }
    const total = entry.own + entry.others;
    entry.synced = total;
    if (place + entry.others > limitPerHour) return { allowed: false, remaining: 0 };
    await this.setBotState(key, { count: total, resetAt: entry.resetAt });
    return { allowed: true, remaining: limitPerHour - place - entry.others };
  },

  async getRegistrationSessionAsync(chatId: string | number): Promise<RegistrationSession | null> {
    const key = `session:${String(chatId)}`;
    const remote = await this.getBotState<RegistrationSession>(key);
    const session = remote || this.getRegistrationSession(chatId);
    if (!session) return null;
    if (Date.now() - session.updatedAt > 30 * 60 * 1000) {
      await this.clearRegistrationSessionAsync(chatId);
      return null;
    }
    return session;
  },

  async setRegistrationSessionAsync(
    chatId: string | number,
    session: RegistrationSession
  ): Promise<void> {
    const stamped: RegistrationSession = { ...session, updatedAt: Date.now() };
    this.setRegistrationSession(chatId, stamped);
    await this.setBotState(`session:${String(chatId)}`, stamped);
  },

  async clearRegistrationSessionAsync(chatId: string | number): Promise<void> {
    this.clearRegistrationSession(chatId);
    await this.deleteBotState(`session:${String(chatId)}`);
  },

  async linkStudentTelegram(
    studentId: string,
    chatId: string | number,
    username?: string
  ): Promise<void> {
    const student = memoryStore.students.find((s) => s.id === studentId);
    const chatStr = String(chatId);
    const cleanUser = username ? username.replace(/^@/, '').trim() : undefined;
    if (student) {
      student.telegramChatId = chatStr;
      if (cleanUser) student.telegramUsername = cleanUser;
      student.updatedAt = new Date().toISOString();
      saveStore(memoryStore);
    }
    try {
      const patch: {
        telegram_chat_id: string;
        updated_at: string;
        telegram_username?: string;
      } = {
        telegram_chat_id: chatStr,
        updated_at: new Date().toISOString(),
      };
      if (cleanUser) patch.telegram_username = cleanUser;
      const { error } = await supabase.from('students').update(patch).eq('id', studentId);
      if (error) console.warn('[Supabase linkStudentTelegram] Error:', error.message);
    } catch (err: any) {
      console.warn('[Supabase linkStudentTelegram] Exception:', err?.message || err);
    }
  },

  async recordPotdSolve(
    studentId: string,
    dateStr: string
  ): Promise<{ streak: number; alreadyCounted: boolean }> {
    const student = memoryStore.students.find((s) => s.id === studentId);
    if (!student) return { streak: 1, alreadyCounted: false };

    // An older POTD button must not reset the streak or move the date backwards (ISO dates sort as text)
    if (student.lastPotdDate && student.lastPotdDate >= dateStr) {
      return { streak: student.potdStreak || 1, alreadyCounted: true };
    }

    const prevDateMs = Date.parse(`${dateStr}T00:00:00Z`) - 86400000;
    const yesterdayStr = new Date(prevDateMs).toISOString().slice(0, 10);
    const nextStreak =
      student.lastPotdDate === yesterdayStr ? (student.potdStreak || 0) + 1 : 1;

    student.potdStreak = nextStreak;
    student.lastPotdDate = dateStr;
    student.updatedAt = new Date().toISOString();
    saveStore(memoryStore);

    try {
      const { error } = await supabase
        .from('students')
        .update({
          potd_streak: nextStreak,
          last_potd_date: dateStr,
          updated_at: student.updatedAt,
        })
        .eq('id', studentId);
      if (error) console.warn('[Supabase recordPotdSolve] Error:', error.message);
    } catch (err: any) {
      console.warn('[Supabase recordPotdSolve] Exception:', err?.message || err);
    }

    return { streak: nextStreak, alreadyCounted: false };
  },

  async syncFromSupabase(): Promise<void> {
    if (this.isDemoActive()) return;
    try {
      const { data, error } = await supabase.from('students').select('*');
      if (error) {
        console.warn('[Supabase Sync] Students query error:', error.message);
      } else if (Array.isArray(data)) {
        if (data.length > 0) {
          const fetched: StudentData[] = data.map((row: any) => ({
            id: row.id,
            name: row.name,
            codeforcesHandle: row.codeforces_handle || row.codeforcesHandle,
            classId: row.class_id || row.classId || 'class-algorithms-2026',
            className: row.class_name || row.className || 'Algorithms & Competitive Programming 2026',
            group: row.group || 'Student',
            age: row.age ? Number(row.age) : undefined,
            telegramChatId: row.telegram_chat_id || row.telegramChatId || undefined,
            telegramUsername: row.telegram_username || row.telegramUsername || undefined,
            potdStreak: row.potd_streak !== undefined && row.potd_streak !== null ? Number(row.potd_streak) : 0,
            lastPotdDate: row.last_potd_date || undefined,
            notifyEnabled: row.notify_enabled ?? true,
            active: row.active ?? true,
            createdAt: row.created_at || row.createdAt || new Date().toISOString(),
            updatedAt: row.updated_at || row.updatedAt || new Date().toISOString(),
            stats: row.stats || null,
            submissions: row.submissions || [],
            contestParticipations: row.contest_participations || row.contestParticipations || [],
          }));

          memoryStore.students = fetched;
          supabaseHydrated = true;
          saveStore(memoryStore);
        } else {
          // If Supabase table exists but is empty, seed initial teacher student
          for (const s of INITIAL_STUDENTS) {
            const { error: seedErr } = await supabase.from('students').upsert({
              id: s.id,
              name: s.name,
              codeforces_handle: s.codeforcesHandle,
              class_id: s.classId,
              class_name: s.className,
              group: s.group,
              active: s.active,
              stats: (s.stats as any),
              submissions: (s.submissions || []) as any,
              contest_participations: (s.contestParticipations || []) as any,
              created_at: s.createdAt,
              updated_at: s.updatedAt,
            }, { onConflict: 'codeforces_handle' });
            if (seedErr) console.warn('[Supabase Seed] Error:', seedErr.message);
          }
        }
      }

      // Hydrate durable Telegram bot config & assignments
      await this.getBotConfig();
    } catch (err) {
      console.warn('[Supabase Sync] Warning:', err);
    }
  },

  getClassrooms(): ClassroomData[] {
    const counts: Record<string, number> = {};
    for (const s of memoryStore.students) {
      counts[s.classId] = (counts[s.classId] || 0) + 1;
    }
    const classes = [...memoryStore.classes];
    // Classes made before they were saved in the database only live on in their students
    for (const s of memoryStore.students) {
      if (!classes.some((c) => c.id === s.classId)) {
        classes.push({ id: s.classId, name: s.className || s.classId, createdAt: s.createdAt, updatedAt: s.createdAt, studentCount: 0 });
      }
    }
    return classes.map((c) => ({
      ...c,
      studentCount: counts[c.id] || 0,
    }));
  },

  async addClassroom(name: string, description?: string): Promise<ClassroomData> {
    if (this.isDemoActive()) throw new Error('Turn off demo mode before you add a class.');
    const id = `class-${Date.now()}`;
    const newClass: ClassroomData = {
      id,
      name,
      description,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      studentCount: 0,
    };
    await this.getBotConfig();
    const classes = [...memoryStore.classes, newClass];
    await this.saveBotConfig({ classes });
    memoryStore.classes = classes;
    saveStore(memoryStore);
    return newClass;
  },

  getStudents(classId?: string, search?: string): StudentData[] {
    if (!supabaseHydrated) {
      memoryStore = loadStore();
    }
    let list = memoryStore.students;
    if (classId) {
      list = list.filter((s) => s.classId === classId);
    }
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.codeforcesHandle.toLowerCase().includes(q)
      );
    }
    return list;
  },

  getStudentById(id: string): StudentData | null {
    if (!supabaseHydrated && memoryStore.students.length === 0) {
      memoryStore = loadStore();
    }
    const q = id.toLowerCase();
    return (
      memoryStore.students.find(
        (s) => s.id === id || s.codeforcesHandle.toLowerCase() === q
      ) || null
    );
  },

  getStudentDetail(id: string): (StudentDetailResponse & Record<string, any>) | null {
    const raw = this.getStudentById(id);
    if (!raw) return null;

    const studentObj: Student = {
      id: raw.id,
      name: raw.name,
      codeforcesHandle: raw.codeforcesHandle,
      classId: raw.classId,
      className: raw.className,
      group: raw.group ?? null,
      age: raw.age ?? null,
      telegramUsername: raw.telegramUsername ?? null,
      telegramChatId: raw.telegramChatId ?? null,
      potdStreak: raw.potdStreak ?? 0,
      lastPotdDate: raw.lastPotdDate ?? null,
      notifyEnabled: raw.notifyEnabled ?? true,
      active: raw.active,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
      stats: raw.stats,
    };

    const rawCps = Array.isArray(raw.contestParticipations) ? raw.contestParticipations : [];
    const ratingHistory: CFRatingChange[] = rawCps
      .map((cp: any, idx: number) => {
        const startIso = cp.ratingUpdateTime || cp.contest?.startTime || '';
        const parsedSec = startIso ? Math.floor(new Date(startIso).getTime() / 1000) : 0;
        const tsSeconds =
          Number(cp.ratingUpdateTimeSeconds) ||
          (Number.isFinite(parsedSec) && parsedSec > 0 ? parsedSec : idx + 1);
        return {
          contestId: Number(cp.contestId || cp.contest?.id || idx + 1),
          contestName: String(cp.contest?.name || cp.contestName || `Contest #${cp.contestId || idx + 1}`),
          handle: raw.codeforcesHandle,
          rank: Number(cp.rank || 0),
          ratingUpdateTimeSeconds: tsSeconds,
          oldRating: Number(cp.oldRating ?? cp.ratingBefore ?? 0),
          newRating: Number(cp.newRating ?? cp.ratingAfter ?? 0),
        };
      })
      .sort((a, b) => a.ratingUpdateTimeSeconds - b.ratingUpdateTimeSeconds);

    const contestParticipation: ContestParticipationRecord[] = ratingHistory.map((r) => ({
      id: `cp-${r.contestId}-${raw.id}`,
      contestId: String(r.contestId),
      studentId: raw.id,
      studentHandle: raw.codeforcesHandle,
      studentName: raw.name,
      rank: r.rank,
      ratingBefore: r.oldRating,
      ratingAfter: r.newRating,
      ratingChange: r.newRating - r.oldRating,
      problemsSolved: 0,
    }));

    const rawSubs = Array.isArray(raw.submissions) ? raw.submissions : [];
    const solvedTagCounts = new Map<string, Set<string>>();
    const solvedDifficultyProblems = new Map<string, number>();

    const recentSubmissions: Array<SubmissionRecord & { problemId?: string }> = rawSubs
      .filter((s: any) => s && typeof s === 'object')
      .map((s: any, idx: number) => {
        const contestId = s.contestId != null ? Number(s.contestId) : null;
        const problemIndex = String(s.index || s.problemIndex || 'A');
        const problemId =
          s.problemId || (contestId ? `${contestId}${problemIndex}` : problemIndex);
        const problemRatingRaw = Number(s.rating ?? s.problemRating ?? 0);
        const problemRating =
          Number.isFinite(problemRatingRaw) && problemRatingRaw > 0 ? problemRatingRaw : null;
        const tags = parseSafeTags(s.tags);
        const verdict = String(s.verdict || 'UNKNOWN');
        const submittedAt =
          s.submittedAt && !Number.isNaN(new Date(s.submittedAt).getTime())
            ? new Date(s.submittedAt).toISOString()
            : new Date(0).toISOString();

        if (verdict === 'OK') {
          const uniqueProbKey = `${contestId || '0'}-${problemIndex.toUpperCase()}`;
          for (const tag of tags) {
            const set = solvedTagCounts.get(tag) || new Set<string>();
            set.add(uniqueProbKey);
            solvedTagCounts.set(tag, set);
          }
          if (problemRating && !solvedDifficultyProblems.has(uniqueProbKey)) {
            solvedDifficultyProblems.set(uniqueProbKey, problemRating);
          }
        }

        return {
          id: String(s.id || s.cfSubmissionId || `sub-${raw.id}-${idx}`),
          studentId: raw.id,
          studentHandle: raw.codeforcesHandle,
          studentName: raw.name,
          studentAvatar: raw.stats?.avatar,
          cfSubmissionId: Number(s.cfSubmissionId || s.id || idx + 1),
          contestId,
          problemId,
          problemIndex,
          problemName: String(s.problemName || `Problem ${problemId}`),
          problemRating,
          tags,
          verdict,
          language: String(s.language || s.programmingLanguage || 'C++'),
          submittedAt,
          timeConsumedMillis: Number(s.timeConsumedMillis || 0),
          memoryConsumedBytes: Number(s.memoryConsumedBytes || 0),
          passedTestCount: Number(s.passedTestCount ?? s.passededTestCount ?? 0),
        };
      })
      .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());

    const tagDistribution = Array.from(solvedTagCounts.entries())
      .map(([tag, set]) => ({ tag, count: set.size }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
      .slice(0, 15);

    const diffCounts: Record<string, number> = {
      '800-999': 0,
      '1000-1199': 0,
      '1200-1399': 0,
      '1400-1599': 0,
      '1600-1899': 0,
      '1900+': 0,
    };
    for (const r of solvedDifficultyProblems.values()) {
      if (r < 1000) diffCounts['800-999']++;
      else if (r < 1200) diffCounts['1000-1199']++;
      else if (r < 1400) diffCounts['1200-1399']++;
      else if (r < 1600) diffCounts['1400-1599']++;
      else if (r < 1900) diffCounts['1600-1899']++;
      else diffCounts['1900+']++;
    }

    const difficultyDistribution = Object.entries(diffCounts).map(([range, count]) => ({
      range,
      count,
    }));

    const aiDiagnostic = diagnoseStudentSync(raw);

    return {
      ...raw,
      student: studentObj,
      stats: raw.stats,
      ratingHistory,
      recentSubmissions,
      tagDistribution,
      difficultyDistribution,
      contestParticipation,
      aiDiagnostic,
    };
  },

  async addStudent(data: {
    name: string;
    codeforcesHandle: string;
    classId: string;
    group?: string;
    age?: number;
    telegramChatId?: number | string;
    telegramUsername?: string;
  }): Promise<StudentData> {
    const handle = data.codeforcesHandle.trim();
    const existing = memoryStore.students.find(
      (s) => s.codeforcesHandle.toLowerCase() === handle.toLowerCase()
    );
    if (existing) {
      throw new Error(`Student with handle "${handle}" is already enrolled.`);
    }

    // Verify with Codeforces API
    const users = await fetchCF<any[]>('user.info', { handles: handle });
    if (!users || users.length === 0) {
      throw new Error(`Codeforces handle "${handle}" was not found.`);
    }
    const cfUser = users[0];

    // Fetch user submissions for solved count
    let solvedCount = 0;
    let submissions: any[] = [];
    try {
      const subs = await fetchCF<any[]>('user.status', {
        handle,
        from: '1',
        count: '1000',
      });
      submissions = subs;
      const solvedProblems = new Set<string>();
      subs.forEach((sub: any) => {
        if (sub.verdict === 'OK' && sub.problem) {
          solvedProblems.add(`${sub.problem.contestId}-${sub.problem.index}`);
        }
      });
      solvedCount = solvedProblems.size;
    } catch {
      // ignore
    }

    // Fetch user rating history
    let contestCount = 0;
    let ratingChanges: any[] = [];
    try {
      ratingChanges = await fetchCF<any[]>('user.rating', { handle });
      contestCount = ratingChanges.length;
    } catch {
      // ignore
    }

    const classes = this.getClassrooms();
    const cls = classes.find((c) => c.id === data.classId) || classes[0];
    const newStudentId = `student-${randomUUID()}`;

    const newStudent: StudentData = {
      id: newStudentId,
      name: data.name.trim(),
      codeforcesHandle: cfUser.handle,
      classId: cls.id,
      className: cls.name,
      group: data.group || 'Student',
      age: data.age,
      telegramChatId: data.telegramChatId,
      telegramUsername: data.telegramUsername,
      active: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      stats: {
        id: `stats-${newStudentId}`,
        studentId: newStudentId,
        rating: cfUser.rating || 0,
        rank: cfUser.rank || 'unrated',
        maxRating: cfUser.maxRating || 0,
        maxRank: cfUser.maxRank || 'unrated',
        solvedCount,
        contestCount,
        avatar: cfUser.titlePhoto || cfUser.avatar || 'https://userpic.codeforces.org/no-avatar.jpg',
          lastOnlineTimeSeconds: cfUser.lastOnlineTimeSeconds || 0,
        lastSyncedAt: new Date().toISOString(),
      },
      submissions: submissions.slice(0, 50).map(mapSubmission),
      contestParticipations: ratingChanges.map((r) => ({
        id: `cp-${r.contestId}-${newStudentId}`,
        contestId: r.contestId,
        contest: {
          id: r.contestId,
          name: r.contestName,
          startTime: new Date((r.ratingUpdateTimeSeconds || 0) * 1000).toISOString(),
        },
        rank: r.rank,
        oldRating: r.oldRating,
        newRating: r.newRating,
      })),
    };

    // Persist permanently to Supabase cloud. Insert, not upsert: a row this instance doesn't know
    // about must not lose its Telegram link and streak.
    let alreadyEnrolled = false;
    let saved = false;
    try {
      const supaPayload: any = {
        id: newStudent.id,
        name: newStudent.name,
        codeforces_handle: newStudent.codeforcesHandle,
        class_id: newStudent.classId,
        class_name: newStudent.className,
        group: newStudent.group,
        active: newStudent.active,
        notify_enabled: true,
        potd_streak: 0,
        stats: newStudent.stats,
        submissions: newStudent.submissions || [],
        contest_participations: newStudent.contestParticipations || [],
        created_at: newStudent.createdAt,
        updated_at: newStudent.updatedAt,
      };
      if (newStudent.age !== undefined) {
        supaPayload.age = newStudent.age;
      }
      if (newStudent.telegramChatId !== undefined) {
        supaPayload.telegram_chat_id = String(newStudent.telegramChatId);
      }
      if (newStudent.telegramUsername) {
        supaPayload.telegram_username = newStudent.telegramUsername.replace(/^@/, '');
      }
      const { error: insertErr } = await supabase.from('students').insert(supaPayload);
      saved = !insertErr;
      if (insertErr) {
        console.error('[Supabase Insert] Error:', insertErr.message);
        alreadyEnrolled = insertErr.code === '23505';
      }
    } catch (supaErr) {
      console.warn('[Supabase Insert] Warning:', supaErr);
    }
    if (alreadyEnrolled) {
      throw new Error(`Student with handle "${handle}" is already enrolled.`);
    }
    if (!saved && databaseRequired) {
      throw new Error('The student could not be saved. Please try again later.');
    }

    memoryStore.students.push(newStudent);
    saveStore(memoryStore);

    return newStudent;
  },

  async deleteStudent(idOrHandle: string): Promise<boolean> {
    const target = idOrHandle.trim().toLowerCase();
    const existing = memoryStore.students.find(
      (s) => s.id.toLowerCase() === target || s.codeforcesHandle.toLowerCase() === target
    );
    if (!existing) return false;

    // Exact match only: ilike would treat "_", "%" and "*" in a handle as wildcards
    if (databaseRequired && !existing.id.startsWith('demo-student-')) {
      const { error } = await supabase
        .from('students')
        .delete()
        .eq('codeforces_handle', existing.codeforcesHandle);
      if (error) throw new Error(`Could not delete student: ${error.message}`);
    }

    memoryStore.students = memoryStore.students.filter((s) => s.id !== existing.id);
    saveStore(memoryStore);

    if (this.isDemoActive()) return true;
    // The student is gone at this point, so leftovers are logged and not reported as a failure
    try {
      const questions = await this.listState(`question:${existing.id}:`);
      await this.removeState([`password:${existing.id}`, ...questions.map((q) => q.key)]);
    } catch {}
    return true;
  },

  getRegistrationSession(chatId: string | number): RegistrationSession | null {
    const key = String(chatId);
    const session = memoryStore.registrationSessions?.[key];
    if (!session) return null;
    // Expire session after 30 minutes of inactivity
    if (Date.now() - session.updatedAt > 30 * 60 * 1000) {
      if (memoryStore.registrationSessions) {
        delete memoryStore.registrationSessions[key];
        saveStore(memoryStore);
      }
      return null;
    }
    return session;
  },

  setRegistrationSession(chatId: string | number, session: RegistrationSession): void {
    if (!memoryStore.registrationSessions) {
      memoryStore.registrationSessions = {};
    }
    memoryStore.registrationSessions[String(chatId)] = {
      ...session,
      updatedAt: Date.now(),
    };
    saveStore(memoryStore);
  },

  clearRegistrationSession(chatId: string | number): void {
    if (memoryStore.registrationSessions?.[String(chatId)]) {
      delete memoryStore.registrationSessions[String(chatId)];
      saveStore(memoryStore);
    }
  },

  getAssignments(classId?: string): AssignmentWithProgress[] {
    const assignments = memoryStore.assignments || [];
    const filtered = classId ? assignments.filter((a) => a.classId === classId) : assignments;
    const allStudents = memoryStore.students || [];
    const classes = this.getClassrooms();

    return filtered.map((assign) => {
      const hasMatchingClass = classes.some((c) => c.id === assign.classId);
      const classStudents = allStudents.filter(
        (s) => s.active && (!assign.classId || !hasMatchingClass || s.classId === assign.classId)
      );

      const studentProgress: StudentAssignmentProgress[] = classStudents.map((st) => {
        const solvedProblemIds = assign.problems
          .filter((prob) => {
            if (!Array.isArray(st.submissions)) return false;
            return st.submissions.some(
              (sub: any) =>
                (sub.problemId === prob.id ||
                  (Number(sub.contestId) === Number(prob.contestId) &&
                    String(sub.index).toUpperCase() === String(prob.index).toUpperCase())) &&
                sub.verdict === 'OK'
            );
          })
          .map((p) => p.id);

        return {
          studentId: st.id,
          studentName: st.name,
          handle: st.codeforcesHandle,
          avatar: st.stats?.avatar,
          solvedCount: solvedProblemIds.length,
          totalCount: assign.problems.length,
          completed: assign.problems.length > 0 && solvedProblemIds.length === assign.problems.length,
          solvedProblemIds,
        };
      });

      const totalRequired = classStudents.length * assign.problems.length;
      const totalSolved = studentProgress.reduce((acc, sp) => acc + sp.solvedCount, 0);
      const completionRate =
        totalRequired > 0 ? Math.round((totalSolved / totalRequired) * 100) : 0;

      return {
        ...assign,
        studentProgress,
        completionRate,
      };
    });
  },

  async addAssignment(data: {
    title: string;
    description?: string;
    classId: string;
    problemInput: string;
    dueDate?: string;
  }): Promise<AssignmentWithProgress> {
    // Load the saved list first, or a cold instance would overwrite it with the defaults
    await this.getBotConfig();
    if (!memoryStore.assignments) {
      memoryStore.assignments = [...DEFAULT_ASSIGNMENTS];
    }

    const classroom = this.getClassrooms().find((c) => c.id === data.classId);
    const className = classroom?.name || 'All Students';

    const rawTokens = data.problemInput
      .split(/[\n,\s]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    const problems: AssignmentProblem[] = [];

    for (const token of rawTokens) {
      const urlMatch = token.match(/codeforces\.com\/(?:problemset\/problem|contest)\/(\d+)\/(?:problem\/)?([a-zA-Z0-9]+)/i);
      let contestId = 0;
      let index = '';

      if (urlMatch) {
        contestId = parseInt(urlMatch[1], 10);
        index = urlMatch[2].toUpperCase();
      } else {
        const tokenMatch = token.match(/^(\d+)([a-zA-Z0-9]+)$/);
        if (tokenMatch) {
          contestId = parseInt(tokenMatch[1], 10);
          index = tokenMatch[2].toUpperCase();
        }
      }

      if (contestId && index) {
        const probId = `${contestId}${index}`;
        if (!problems.some((p) => p.id === probId)) {
          problems.push({
            id: probId,
            contestId,
            index,
            name: `Problem ${contestId}${index}`,
            url: `https://codeforces.com/problemset/problem/${contestId}/${index}`,
          });
        }
      }
    }

    if (problems.length === 0) {
      throw new Error('No valid Codeforces problem IDs or links found. Use a format like 706B 455A.');
    }
    const dueDate = data.dueDate ? new Date(data.dueDate) : new Date(Date.now() + 7 * 24 * 3600 * 1000);
    if (Number.isNaN(dueDate.getTime())) {
      throw new Error('Invalid due date.');
    }

    const newAssignment: Assignment = {
      id: `assign-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      title: data.title.trim(),
      description: data.description?.trim(),
      classId: data.classId,
      className,
      problems,
      dueDate: dueDate.toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const assignments = [newAssignment, ...memoryStore.assignments];
    await this.saveBotConfig({ assignments });
    memoryStore.assignments = assignments;
    saveStore(memoryStore);

    const [withProgress] = serverStore.getAssignments().filter((a) => a.id === newAssignment.id);
    return withProgress || { ...newAssignment, studentProgress: [], completionRate: 0 };
  },

  async deleteAssignment(id: string): Promise<boolean> {
    await this.getBotConfig();
    if (!memoryStore.assignments) return false;
    const assignments = memoryStore.assignments.filter((a) => a.id !== id);
    if (assignments.length === memoryStore.assignments.length) return false;
    await this.saveBotConfig({ assignments });
    memoryStore.assignments = assignments;
    saveStore(memoryStore);
    return true;
  },

  async syncStudent(id: string): Promise<StudentData | null> {
    const handle = memoryStore.students.find((s) => s.id === id)?.codeforcesHandle;
    if (!handle) return null;

    const [u] = await fetchCF<any[]>('user.info', { handles: handle });
    if (!u) throw new Error(`Codeforces handle "${handle}" was not found.`);
    const subs = await fetchCF<any[]>('user.status', { handle, from: '1', count: '1000' });
    const ratingChanges = await fetchCF<any[]>('user.rating', { handle }).catch(() => null);

    // Look the student up again: a concurrent Supabase sync may have replaced the roster meanwhile
    const student = memoryStore.students.find((s) => s.id === id);
    if (!student) return null;

    const solvedProblems = new Set<string>();
    subs.forEach((sub: any) => {
      if (sub.verdict === 'OK' && sub.problem) {
        solvedProblems.add(`${sub.problem.contestId}-${sub.problem.index}`);
      }
    });

    student.stats = {
      id: student.stats?.id || `stats-${student.id}`,
      studentId: student.id,
      rating: u.rating || 0,
      rank: u.rank || 'unrated',
      maxRating: u.maxRating || 0,
      maxRank: u.maxRank || 'unrated',
      solvedCount: solvedProblems.size,
      contestCount: ratingChanges ? ratingChanges.length : student.stats?.contestCount || 0,
      avatar:
        u.titlePhoto || u.avatar || student.stats?.avatar || 'https://userpic.codeforces.org/no-avatar.jpg',
      lastOnlineTimeSeconds: u.lastOnlineTimeSeconds || 0,
      lastSyncedAt: new Date().toISOString(),
    };
    student.submissions = subs.slice(0, 50).map(mapSubmission);
    if (ratingChanges) {
      student.contestParticipations = ratingChanges.map((rc) => ({
        id: `cp-${rc.contestId}-${student.id}`,
        contestId: rc.contestId,
        contest: {
          id: rc.contestId,
          name: rc.contestName,
          startTime: new Date((rc.ratingUpdateTimeSeconds || 0) * 1000).toISOString(),
        },
        rank: rc.rank,
        oldRating: rc.oldRating,
        newRating: rc.newRating,
        ratingDelta: rc.newRating - rc.oldRating,
        ratingUpdateTime: new Date((rc.ratingUpdateTimeSeconds || 0) * 1000).toISOString(),
      }));
    }
    saveStore(memoryStore);

    const { error: syncErr } = await supabase
      .from('students')
      .update({
        stats: student.stats as any,
        submissions: student.submissions as any,
        contest_participations: student.contestParticipations as any,
        updated_at: new Date().toISOString(),
      })
      .eq('codeforces_handle', handle);
    if (syncErr) {
      console.warn('[Supabase syncStudent] Update error:', syncErr.message);
    }
    return student;
  },

  /** Refreshes the students checked longest ago. Returns how many worked. */
  async syncStalestStudents(count: number): Promise<number> {
    if (this.isDemoActive()) return 0;
    const lastSync = (s: StudentData) => Date.parse(s.stats?.lastSyncedAt || '') || 0;
    const stalest = this.getStudents().filter((s) => s.active).sort((a, b) => lastSync(a) - lastSync(b)).slice(0, count);
    let refreshed = 0;
    for (const { id, codeforcesHandle } of stalest) {
      try {
        if (await this.syncStudent(id)) refreshed++;
      } catch (err: any) {
        console.warn(`[Sync] ${codeforcesHandle}:`, err?.message || err);
      }
    }
    return refreshed;
  },

  async getTeacherDashboard(): Promise<any> {
    if (!supabaseHydrated) {
      memoryStore = loadStore();
    }
    // Auto-sync only students who have no cached submissions (first load)
    // Uses a 5s timeout per student to avoid Vercel serverless timeout
    const allStudents = this.getStudents();
    const unsyncedStudents = allStudents.filter(
      (s) => !s.submissions || s.submissions.length === 0
    );
    if (unsyncedStudents.length > 0) {
      const withTimeout = (promise: Promise<any>, ms: number) =>
        Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej('timeout'), ms))]);
      await Promise.all(
        unsyncedStudents.map((s) => withTimeout(this.syncStudent(s.id), 5000).catch(() => null))
      );
    }

    const settings = this.getSettings();
    const handle = settings.teacherHandle || 'AbubakrJ';
    const teacherName = settings.teacherName || 'Abubakr Juraev';
    let rating = 693;
    let rank = 'newbie';
    let maxRating = 693;
    let maxRank = 'newbie';
    let solvedCount = 58;
    let totalContests = 1;
    let avatar = 'https://userpic.codeforces.org/1970880/title/66afacde68a45195.jpg';
    let teacherSubmissions: any[] = [];

    try {
      const users = await fetchCF<any[]>('user.info', { handles: handle });
      if (users && users.length > 0) {
        const u = users[0];
        rating = u.rating || rating;
        rank = u.rank || rank;
        maxRating = u.maxRating || maxRating;
        maxRank = u.maxRank || maxRank;
        avatar = u.titlePhoto || u.avatar || avatar;
      }
      const subs = await fetchCF<any[]>('user.status', { handle, from: '1', count: '1000' });
      const solved = new Set<string>();
      subs.forEach((s: any) => {
        if (s.verdict === 'OK' && s.problem) {
          solved.add(`${s.problem.contestId}-${s.problem.index}`);
        }
      });
      solvedCount = solved.size;

      teacherSubmissions = (subs || []).slice(0, 40).map((s: any) => ({
        id: String(s.id),
        studentId: '46427f87-007e-4327-bca3-e9e9b3056a9c',
        studentHandle: handle,
        studentName: teacherName,
        cfSubmissionId: s.id,
        contestId: s.contestId || s.problem?.contestId || null,
        problemIndex: s.problem?.index || 'A',
        problemName: s.problem?.name || 'Problem',
        problemRating: s.problem?.rating || null,
        tags: s.problem?.tags || [],
        verdict: s.verdict || 'UNKNOWN',
        language: s.programmingLanguage || 'C++',
        submittedAt: s.creationTimeSeconds
          ? new Date(s.creationTimeSeconds * 1000).toISOString()
          : new Date().toISOString(),
      }));
    } catch {
      // Fallback to defaults
    }

    // Collect submissions from all students
    const allStudentSubs: any[] = [];
    for (const st of memoryStore.students) {
      if (Array.isArray(st.submissions)) {
        // Map to keep only the latest submission per problem for a cleaner activity feed
        const latestPerProblem = new Map<string, any>();
        for (const s of st.submissions) {
          const pKey = `${s.contestId}-${s.index || s.problemIndex || 'A'}`;
          let parsedTags = [];
          try {
            parsedTags = typeof s.tags === 'string' ? JSON.parse(s.tags) : (Array.isArray(s.tags) ? s.tags : []);
          } catch (e) { }

          const current = latestPerProblem.get(pKey);
          const submittedAt = s.submittedAt || new Date().toISOString();
          
          if (!current || new Date(current.submittedAt).getTime() < new Date(submittedAt).getTime()) {
            latestPerProblem.set(pKey, {
              id: String(s.id || s.cfSubmissionId),
              studentId: st.id,
              studentHandle: st.codeforcesHandle,
              studentName: st.name,
              cfSubmissionId: s.cfSubmissionId || s.id,
              contestId: s.contestId,
              problemIndex: s.index || s.problemIndex || 'A',
              problemName: s.problemName || 'Problem',
              problemRating: s.rating || s.problemRating || null,
              tags: parsedTags,
              verdict: s.verdict || 'UNKNOWN',
              language: s.language || 'C++',
              submittedAt: submittedAt,
            });
          }
        }
        allStudentSubs.push(...Array.from(latestPerProblem.values()));
      }
    }

    const recentActivity = [...allStudentSubs]
      .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())
      .slice(0, 50);

    const analytics = this.getAnalytics();
    const leaderboard = this.getLeaderboard();
    const upcomingContests = await this.getUpcomingContests();

    const now = Math.floor(Date.now() / 1000);
    const liveStudents = memoryStore.students
      .filter((s) => s.active && s.stats?.lastOnlineTimeSeconds)
      .map((s) => {
        const recentSub = recentActivity.find(sub => sub.studentId === s.id);
        return {
          studentId: s.id,
          name: s.name,
          handle: s.codeforcesHandle,
          avatar: s.stats?.avatar,
          lastOnlineTimeSeconds: s.stats?.lastOnlineTimeSeconds,
          currentProblem: recentSub ? `${recentSub.problemIndex}. ${recentSub.problemName}` : null,
          currentProblemUrl: recentSub?.contestId ? `https://codeforces.com/contest/${recentSub.contestId}/problem/${recentSub.problemIndex}` : null,
          isSolving: recentSub ? (recentSub.verdict !== 'OK') : false,
        };
      })
      .sort((a, b) => (b.lastOnlineTimeSeconds || 0) - (a.lastOnlineTimeSeconds || 0))
      .slice(0, 8);

    const classSummary = {
      ...analytics,
      recentActivity,
      liveStudents,
    };

    return {
      teacher: {
        name: teacherName,
        email: 'teacher@classroom.cf',
        handle,
        title: settings.teacherTitle || 'Lead Algorithms & CP Coach',
        rating,
        rank,
        maxRating,
        maxRank,
        totalSolved: solvedCount,
        totalContests,
        avatar,
        ratingHistory: [],
        recentSubmissions: teacherSubmissions,
        tagStats: {},
        acmp: {
          id: settings.acmpId || '515125',
          name: teacherName,
          rating: 984,
          rank: '25494 / 310311',
          solvedCount: 79,
          unsolvedCount: 5,
          url: `https://acmp.ru/index.asp?main=user&id=${settings.acmpId || '515125'}`,
          course: 'Язык программирования C++ (29%)',
        },
      },
      classroom: {
        id: 'class-algorithms-2026',
        name: 'Algorithms & Competitive Programming 2026',
        description: 'Official competitive programming and algorithms training batch led by Abubakr Juraev.',
        totalStudents: memoryStore.students.length,
        activeStudents: memoryStore.students.filter((s) => s.active).length,
      },
      classSummary,
      leaderboard,
      upcomingContests,
    };
  },

  getLeaderboard(classId?: string): LeaderboardEntry[] {
    const students = this.getStudents(classId).filter((s) => s.active);
    const sorted = [...students].sort(
      (a, b) => (b.stats?.rating || 0) - (a.stats?.rating || 0)
    );
    return sorted.map((s, idx) => {
      let recentDelta = 0;
      if (Array.isArray(s.contestParticipations) && s.contestParticipations.length > 0) {
        const lastCp = s.contestParticipations[s.contestParticipations.length - 1];
        if (lastCp && typeof lastCp.newRating === 'number' && typeof lastCp.oldRating === 'number') {
          recentDelta = lastCp.newRating - lastCp.oldRating;
        }
      }
      return {
        rank: idx + 1,
        studentId: s.id,
        name: s.name,
        handle: s.codeforcesHandle,
        className: s.className || '',
        avatar: s.stats?.avatar || 'https://userpic.codeforces.org/no-avatar.jpg',
        rating: s.stats?.rating || 0,
        maxRating: s.stats?.maxRating || 0,
        rankTitle: s.stats?.rank || 'unrated',
        solvedCount: s.stats?.solvedCount || 0,
        contestCount: s.stats?.contestCount || 0,
        active: s.active,
        recentRatingChange: recentDelta,
      };
    });
  },

  getAnalytics(classId?: string): any {
    const students = this.getStudents(classId);
    const active = students.filter((s) => s.active);
    const ratings = active.map((s) => s.stats?.rating || 0).filter((r) => r > 0);
    const totalSolved = active.reduce((acc, s) => acc + (s.stats?.solvedCount || 0), 0);

    const avgRating =
      ratings.length > 0 ? Math.round(ratings.reduce((a, b) => a + b, 0) / ratings.length) : 0;
    const sortedRatings = [...ratings].sort((a, b) => a - b);
    const medianRating =
      sortedRatings.length > 0
        ? Math.round(
            (sortedRatings[Math.floor((sortedRatings.length - 1) / 2)] +
              sortedRatings[Math.floor(sortedRatings.length / 2)]) /
              2
          )
        : 0;

    const ratingDistribution = [
      { range: 'Newbie (<1200)', count: ratings.filter((r) => r < 1200).length },
      { range: 'Pupil (1200-1399)', count: ratings.filter((r) => r >= 1200 && r < 1400).length },
      { range: 'Specialist (1400-1599)', count: ratings.filter((r) => r >= 1400 && r < 1600).length },
      { range: 'Expert (1600-1899)', count: ratings.filter((r) => r >= 1600 && r < 1900).length },
      { range: 'Cand. Master (1900-2099)', count: ratings.filter((r) => r >= 1900 && r < 2100).length },
      { range: 'Master+ (2100+)', count: ratings.filter((r) => r >= 2100).length },
    ];

    const tagStats: Record<string, { attempted: number; solved: number; failed: number }> = {};
    const problemStats: Record<
      string,
      { name: string; url: string; fails: number; solves: number; rating: number }
    > = {};

    const verdictCounts: Record<string, number> = {
      OK: 0,
      WRONG_ANSWER: 0,
      TIME_LIMIT_EXCEEDED: 0,
      MEMORY_LIMIT_EXCEEDED: 0,
      RUNTIME_ERROR: 0,
      COMPILATION_ERROR: 0,
      SKIPPED: 0,
      OTHER: 0,
    };

    const difficultyBuckets: Record<string, { count: number; solved: number; failed: number }> = {
      '< 1000': { count: 0, solved: 0, failed: 0 },
      '1000 - 1200': { count: 0, solved: 0, failed: 0 },
      '1200 - 1400': { count: 0, solved: 0, failed: 0 },
      '1400 - 1600': { count: 0, solved: 0, failed: 0 },
      '1600 - 1900': { count: 0, solved: 0, failed: 0 },
      '1900 - 2200': { count: 0, solved: 0, failed: 0 },
      '2200+': { count: 0, solved: 0, failed: 0 },
    };

    const hourlyCounts: Record<number, number> = {};
    for (let h = 0; h < 24; h++) hourlyCounts[h] = 0;

    const dailyCounts: Record<string, { count: number; solved: number; failed: number }> = {};
    const languageCounts: Record<string, number> = {};

    let hardestSolved: { name: string; rating: number; solvedBy: string; url: string } | null = null;
    let fastestSolveMs: number | null = null;

    const allStudentSubs: any[] = [];
    const studentStatsMap = new Map<
      string,
      {
        totalSubs: number;
        solvedSubs: number;
        tagCounts: Record<string, number>;
        latestSubDate: string | null;
      }
    >();

    for (const st of active) {
      studentStatsMap.set(st.id, {
        totalSubs: 0,
        solvedSubs: 0,
        tagCounts: {},
        latestSubDate: null,
      });

      if (Array.isArray(st.submissions)) {
        for (const s of st.submissions) {
          let tags: string[] = [];
          try {
            tags =
              typeof s.tags === 'string'
                ? JSON.parse(s.tags)
                : Array.isArray(s.tags)
                ? s.tags
                : [];
          } catch (e) {}

          const verdict = s.verdict || 'UNKNOWN';
          const pKey = `${s.contestId}-${s.index || s.problemIndex || 'A'}`;
          const pRating = s.rating || s.problemRating || null;
          const probUrl = s.contestId
            ? `https://codeforces.com/contest/${s.contestId}/problem/${s.index || s.problemIndex || 'A'}`
            : '#';

          // Verdict aggregation
          if (verdict in verdictCounts) {
            verdictCounts[verdict]++;
          } else {
            verdictCounts.OTHER++;
          }

          // Difficulty aggregation
          if (pRating) {
            let bKey = '< 1000';
            if (pRating >= 2200) bKey = '2200+';
            else if (pRating >= 1900) bKey = '1900 - 2200';
            else if (pRating >= 1600) bKey = '1600 - 1900';
            else if (pRating >= 1400) bKey = '1400 - 1600';
            else if (pRating >= 1200) bKey = '1200 - 1400';
            else if (pRating >= 1000) bKey = '1000 - 1200';

            difficultyBuckets[bKey].count++;
            if (verdict === 'OK') {
              difficultyBuckets[bKey].solved++;
            } else {
              difficultyBuckets[bKey].failed++;
            }
          }

          // Problem stats
          if (!problemStats[pKey]) {
            problemStats[pKey] = {
              name: s.problemName || 'Problem',
              url: probUrl,
              fails: 0,
              solves: 0,
              rating: pRating || 0,
            };
          }

          if (verdict === 'OK') {
            problemStats[pKey].solves += 1;
            if (pRating && (!hardestSolved || pRating > hardestSolved.rating)) {
              hardestSolved = {
                name: `${s.index || s.problemIndex || 'A'}. ${s.problemName || 'Problem'}`,
                rating: pRating,
                solvedBy: st.name || st.codeforcesHandle,
                url: probUrl,
              };
            }
            if (
              s.timeConsumedMillis &&
              s.timeConsumedMillis > 0 &&
              (!fastestSolveMs || s.timeConsumedMillis < fastestSolveMs)
            ) {
              fastestSolveMs = s.timeConsumedMillis;
            }
            tags.forEach((tag: string) => {
              if (!tagStats[tag]) tagStats[tag] = { attempted: 0, solved: 0, failed: 0 };
              tagStats[tag].solved += 1;
              tagStats[tag].attempted += 1;
            });
          } else {
            problemStats[pKey].fails += 1;
            tags.forEach((tag: string) => {
              if (!tagStats[tag]) tagStats[tag] = { attempted: 0, solved: 0, failed: 0 };
              tagStats[tag].failed += 1;
              tagStats[tag].attempted += 1;
            });
          }

          // Hourly & Daily Activity
          const subDateStr = s.submittedAt || new Date().toISOString();
          try {
            const dateObj = new Date(subDateStr);
            const hour = dateObj.getUTCHours();
            hourlyCounts[hour] = (hourlyCounts[hour] || 0) + 1;

            const dayKey = dateObj.toISOString().split('T')[0];
            if (!dailyCounts[dayKey]) {
              dailyCounts[dayKey] = { count: 0, solved: 0, failed: 0 };
            }
            dailyCounts[dayKey].count++;
            if (verdict === 'OK') dailyCounts[dayKey].solved++;
            else dailyCounts[dayKey].failed++;
          } catch (e) {}

          // Language counts
          const lang = s.language || 'C++';
          languageCounts[lang] = (languageCounts[lang] || 0) + 1;

          // Student stats mapping
          const stStat = studentStatsMap.get(st.id);
          if (stStat) {
            stStat.totalSubs++;
            if (verdict === 'OK') stStat.solvedSubs++;
            tags.forEach((t) => {
              stStat.tagCounts[t] = (stStat.tagCounts[t] || 0) + 1;
            });
            if (
              !stStat.latestSubDate ||
              new Date(subDateStr).getTime() > new Date(stStat.latestSubDate).getTime()
            ) {
              stStat.latestSubDate = subDateStr;
            }
          }

          allStudentSubs.push({
            id: String(s.id || s.cfSubmissionId),
            studentId: st.id,
            studentHandle: st.codeforcesHandle,
            studentName: st.name,
            studentAvatar: st.stats?.avatar || 'https://userpic.codeforces.org/no-avatar.jpg',
            cfSubmissionId: Number(s.cfSubmissionId || s.id),
            contestId: s.contestId,
            problemIndex: s.index || s.problemIndex || 'A',
            problemName: s.problemName || 'Problem',
            problemRating: pRating,
            tags: tags,
            verdict: verdict,
            language: lang,
            submittedAt: subDateStr,
            timeConsumedMillis: s.timeConsumedMillis,
            memoryConsumedBytes: s.memoryConsumedBytes,
            passedTestCount: s.passedTestCount ?? s.passededTestCount,
          });
        }
      }
    }

    // Comprehensive Topic Strengths
    const topicStrengths = Object.entries(tagStats)
      .map(([tag, stats]) => {
        const rate =
          stats.attempted > 0 ? Math.round((stats.solved / stats.attempted) * 100) : 0;
        let status: 'mastered' | 'practicing' | 'needs_attention' = 'practicing';
        if (rate >= 70 && stats.solved >= 2) status = 'mastered';
        else if (rate < 45) status = 'needs_attention';

        return {
          topic: tag,
          successRate: rate,
          totalAttempts: stats.attempted,
          solved: stats.solved,
          failed: stats.failed,
          status,
        };
      })
      .sort((a, b) => b.totalAttempts - a.totalAttempts);

    const weakTopics = topicStrengths
      .filter((t) => t.totalAttempts >= 2 && t.successRate < 50)
      .sort((a, b) => a.successRate - b.successRate)
      .slice(0, 6)
      .map((t) => ({
        topic: t.topic,
        successRate: t.successRate,
        totalAttempts: t.totalAttempts,
      }));

    const recommendedProblems = Object.values(problemStats)
      .filter((p) => p.fails > 0 && p.solves < p.fails)
      .sort((a, b) => b.fails - b.solves - (a.fails - a.solves))
      .slice(0, 6);

    const recentActivity = allStudentSubs
      .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())
      .slice(0, 250);

    // Compute Rating delta and climber rankings using contest participations
    const climberList = active.map((s) => {
      let ratingDelta = 0;
      if (Array.isArray(s.contestParticipations) && s.contestParticipations.length > 0) {
        const latestCp = s.contestParticipations[s.contestParticipations.length - 1];
        if (latestCp && typeof latestCp.newRating === 'number' && typeof latestCp.oldRating === 'number') {
          ratingDelta = latestCp.newRating - latestCp.oldRating;
        }
      }
      return {
        studentId: s.id,
        name: s.name,
        handle: s.codeforcesHandle,
        ratingChange: ratingDelta,
        currentRating: s.stats?.rating || 0,
        avatar: s.stats?.avatar,
      };
    });

    const mostImprovedStudents = [...climberList]
      .sort((a, b) => b.ratingChange - a.ratingChange)
      .slice(0, 6);

    // Build verdict distribution
    const totalSubsLogged = allStudentSubs.length;
    const verdictColorMap: Record<string, { label: string; color: string }> = {
      OK: { label: 'Accepted', color: '#10b981' },
      WRONG_ANSWER: { label: 'Wrong Answer', color: '#f43f5e' },
      TIME_LIMIT_EXCEEDED: { label: 'Time Limit', color: '#f59e0b' },
      MEMORY_LIMIT_EXCEEDED: { label: 'Memory Limit', color: '#ec4899' },
      RUNTIME_ERROR: { label: 'Runtime Error', color: '#a855f7' },
      COMPILATION_ERROR: { label: 'Compile Error', color: '#ea580c' },
      SKIPPED: { label: 'Skipped', color: '#64748b' },
      OTHER: { label: 'Other', color: '#71717a' },
    };

    const verdictDistribution = Object.entries(verdictCounts)
      .filter(([_, count]) => count > 0)
      .map(([v, count]) => {
        const meta = verdictColorMap[v] || { label: v, color: '#71717a' };
        return {
          verdict: v,
          label: meta.label,
          count,
          percentage: totalSubsLogged > 0 ? Math.round((count / totalSubsLogged) * 100) : 0,
          color: meta.color,
        };
      })
      .sort((a, b) => b.count - a.count);

    // Build Difficulty distribution array
    const difficultyDistribution = Object.entries(difficultyBuckets).map(([range, val]) => ({
      range,
      count: val.count,
      solved: val.solved,
      failed: val.failed,
    }));

    // Build 90-day daily activity array (ensuring contiguous dates for heatmap)
    const dailyActivity: Array<{ date: string; count: number; solved: number; failed: number }> = [];
    const today = new Date();
    for (let i = 83; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const dateKey = d.toISOString().split('T')[0];
      const entry = dailyCounts[dateKey] || { count: 0, solved: 0, failed: 0 };
      dailyActivity.push({
        date: dateKey,
        count: entry.count,
        solved: entry.solved,
        failed: entry.failed,
      });
    }

    // Build Hourly activity
    const hourlyActivity = Array.from({ length: 24 }, (_, h) => ({
      hour: h,
      label: `${h.toString().padStart(2, '0')}:00`,
      count: hourlyCounts[h] || 0,
    }));

    // Find peak hour
    let peakHour = 0;
    let peakVal = 0;
    hourlyActivity.forEach((ha) => {
      if (ha.count > peakVal) {
        peakVal = ha.count;
        peakHour = ha.hour;
      }
    });
    const peakHourLabel = `${peakHour.toString().padStart(2, '0')}:00 - ${(peakHour + 1)
      .toString()
      .padStart(2, '0')}:00 UTC`;

    // Language distribution
    const languageDistribution = Object.entries(languageCounts)
      .map(([lang, count]) => ({
        language: lang,
        count,
        percentage: totalSubsLogged > 0 ? Math.round((count / totalSubsLogged) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    // Student comparison
    const studentComparison = active.map((s) => {
      const stData = studentStatsMap.get(s.id);
      const totalS = stData?.totalSubs || 0;
      const solvedS = stData?.solvedSubs || 0;
      const acc = totalS > 0 ? Math.round((solvedS / totalS) * 100) : 0;

      let topTag = 'General';
      if (stData && Object.keys(stData.tagCounts).length > 0) {
        const sortedTags = Object.entries(stData.tagCounts).sort((a, b) => b[1] - a[1]);
        topTag = sortedTags[0][0];
      }

      let ratingDelta = 0;
      if (Array.isArray(s.contestParticipations) && s.contestParticipations.length > 0) {
        const latestCp = s.contestParticipations[s.contestParticipations.length - 1];
        if (latestCp && typeof latestCp.newRating === 'number' && typeof latestCp.oldRating === 'number') {
          ratingDelta = latestCp.newRating - latestCp.oldRating;
        }
      }

      return {
        studentId: s.id,
        name: s.name,
        handle: s.codeforcesHandle,
        avatar: s.stats?.avatar || 'https://userpic.codeforces.org/no-avatar.jpg',
        rating: s.stats?.rating || 0,
        maxRating: s.stats?.maxRating || s.stats?.rating || 0,
        rank: s.stats?.rank || 'unrated',
        solvedCount: s.stats?.solvedCount || solvedS,
        totalSubmissions: totalS,
        accuracyRate: acc,
        recentRatingChange: ratingDelta,
        lastActive: stData?.latestSubDate || null,
        topTag,
      };
    });

    // Multi-student Historical Rating Evolution Trajectory
    const timelineMap = new Map<string, { date: string; timestamp: number; contestName: string; ratings: Record<string, number> }>();
    for (const s of active) {
      if (Array.isArray(s.contestParticipations) && s.contestParticipations.length > 0) {
        for (const cp of s.contestParticipations) {
          const dateStr = cp.contest?.startTime || cp.ratingUpdateTime || new Date().toISOString();
          const timestamp = new Date(dateStr).getTime();
          const shortDate = new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
          const contestKey = `${cp.contestId || cp.id}-${shortDate}`;

          if (!timelineMap.has(contestKey)) {
            timelineMap.set(contestKey, {
              date: shortDate,
              timestamp,
              contestName: cp.contest?.name || cp.contestName || `Contest #${cp.contestId}`,
              ratings: {},
            });
          }
          timelineMap.get(contestKey)!.ratings[s.codeforcesHandle] = cp.newRating;
        }
      } else if (s.stats?.rating) {
        const shortDate = 'Current';
        const contestKey = `current-${s.id}`;
        if (!timelineMap.has(contestKey)) {
          timelineMap.set(contestKey, {
            date: shortDate,
            timestamp: Date.now(),
            contestName: 'Current Rating',
            ratings: {},
          });
        }
        timelineMap.get(contestKey)!.ratings[s.codeforcesHandle] = s.stats.rating;
      }
    }

    const sortedTimeline = Array.from(timelineMap.values()).sort((a, b) => a.timestamp - b.timestamp);
    const lastRating: Record<string, number> = {};
    const ratingEvolution = sortedTimeline.map((item) => {
      const point: Record<string, any> = {
        date: item.date,
        contestName: item.contestName,
      };
      for (const s of active) {
        if (item.ratings[s.codeforcesHandle] !== undefined) {
          lastRating[s.codeforcesHandle] = item.ratings[s.codeforcesHandle];
        }
        if (lastRating[s.codeforcesHandle] !== undefined) {
          point[s.codeforcesHandle] = lastRating[s.codeforcesHandle];
        }
      }
      return point;
    });

    const COLOR_PALETTE = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#f97316'];
    const studentCurves = active.map((s, idx) => ({
      handle: s.codeforcesHandle,
      name: s.name,
      rating: s.stats?.rating || 0,
      color: COLOR_PALETTE[idx % COLOR_PALETTE.length],
    }));

    const overallAccuracy =
      totalSubsLogged > 0
        ? Math.round(((verdictCounts.OK || 0) / totalSubsLogged) * 100)
        : 0;

    return {
      totalStudents: students.length,
      activeStudents: active.length,
      averageRating: avgRating,
      medianRating,
      highestRating: ratings.length > 0 ? Math.max(...ratings) : 0,
      lowestRating: ratings.length > 0 ? Math.min(...ratings) : 0,
      totalSolvedProblems: totalSolved,
      averageSolvedProblems: active.length > 0 ? Math.round(totalSolved / active.length) : 0,
      totalContestsParticipated: active.reduce((acc, s) => acc + (s.stats?.contestCount || 0), 0),
      ratingDistribution,
      verdictDistribution,
      difficultyDistribution,
      dailyActivity,
      hourlyActivity,
      languageDistribution,
      topicStrengths,
      weakTopics,
      recommendedProblems,
      recentActivity,
      mostImprovedStudents,
      studentComparison,
      ratingEvolution,
      studentCurves,
      statsSummary: {
        accuracyRate: overallAccuracy,
        totalSubmissions: totalSubsLogged,
        activeCodersStreak: dailyActivity.filter((d) => d.count > 0).length,
        hardestProblemSolved: hardestSolved,
        fastestSolveTimeMs: fastestSolveMs,
        peakHourLabel,
      },
    };
  },

  async getUpcomingContests(): Promise<any[]> {
    try {
      const all = await fetchCF<any[]>('contest.list', { gym: 'false' });
      return (all || [])
        .filter((c: any) => c.phase === 'BEFORE' || c.phase === 'CODING')
        .sort((a: any, b: any) => a.startTimeSeconds - b.startTimeSeconds)
        .slice(0, 10)
        .map((c: any) => ({
          id: String(c.id),
          codeforcesContestId: c.id,
          name: c.name,
          type: c.type,
          phase: c.phase,
          durationSeconds: c.durationSeconds,
          startTime: new Date(c.startTimeSeconds * 1000).toISOString(),
          relativeTimeSeconds: c.relativeTimeSeconds,
        }));
    } catch {
      return [];
    }
  },

  async getPastContests(limit: number = 40): Promise<any[]> {
    try {
      const all = await fetchCF<any[]>('contest.list', { gym: 'false' });
      return (all || [])
        .filter((c: any) => c.phase === 'FINISHED')
        .sort((a: any, b: any) => b.startTimeSeconds - a.startTimeSeconds)
        .slice(0, limit)
        .map((c: any) => ({
          id: String(c.id),
          codeforcesContestId: c.id,
          name: c.name,
          type: c.type,
          phase: c.phase,
          durationSeconds: c.durationSeconds,
          startTime: new Date(c.startTimeSeconds * 1000).toISOString(),
          relativeTimeSeconds: c.relativeTimeSeconds,
        }));
    } catch {
      return [];
    }
  },

  getSettings(): AppSettings {
    if (!memoryStore.settings) {
      memoryStore.settings = { ...DEFAULT_SETTINGS };
    }
    return { ...DEFAULT_SETTINGS, ...memoryStore.settings };
  },

  updateSettings(partial: Partial<AppSettings>): AppSettings {
    const current = this.getSettings();
    const updated: AppSettings = { ...current, ...partial };
    memoryStore.settings = updated;
    saveStore(memoryStore);
    return updated;
  },

  isDemoActive(): boolean {
    return memoryStore.students.some((s) => s.id.startsWith('demo-student-'));
  },

  loadDemoRoster(): { success: boolean; studentCount: number; message: string } {
    const backupFile = STORAGE_FILE.replace('.json', '.real_backup.json');
    // Always refresh the snapshot, or restoring would bring back an old roster. If it can't be
    // written, let it throw: demo mode must not start without a backup.
    if (!this.isDemoActive()) {
      fs.writeFileSync(backupFile, JSON.stringify(memoryStore, null, 2), 'utf-8');
    }

    const DEMO_CLASSES: ClassroomData[] = [
      {
        id: 'class-demo-olympiad-2026',
        name: 'Olympiad Informatics Elite 2026',
        description: 'Elite competitive programming & algorithmic batch preparing for IOI, ICPC, and National Olympiads.',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        studentCount: 6,
      },
    ];

    const DEMO_STUDENTS: StudentData[] = [
      {
        id: 'demo-student-1',
        name: 'Kamronbek Shavkatov',
        codeforcesHandle: 'kamron_cp',
        classId: 'class-demo-olympiad-2026',
        className: 'Olympiad Informatics Elite 2026',
        group: 'Senior IOI Squad',
        age: 18,
        active: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        stats: {
          id: 'stats-demo-1',
          studentId: 'demo-student-1',
          rating: 1942,
          rank: 'candidate master',
          maxRating: 1978,
          maxRank: 'candidate master',
          solvedCount: 782,
          contestCount: 28,
          avatar: 'https://userpic.codeforces.org/no-avatar.jpg',
          lastSyncedAt: new Date().toISOString(),
        },
        submissions: [
          { id: 'sub-d1', problemId: '1941E', problemName: 'Rudolf and k Bridges', verdict: 'OK', problemRating: 1700, submittedAt: new Date(Date.now() - 3600000).toISOString() },
          { id: 'sub-d2', problemId: '1873G', problemName: 'ABBC or BACB', verdict: 'OK', problemRating: 1500, submittedAt: new Date(Date.now() - 86400000).toISOString() },
        ],
        contestParticipations: [],
      },
      {
        id: 'demo-student-2',
        name: 'Diyorbek Rustamov',
        codeforcesHandle: 'diyor_algo',
        classId: 'class-demo-olympiad-2026',
        className: 'Olympiad Informatics Elite 2026',
        group: 'Algorithms Div. 1/2',
        age: 17,
        active: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        stats: {
          id: 'stats-demo-2',
          studentId: 'demo-student-2',
          rating: 1685,
          rank: 'expert',
          maxRating: 1720,
          maxRank: 'expert',
          solvedCount: 512,
          contestCount: 19,
          avatar: 'https://userpic.codeforces.org/no-avatar.jpg',
          lastSyncedAt: new Date().toISOString(),
        },
        submissions: [
          { id: 'sub-d3', problemId: '1850F', problemName: 'We Were Both Children', verdict: 'OK', problemRating: 1300, submittedAt: new Date(Date.now() - 7200000).toISOString() },
        ],
        contestParticipations: [],
      },
      {
        id: 'demo-student-3',
        name: 'Malika Zokirova',
        codeforcesHandle: 'malika_coder',
        classId: 'class-demo-olympiad-2026',
        className: 'Olympiad Informatics Elite 2026',
        group: 'Specialist Cohort',
        age: 16,
        active: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        stats: {
          id: 'stats-demo-3',
          studentId: 'demo-student-3',
          rating: 1430,
          rank: 'specialist',
          maxRating: 1455,
          maxRank: 'specialist',
          solvedCount: 345,
          contestCount: 14,
          avatar: 'https://userpic.codeforces.org/no-avatar.jpg',
          lastSyncedAt: new Date().toISOString(),
        },
        submissions: [
          { id: 'sub-d4', problemId: '1846C', problemName: 'Rudolf and the Another Competition', verdict: 'OK', problemRating: 1200, submittedAt: new Date(Date.now() - 14400000).toISOString() },
        ],
        contestParticipations: [],
      },
      {
        id: 'demo-student-4',
        name: 'Javohir Aliev',
        codeforcesHandle: 'javohir_dev',
        classId: 'class-demo-olympiad-2026',
        className: 'Olympiad Informatics Elite 2026',
        group: 'Pupil Foundations',
        age: 15,
        active: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        stats: {
          id: 'stats-demo-4',
          studentId: 'demo-student-4',
          rating: 1240,
          rank: 'pupil',
          maxRating: 1290,
          maxRank: 'pupil',
          solvedCount: 215,
          contestCount: 8,
          avatar: 'https://userpic.codeforces.org/no-avatar.jpg',
          lastSyncedAt: new Date().toISOString(),
        },
        submissions: [],
        contestParticipations: [],
      },
      {
        id: 'demo-student-5',
        name: 'Saloh Kadirov',
        codeforcesHandle: '__SALAH__',
        classId: 'class-demo-olympiad-2026',
        className: 'Olympiad Informatics Elite 2026',
        group: 'Junior Cadets',
        age: 16,
        active: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        stats: {
          id: 'stats-demo-5',
          studentId: 'demo-student-5',
          rating: 988,
          rank: 'newbie',
          maxRating: 988,
          maxRank: 'newbie',
          solvedCount: 418,
          contestCount: 20,
          avatar: 'https://userpic.codeforces.org/5373147/title/7d3aa572cf98e2c3.jpg',
          lastSyncedAt: new Date().toISOString(),
        },
        submissions: [],
        contestParticipations: [],
      },
      {
        id: 'demo-student-6',
        name: 'Azizbek Karimov',
        codeforcesHandle: 'azizbek_k',
        classId: 'class-demo-olympiad-2026',
        className: 'Olympiad Informatics Elite 2026',
        group: 'Rookies',
        age: 14,
        active: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        stats: {
          id: 'stats-demo-6',
          studentId: 'demo-student-6',
          rating: 0,
          rank: 'unrated',
          maxRating: 0,
          maxRank: 'unrated',
          solvedCount: 42,
          contestCount: 0,
          avatar: 'https://userpic.codeforces.org/no-avatar.jpg',
          lastSyncedAt: new Date().toISOString(),
        },
        submissions: [],
        contestParticipations: [],
      },
    ];

    memoryStore.classes = DEMO_CLASSES;
    memoryStore.students = DEMO_STUDENTS;
    saveStore(memoryStore);
    return { success: true, studentCount: DEMO_STUDENTS.length, message: 'Sample Olympiad demo cohort loaded successfully.' };
  },

  restoreRealRoster(): { success: boolean; studentCount: number; message: string } {
    const backupFile = STORAGE_FILE.replace('.json', '.real_backup.json');
    if (fs.existsSync(backupFile)) {
      try {
        const raw = fs.readFileSync(backupFile, 'utf-8');
        const restored = JSON.parse(raw);
        if (restored && Array.isArray(restored.students)) {
          memoryStore.classes = restored.classes || INITIAL_CLASSES;
          memoryStore.students = restored.students;
          if (restored.assignments) memoryStore.assignments = restored.assignments;
          saveStore(memoryStore);
          return { success: true, studentCount: memoryStore.students.length, message: 'Authentic classroom roster restored successfully.' };
        }
      } catch (e) {
        console.warn('Failed to restore real roster from backup:', e);
      }
    }

    memoryStore.students = memoryStore.students.filter((s) => !s.id.startsWith('demo-student-'));
    if (memoryStore.students.length === 0) {
      memoryStore.students = INITIAL_STUDENTS;
    }
    saveStore(memoryStore);
    return { success: true, studentCount: memoryStore.students.length, message: 'Restored real students.' };
  },

  getStorageHealth() {
    let fileSize = 0;
    try {
      if (fs.existsSync(STORAGE_FILE)) {
        fileSize = fs.statSync(STORAGE_FILE).size;
      }
    } catch {}

    const totalStudents = memoryStore.students.length;
    const totalClasses = memoryStore.classes.length;
    const totalSubmissions = memoryStore.students.reduce(
      (acc, s) => acc + (s.submissions?.length || 0),
      0
    );

    return {
      storageFile: path.basename(STORAGE_FILE),
      storagePath: STORAGE_FILE,
      fileSizeBytes: fileSize,
      fileSizeFormatted: `${(fileSize / 1024).toFixed(1)} KB`,
      totalStudents,
      totalClasses,
      totalSubmissions,
      supabaseConfigured: supabaseReady,
    };
  },

  async clearCache(): Promise<void> {
    for (const student of memoryStore.students) {
      student.submissions = [];
      student.contestParticipations = [];
    }
    saveStore(memoryStore);
  },

  async checkContestAlerts(): Promise<{ alerted: any[]; skipped: any[] }> {
    const settings = this.getSettings();
    if (!settings.contestAlertEnabled) {
      return { alerted: [], skipped: [] };
    }

    const upcoming = await this.getUpcomingContests();
    const sentAlerts = await this.getSentAlerts();
    const botConfig = await this.getBotConfig();
    const adminSet = new Set<string>([
      ...parseIdList(process.env.TELEGRAM_ADMIN_IDS),
      ...parseIdList(settings.telegramAdminIds),
      ...(botConfig.adminIds || []),
      ...(botConfig.groupIds || []),
    ]);
    const minutesThreshold = settings.contestAlertMinutesBefore || 30;

    const alerted: any[] = [];
    const skipped: any[] = [];
    const newlySent: string[] = [];
    const now = Math.floor(Date.now() / 1000);

    for (const contest of upcoming) {
      const contestId = String(contest.codeforcesContestId || contest.id);
      const startTime = Math.floor(new Date(contest.startTime).getTime() / 1000);
      const minutesRemaining = Math.floor((startTime - now) / 60);

      const durationHours = Math.floor(contest.durationSeconds / 3600);
      const durationMinutes = Math.floor((contest.durationSeconds % 3600) / 60);
      const durationStr = `${durationHours}h ${durationMinutes > 0 ? `${durationMinutes}m` : ''}`.trim();

      const key2h = `alert:${contestId}:2h`;
      const legacy2h = `${contestId}:2h`;
      const keyUrgent = `alert:${contestId}:urgent`;
      const legacyUrgent = `${contestId}:urgent`;

      const dispatchToAll = async (html: string): Promise<boolean> => {
        let delivered = false;
        const adminRes = await sendTelegramNotification(html, undefined, { includeGroups: true });
        if (adminRes.success) delivered = true;
        for (const st of this.getStudents()) {
          const cid = st.telegramChatId ? String(st.telegramChatId).trim() : '';
          if (cid && st.active && st.notifyEnabled !== false && !adminSet.has(cid)) {
            const res = await sendHtmlMessage(cid, html, {}, settings.telegramBotToken);
            if (res.ok) delivered = true;
          }
        }
        return delivered;
      };

      // Tier 1: 2-hour advance reminder (90m - 135m before start)
      if (minutesRemaining >= 90 && minutesRemaining <= 135) {
        if (!sentAlerts.has(key2h) && !sentAlerts.has(legacy2h)) {
          const message =
            `🏆 <b>CODEFORCES ADVANCE CONTEST NOTICE</b> (2h Reminder)\n\n` +
            `<b>${escapeHtml(contest.name)}</b>\n\n` +
            `⏰ Starts in: ~${minutesRemaining} minutes (~2 hours)\n` +
            `⏱ Duration: ${escapeHtml(durationStr)}\n` +
            `🔗 <a href="https://codeforces.com/contestRegistration/${escapeHtml(contestId)}">Contest Registration</a>\n\n` +
            `Registration is open! Secure your spot now. 🚀`;

          if (await dispatchToAll(message)) {
            newlySent.push(key2h);
            sentAlerts.add(key2h);
            alerted.push({ contestId, tier: '2h', name: contest.name, minutesRemaining });
          } else {
            skipped.push({ contestId, name: contest.name, reason: 'No Telegram recipients delivered' });
          }
        } else {
          skipped.push({ contestId, name: contest.name, reason: 'Already notified for 2h window' });
        }
      }
      // Tier 2: Urgent final reminder (~30m before start)
      else if (minutesRemaining > 0 && minutesRemaining <= minutesThreshold + 5) {
        if (
          !sentAlerts.has(keyUrgent) &&
          !sentAlerts.has(legacyUrgent) &&
          !sentAlerts.has(contestId)
        ) {
          const message =
            `🚨 <b>CODEFORCES ROUND STARTING SOON</b> (Urgent Reminder)\n\n` +
            `<b>${escapeHtml(contest.name)}</b>\n\n` +
            `⏰ Starts in: ~${minutesRemaining} minutes\n` +
            `⏱ Duration: ${escapeHtml(durationStr)}\n` +
            `🔗 <a href="https://codeforces.com/contestRegistration/${escapeHtml(contestId)}">Direct Contest Link</a>\n\n` +
            `Warm up your IDE and test environment! Good luck to all students! ⚡`;

          if (await dispatchToAll(message)) {
            newlySent.push(keyUrgent);
            sentAlerts.add(keyUrgent);
            alerted.push({ contestId, tier: 'urgent', name: contest.name, minutesRemaining });
          } else {
            skipped.push({ contestId, name: contest.name, reason: 'No Telegram recipients delivered' });
          }
        } else {
          skipped.push({ contestId, name: contest.name, reason: 'Already notified for urgent window' });
        }
      } else {
        skipped.push({
          contestId,
          name: contest.name,
          reason: `${minutesRemaining}m remaining (outside alert windows)`,
        });
      }
    }

    if (newlySent.length > 0) {
      await this.markAlertsSent(newlySent);
      this.updateSettings({ lastNotifiedContestIds: Array.from(sentAlerts).slice(-100) });
    }
    return { alerted, skipped };
  },

  async checkPostContestDigests(): Promise<{ sent: any[]; checked: number }> {
    const settings = this.getSettings();
    if (!settings.ratingDigestEnabled) {
      return { sent: [], checked: 0 };
    }

    const past = await this.getPastContests(5);
    if (!past || past.length === 0) return { sent: [], checked: 0 };

    const sentAlerts = await this.getSentAlerts();
    const now = Date.now();
    const eligible = past.filter((c) => {
      const cid = String(c.codeforcesContestId || c.id);
      if (sentAlerts.has(`digest:${cid}`)) return false;
      const endMs = new Date(c.startTime).getTime() + (c.durationSeconds || 0) * 1000;
      const endedAgoHours = (now - endMs) / 3600000;
      return endedAgoHours >= 0 && endedAgoHours <= 72;
    });

    if (eligible.length === 0) {
      return { sent: [], checked: past.length };
    }

    // Sync active students in batches of 2 (bounded timeout) so recent rating changes are fresh
    const active = this.getStudents().filter((s) => s.active);
    const withTimeout = (p: Promise<any>, ms: number) =>
      Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

    for (let i = 0; i < active.length; i += 2) {
      const batch = active.slice(i, i + 2);
      await Promise.all(
        batch.map((s) => withTimeout(this.syncStudent(s.id), 4000).catch(() => null))
      );
    }

    const botConfig = await this.getBotConfig();
    const adminSet = new Set<string>([
      ...parseIdList(process.env.TELEGRAM_ADMIN_IDS),
      ...parseIdList(settings.telegramAdminIds),
      ...(botConfig.adminIds || []),
      ...(botConfig.groupIds || []),
    ]);

    const sent: any[] = [];
    const newlySent: string[] = [];

    for (const contest of eligible) {
      const cidNum = Number(contest.codeforcesContestId || contest.id);
      const cidStr = String(cidNum);
      const participants: Array<{
        student: StudentData;
        rank: number;
        oldRating: number;
        newRating: number;
        delta: number;
      }> = [];

      for (const st of this.getStudents().filter((s) => s.active)) {
        const cp = (st.contestParticipations || []).find(
          (p: any) => Number(p.contestId) === cidNum
        );
        if (cp) {
          const oldR = Number(cp.oldRating || 0);
          const newR = Number(cp.newRating || 0);
          participants.push({
            student: st,
            rank: Number(cp.rank || 0),
            oldRating: oldR,
            newRating: newR,
            delta: newR - oldR,
          });
        }
      }

      if (participants.length === 0) {
        // Codeforces may not have published rating changes yet; retry on next cron run
        continue;
      }

      participants.sort((a, b) => a.rank - b.rank);
      const mvp = [...participants].sort((a, b) => b.delta - a.delta)[0];

      let msg =
        `📊 <b>Post-Contest Rating Digest</b>\n` +
        `🏆 <b>${escapeHtml(contest.name)}</b>\n\n`;

      participants.slice(0, 15).forEach((p, idx) => {
        const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
        const deltaStr = p.delta >= 0 ? `+${p.delta}` : `${p.delta}`;
        const arrow = p.delta > 0 ? '📈' : p.delta < 0 ? '📉' : '➖';
        msg +=
          `${medal} <b>${escapeHtml(p.student.name)}</b> (<code>@${escapeHtml(p.student.codeforcesHandle)}</code>)\n` +
          `   Rank #${p.rank} | ${p.oldRating} → <b>${p.newRating}</b> (${arrow} <b>${deltaStr}</b>)\n`;
      });

      if (mvp) {
        const mvpDelta = mvp.delta >= 0 ? `+${mvp.delta}` : `${mvp.delta}`;
        msg += `\n⭐ <b>Round MVP:</b> ${escapeHtml(mvp.student.name)} (${mvpDelta} rating)`;
      }
      msg += `\n\n🌐 <a href="${escapeHtml(getWebUrl())}/leaderboard">Open Live Leaderboard</a>`;

      await sendTelegramNotification(msg, undefined, { includeGroups: true });
      for (const p of participants) {
        const cid = p.student.telegramChatId ? String(p.student.telegramChatId).trim() : '';
        if (cid && p.student.notifyEnabled !== false && !adminSet.has(cid)) {
          await sendHtmlMessage(cid, msg, {}, settings.telegramBotToken);
        }
      }

      newlySent.push(`digest:${cidStr}`);
      sent.push({ contestId: cidStr, name: contest.name, participantCount: participants.length });
    }

    if (newlySent.length > 0) {
      await this.markAlertsSent(newlySent);
    }

    return { sent, checked: past.length };
  },

  async checkDailyPotdPush(): Promise<{ sent: boolean; problemKey?: string; reason?: string }> {
    const settings = this.getSettings();
    const { dateStr, hour } = getTashkentDateParts();
    if (hour < 9) {
      return { sent: false, reason: 'Before 09:00 Tashkent time' };
    }

    const dedupKey = `potd:${dateStr}`;
    const sentAlerts = await this.getSentAlerts();
    if (sentAlerts.has(dedupKey)) {
      return { sent: false, reason: 'Already pushed today' };
    }

    const botConfig = await this.getBotConfig();
    const studentsWithChat = this.getStudents().filter(
      (s) => s.active && s.notifyEnabled !== false && s.telegramChatId
    );
    const adminIds = [
      ...parseIdList(process.env.TELEGRAM_ADMIN_IDS),
      ...parseIdList(settings.telegramAdminIds),
      ...(botConfig.adminIds || []),
    ];

    if (
      (botConfig.groupIds || []).length === 0 &&
      studentsWithChat.length === 0 &&
      adminIds.length === 0
    ) {
      return { sent: false, reason: 'No recipients configured' };
    }

    const p = getDailyPotd(settings.potdRatingTarget || 'all', dateStr);
    const webUrl = getWebUrl();
    const msg =
      `💡 <b>Daily Problem of the Day (${escapeHtml(dateStr)})</b>\n` +
      `🏫 <i>${escapeHtml(settings.academyName || 'Codeforces Classroom Hub')}</i>\n\n` +
      `🎯 <b>${escapeHtml(p.key)} — ${escapeHtml(p.name)}</b>\n` +
      `★ <b>Difficulty Rating:</b> <code>${p.rating}</code>\n` +
      `🏷️ <b>Tags:</b> ${p.tags.map((t) => `<code>${escapeHtml(t)}</code>`).join(', ')}\n\n` +
      `Solve this today and tap <b>Verify My Solve</b> to keep your daily streak alive! 🔥`;

    const extra = {
      reply_markup: {
        inline_keyboard: [
          [
            { text: '🚀 Solve on Codeforces ↗️', url: p.url },
            { text: '✅ Verify My Solve', callback_data: `cb_potd_verify:${p.contestId}:${p.index}:${dateStr}` },
          ],
          [
            { text: '💡 Hint 1', callback_data: `cb_hint:${p.key}:1` },
            { text: '🌐 Open Hub ↗️', url: webUrl },
          ],
        ],
      },
    };

    const deliveredSet = new Set<string>([
      ...adminIds,
      ...(botConfig.groupIds || []),
    ]);

    await sendTelegramNotification(msg, undefined, { includeGroups: true, extra });
    for (const st of studentsWithChat) {
      const cid = String(st.telegramChatId).trim();
      if (cid && !deliveredSet.has(cid)) {
        await sendHtmlMessage(cid, msg, extra, settings.telegramBotToken);
      }
    }

    await this.markAlertsSent([dedupKey]);
    return { sent: true, problemKey: p.key };
  },

  async checkHomeworkDeadlines(): Promise<{ remindedAssignments: string[]; dmsSent: number }> {
    const assignments = this.getAssignments();
    if (!assignments || assignments.length === 0) {
      return { remindedAssignments: [], dmsSent: 0 };
    }

    const sentAlerts = await this.getSentAlerts();
    const settings = this.getSettings();
    const botConfig = await this.getBotConfig();
    const adminSet = new Set<string>([
      ...parseIdList(process.env.TELEGRAM_ADMIN_IDS),
      ...parseIdList(settings.telegramAdminIds),
      ...(botConfig.adminIds || []),
      ...(botConfig.groupIds || []),
    ]);
    const webUrl = getWebUrl();

    const now = Date.now();
    const remindedAssignments: string[] = [];
    const newlySent: string[] = [];
    let dmsSent = 0;

    for (const a of assignments) {
      if (!a.dueDate) continue;
      const msLeft = new Date(a.dueDate).getTime() - now;
      const hoursLeft = msLeft / 3600000;
      const dedupKey = `hw24h:${a.id}`;
      if (hoursLeft <= 0 || hoursLeft > 24 || sentAlerts.has(dedupKey)) {
        continue;
      }

      const hRounded = Math.max(1, Math.round(hoursLeft));
      const classMsg =
        `⏰ <b>Homework Deadline Reminder (~${hRounded}h left)</b>\n\n` +
        `📚 <b>${escapeHtml(a.title)}</b>\n` +
        `📊 Class Completion: <b>${a.completionRate}%</b>\n` +
        `🎯 Problems: ${a.problems
          .map((p) => `<a href="${escapeHtml(p.url)}">${escapeHtml(p.id)}</a>`)
          .join(', ')}\n\n` +
        `🌐 <a href="${escapeHtml(webUrl)}/assignments">Open Assignments</a>`;

      await sendTelegramNotification(classMsg, undefined, { includeGroups: true });

      for (const st of this.getStudents()) {
        const cid = st.telegramChatId ? String(st.telegramChatId).trim() : '';
        if (!cid || !st.active || st.notifyEnabled === false || adminSet.has(cid)) continue;

        const solvedKeys = getSolvedProblemKeySet(st);
        const remaining = a.problems.filter(
          (p) => !solvedKeys.has(`${p.contestId}${String(p.index).toUpperCase()}`)
        );
        if (remaining.length === 0) continue;

        const dmMsg =
          `⏰ <b>Homework Reminder (~${hRounded}h left)</b>\n\n` +
          `Hey <b>${escapeHtml(st.name)}</b>! You still have <b>${remaining.length}</b> unsolved problem(s) in <b>${escapeHtml(a.title)}</b>:\n` +
          remaining
            .map((p) => `• <a href="${escapeHtml(p.url)}">${escapeHtml(p.id)} — ${escapeHtml(p.name)}</a>`)
            .join('\n') +
          `\n\n🌐 <a href="${escapeHtml(webUrl)}/assignments">View Assignments</a>`;

        const res = await sendHtmlMessage(cid, dmMsg, {}, settings.telegramBotToken);
        if (res.ok) dmsSent++;
      }

      newlySent.push(dedupKey);
      remindedAssignments.push(a.id);
    }

    if (newlySent.length > 0) {
      await this.markAlertsSent(newlySent);
    }
    return { remindedAssignments, dmsSent };
  },

  async checkWeeklyCoachDigest(): Promise<{ sent: boolean; weekKey?: string; reason?: string }> {
    const { dayOfWeek, hour, isoWeekKey } = getTashkentDateParts();
    // Sunday (0) at or after 18:00 UTC+5
    if (dayOfWeek !== 0 || hour < 18) {
      return { sent: false, reason: 'Outside Sunday >=18:00 Tashkent window' };
    }

    const dedupKey = `weekly:${isoWeekKey}`;
    const sentAlerts = await this.getSentAlerts();
    if (sentAlerts.has(dedupKey)) {
      return { sent: false, reason: 'Already sent for this week' };
    }

    const active = this.getStudents().filter((s) => s.active);
    if (active.length === 0) {
      return { sent: false, reason: 'No active students' };
    }

    const now = Date.now();
    const ms7d = 7 * 24 * 3600 * 1000;
    const perStudent = active.map((st) => {
      const recentOk = new Set<string>();
      for (const s of st.submissions || []) {
        if (s?.verdict !== 'OK') continue;
        const t = s?.submittedAt ? new Date(s.submittedAt).getTime() : 0;
        if (t > 0 && now - t <= ms7d) {
          const pKey = s.contestId
            ? `${s.contestId}${String(s.index || s.problemIndex || '').toUpperCase()}`
            : String(s.problemId || '');
          if (pKey) recentOk.add(pKey);
        }
      }
      return { student: st, solved7d: recentOk.size };
    });

    const total7d = perStudent.reduce((acc, r) => acc + r.solved7d, 0);
    const topSolvers = [...perStudent].sort((a, b) => b.solved7d - a.solved7d).slice(0, 5);
    const inactive = perStudent.filter((r) => r.solved7d === 0);

    const leaderboard = this.getLeaderboard();
    const topClimber = [...leaderboard].sort(
      (a, b) => (b.recentRatingChange || 0) - (a.recentRatingChange || 0)
    )[0];

    let msg =
      `📅 <b>Weekly Coach Digest (${escapeHtml(isoWeekKey)})</b>\n\n` +
      `👥 <b>Active Roster:</b> ${active.length} students\n` +
      `✅ <b>7-Day Solves:</b> ${total7d} total problems\n\n` +
      `🔥 <b>Top Weekly Solvers:</b>\n` +
      topSolvers
        .map(
          (r, i) =>
            `${i + 1}. <b>${escapeHtml(r.student.name)}</b> (@${escapeHtml(r.student.codeforcesHandle)}) — <b>${r.solved7d}</b> solved`
        )
        .join('\n');

    if (topClimber && topClimber.recentRatingChange > 0) {
      msg += `\n\n📈 <b>Top Rating Climber:</b> ${escapeHtml(topClimber.name)} (+${topClimber.recentRatingChange})`;
    }

    if (inactive.length > 0) {
      msg +=
        `\n\n⚠️ <b>Needs Check-in (0 solves in 7d):</b>\n` +
        inactive
          .map((r) => `• ${escapeHtml(r.student.name)} (@${escapeHtml(r.student.codeforcesHandle)})`)
          .join('\n');
    }

    msg += `\n\n🌐 <a href="${escapeHtml(getWebUrl())}/analytics">Open Classroom Analytics</a>`;

    const res = await sendTelegramNotification(msg);
    if (res.success) {
      await this.markAlertsSent([dedupKey]);
      return { sent: true, weekKey: isoWeekKey };
    }
    return { sent: false, weekKey: isoWeekKey, reason: res.error || 'No admin chat IDs configured' };
  },
};
