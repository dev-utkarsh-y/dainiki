export type Profile = { name: string; age: number }
export type Task = { id: string; title: string; done: boolean; start?: string; end?: string; scheduledTime?: string; durationMinutes?: number; notes?: Record<string, string> }
export type Day = { tasks: Task[]; rating: number }
export type Goal = { title: string; detail: string; progress: number; previous?: number }
export type Period = 'Yearly' | 'Monthly' | 'Weekly'
export type Distraction = { name: string; trigger: string; reduce: string }
export type PracticeItem = { id: string; name: string; logs: Record<string, number> }

export const appName = 'Dainikī'
export const appSubtitle = 'The daily journal'
export const journalCategories = [
  { id: 'activity', label: 'Activities', tag: 'Activity', prompt: 'What did you do today?' },
  { id: 'thought', label: 'Thoughts', tag: 'Thought', prompt: 'What was on your mind?' },
  { id: 'experience', label: 'Experiences', tag: 'Experience', prompt: 'What stood out today?' },
] as const
export type JournalCategory = typeof journalCategories[number]['id']
export type JournalEntry = { id: string; category: JournalCategory; text: string; createdAt: number }
export type Journal = Record<string, JournalEntry[]>
export const journalEntryLimit = 4000

const darkPreview = ['#0F0F11', '#161619', '#262629', '#A1A1AA'] as const
const lightPreview = ['#F8F8FA', '#FFFFFF', '#E4E4E7', '#71717A'] as const
export const themes = [
  { id: 'system', name: 'System', description: 'Default · follows this device', previews: [darkPreview, lightPreview] },
  { id: 'dark', name: 'Obsidian Dark', description: 'Deep zinc surfaces', previews: [darkPreview] },
  { id: 'light', name: 'Light Minimal', description: 'Soft white surfaces', previews: [lightPreview] },
] as const
export const fonts = [
  { value: 'inter', label: 'Inter' }, { value: 'system', label: 'System UI' },
  { value: 'mono', label: 'JetBrains Mono' }, { value: 'serif', label: 'Newsreader' },
] as const
export type Preferences = {
  startup: boolean; landing: 'Today' | 'Calendar'; theme: typeof themes[number]['id']; font: typeof fonts[number]['value'];
  scale: 'compact' | 'default' | 'comfortable'; compactRows: boolean; heatmap: 'muted' | 'standard';
  cutoff: 0 | 1 | 2 | 3; weekStart: 0 | 1; timeFormat: '24' | '12'; autoDownloadUpdates?: boolean;
}
export const defaultPreferences: Preferences = {
  startup: true, landing: 'Today', theme: 'system', font: 'inter', scale: 'default', compactRows: false,
  heatmap: 'muted', cutoff: 0, weekStart: 1, timeFormat: '24', autoDownloadUpdates: false,
}
export type ActiveTimer = { key: string; startedAt: number; elapsedSeconds: number; limit: number }
export type Snapshot = {
  version: 1; profile: Profile | null; preferences: Preferences; seeded: boolean; days: Record<string, Day>;
  goals: Record<Period, Goal[]>; quote: string; distractions: Distraction[]; practices: PracticeItem[][];
  times: Record<string, number>; activeTimer?: ActiveTimer | null; walkthrough: string[]; journal: Journal;
}
export const storageKey = 'dainiki.workspace'
const legacyWorkspaceKey = 'track-yourself.workspace'
export const legacyKeys = ['track-yourself.profile', 'track-yourself.show-welcome', 'track-yourself.walkthrough-steps', 'track-yourself.username']
export function readLocal(key: string) {
  try { return window.localStorage.getItem(key) } catch { return null }
}
export function writeWorkspace(snapshot: Snapshot) {
  try { window.localStorage.setItem(storageKey, JSON.stringify(snapshot)); return true } catch { return false }
}
export function readWorkspace() {
  const stored = readLocal(storageKey)
  return parseSnapshot(stored ?? readLocal(legacyWorkspaceKey))
}
export function clearWorkspace() {
  try { for (const key of [storageKey, legacyWorkspaceKey, ...legacyKeys]) window.localStorage.removeItem(key); return true } catch { return false }
}
export const validAge = (age: unknown): age is number => typeof age === 'number' && Number.isInteger(age) && age >= 1 && age <= 150
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const number = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const nonnegative = (value: unknown): value is number => number(value) && value >= 0
const string = (value: unknown): value is string => typeof value === 'string'
const dateKey = (value: string) => /^\d{4,}-\d{2}-\d{2}$/.test(value)
const time = (value: unknown) => string(value) && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
const list = (value: unknown, check: (value: unknown) => boolean) => Array.isArray(value) && value.every(check)
const uniqueList = (value: unknown, check: (value: unknown) => boolean) => Array.isArray(value) && value.every(check) && new Set(value.map(item => item.id)).size === value.length
const task = (value: unknown) => record(value) && string(value.id) && string(value.title) && typeof value.done === 'boolean'
  && ((!value.start && !value.end && [value.start, value.end].every(v => v === undefined || v === '')) || (time(value.start) && time(value.end) && (value.start as string) < (value.end as string)))
  && (value.scheduledTime === undefined || value.scheduledTime === '' || time(value.scheduledTime))
  && (value.durationMinutes === undefined || (number(value.durationMinutes) && value.durationMinutes > 0 && value.durationMinutes <= 1440))
  && (value.notes === undefined || (record(value.notes) && Object.values(value.notes).every(string)))
const goal = (value: unknown) => record(value) && string(value.title) && string(value.detail) && number(value.progress) && value.progress >= 0 && value.progress <= 100
  && (value.previous === undefined || (number(value.previous) && value.previous >= 0 && value.previous <= 100))
const practice = (value: unknown) => record(value) && string(value.id) && string(value.name) && record(value.logs)
  && Object.entries(value.logs).every(([date, count]) => dateKey(date) && nonnegative(count))
const journalDay = (day: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  const parsed = new Date(`${day}T00:00:00Z`)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day
}
const journalEntry = (value: unknown) => record(value) && string(value.id) && Boolean(value.id)
  && journalCategories.some(category => category.id === value.category)
  && string(value.text) && Boolean(value.text.trim()) && value.text.length <= journalEntryLimit
  && number(value.createdAt) && Number.isInteger(value.createdAt) && value.createdAt >= 0 && value.createdAt <= 8.64e15
export function parseProfile(value: unknown): Profile | null {
  if (!record(value) || !string(value.name) || !validAge(value.age)) return null
  const name = value.name.trim().slice(0, 48)
  return name ? { name, age: value.age } : null
}
export function parseSnapshot(text: string | null): Snapshot | null {
  try {
    const value: unknown = JSON.parse(text ?? 'null')
    if (!record(value) || value.version !== 1 || typeof value.seeded !== 'boolean' || !record(value.preferences) || !string(value.quote)) return null
    const profile = parseProfile(value.profile)
    if (!profile && value.profile !== null) return null
    const p = value.preferences
    const themeMode = p.theme === 'obsidian' || p.theme === undefined ? 'system' : p.theme === 'carbon' || p.theme === 'graphite' ? 'dark' : p.theme
    const autoDownloadUpdates = p.autoDownloadUpdates === undefined ? false : p.autoDownloadUpdates
    if (!(typeof p.startup === 'boolean' && typeof p.compactRows === 'boolean' && typeof autoDownloadUpdates === 'boolean' &&
      ['Today', 'Calendar'].includes(p.landing as string) && themes.some(theme => theme.id === themeMode) && fonts.some(font => font.value === p.font) &&
      ['compact', 'default', 'comfortable'].includes(p.scale as string) && ['muted', 'standard'].includes(p.heatmap as string) &&
      [0, 1, 2, 3].includes(p.cutoff as number) && [0, 1].includes(p.weekStart as number) && ['24', '12'].includes(p.timeFormat as string))) return null
    const { days, goals, distractions, practices, times, walkthrough } = value
    if (!record(days) || !Object.entries(days).every(([date, day]) => dateKey(date) && record(day) && number(day.rating) && uniqueList(day.tasks, task))) return null
    if (!record(goals) || !['Yearly', 'Monthly', 'Weekly'].every(period => list(goals[period], goal))) return null
    if (!list(distractions, item => record(item) && string(item.name) && string(item.trigger) && string(item.reduce))) return null
    if (!Array.isArray(practices) || practices.length !== 3 || !practices.every(group => uniqueList(group, practice))) return null
    if (!record(times) || !Object.values(times).every(nonnegative) || !list(walkthrough, string)) return null
    const journal = value.journal === undefined ? {} : value.journal
    if (!record(journal) || !Object.entries(journal).every(([day, entries]) => journalDay(day) && uniqueList(entries, journalEntry))) return null
    const rawTimer = value.activeTimer
    let activeTimer: ActiveTimer | null = null
    if (rawTimer !== undefined && rawTimer !== null) {
      if (!record(rawTimer) || !string(rawTimer.key) || !nonnegative(rawTimer.startedAt) || !nonnegative(rawTimer.elapsedSeconds) || !nonnegative(rawTimer.limit)) return null
      activeTimer = { key: rawTimer.key, startedAt: rawTimer.startedAt, elapsedSeconds: rawTimer.elapsedSeconds, limit: rawTimer.limit }
    }
    return { ...value, preferences: { ...p, theme: themeMode, autoDownloadUpdates }, profile, journal, activeTimer } as Snapshot
  } catch { return null }
}
