export type DatePhase = 'past' | 'today' | 'future'

export function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function shiftDate(d: Date, delta: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta)
}

export function getAccountabilityDate(now: Date, cutoffHour: number): Date {
  return now.getHours() < cutoffHour ? shiftDate(now, -1) : now
}

export function getTodayKey(cutoffHour: number, now: Date = new Date()): string {
  return toDateKey(getAccountabilityDate(now, cutoffHour))
}

export function getDatePhase(dateKey: string, todayKey: string): DatePhase {
  if (dateKey < todayKey) return 'past'
  if (dateKey > todayKey) return 'future'
  return 'today'
}

export function getNextCutoffMs(since: number, cutoffHour: number): number {
  const date = shiftDate(getAccountabilityDate(new Date(since), cutoffHour), 1)
  return date.setHours(cutoffHour, 0, 0, 0)
}

export function getTimerSeconds(since: number, now: number, cutoffHour: number): number {
  return Math.max(0, Math.floor((Math.min(now, getNextCutoffMs(since, cutoffHour)) - since) / 1000))
}
