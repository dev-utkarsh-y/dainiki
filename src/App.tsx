import { createContext, lazy, Suspense, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { appName, appSubtitle, clearWorkspace, defaultPreferences, journalCategories, journalEntryLimit, legacyKeys, parseProfile, parseSnapshot, readLocal, readWorkspace, validAge, writeWorkspace, type ActiveTimer, type Day, type Distraction, type Goal, type Journal, type JournalCategory, type JournalEntry, type Period, type PracticeItem, type Preferences, type Profile, type Snapshot, type Task } from './workspace-data'
import type { UpdateStatus } from './vite-env'
import { getAccountabilityDate, getDatePhase, getNextCutoffMs, getTimerSeconds, getTodayKey, shiftDate, toDateKey } from './utils/dateRules'
import logo from '@/assets/logo.png'

const Settings = lazy(() => import('./Settings'))
const PreferencesContext = createContext(defaultPreferences)

const paths = {
  logo: <><rect x="3" y="3" width="18" height="18" rx="4"/><path d="m7 13 3 3 7-8"/></>,
  today: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/><path d="M12 14h.01M12 17h.01"/></>,
  target: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>,
  eye: <><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></>,
  growth: <><path d="M12 21v-9m0 4C5 16 3 12 3 7c5 0 9 2 9 9Zm0-4c0-5 3-8 9-8 0 5-3 8-9 8Z"/></>,
  left: <path d="m15 18-6-6 6-6"/>,
  right: <path d="m9 18 6-6-6-6"/>,
  down: <path d="m6 9 6 6 6-6"/>,
  check: <path d="m5 12 4 4L19 6"/>,
  plus: <path d="M12 5v14M5 12h14"/>,
  quote: <><path d="M10 7H7a3 3 0 0 0-3 3v5h6v-5H4m16-3h-3a3 3 0 0 0-3 3v5h6v-5h-6"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  play: <path d="m9 5 11 7-11 7Z"/>,
  pause: <path d="M9 5v14m6-14v14"/>,
  star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9Z"/>,
  list: <><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8m-8 6h8"/></>,
  note: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Zm0 0v6h6M8 13h8m-8 4h5"/></>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  edit: <><path d="m14 5 5 5m-14 9 1-5L16 4a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L10 18Z"/></>,
  bolt: <path d="m13 2-9 12h7l-1 8 10-12h-7l1-8Z"/>,
  minus: <path d="M5 12h14"/>,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 1 1 8 0v4m-4 4v2"/></>,
  trash: <path d="M4 7h16M10 11v6m4-6v6M9 7V4h6v3M6 7l1 13h10l1-13"/>,
  forward: <path d="M4 12h15m-6-6 6 6-6 6"/>,
  user: <><circle cx="12" cy="8" r="3"/><path d="M5 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2"/></>,
  gear: <><circle cx="12" cy="12" r="3"/><path d="m10 3-.5 2.6-2 .9-2.4-1.1-2 3.4 2 1.6v2.4l-2 1.6 2 3.4 2.4-.9 2 .9.5 2.7h4l.5-2.7 2-.9 2.4.9 2-3.4-2-1.6v-2.4l2-1.6-2-3.4-2.4 1.1-2-.9L14 3Z"/></>,
} satisfies Record<string, ReactNode>

type IconName = keyof typeof paths
function Icon({ name, size = 17, className }: { name: IconName; size?: number; className?: string }) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

const nav = [{ name: 'Today', icon: 'list' }, { name: 'Journal', icon: 'note' }, { name: 'Calendar', icon: 'today' }, { name: 'Resolutions', icon: 'target' }, { name: 'Reality Check', icon: 'eye' }, { name: 'Growth & Habits', icon: 'growth' }] as const
type WorkspacePage = typeof nav[number]['name'] | 'Settings'
type Page = WorkspacePage | 'Welcome'
type RecentDestination = { page: 'Today'; date: Date } | { page: Exclude<WorkspacePage, 'Today'> }
const destinationKey = (destination: RecentDestination) => destination.page === 'Today' ? dayKey(destination.date) : destination.page
const periods: Period[] = ['Yearly', 'Monthly', 'Weekly']
const today = new Date()
const dayKey = toDateKey
const stamp = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
const shiftDay = shiftDate
const weekIndex = (d: Date, start: Preferences['weekStart']) => (d.getDay() - start + 7) % 7
const weekDays = (d: Date, start: Preferences['weekStart'] = 1) => Array.from({ length: 7 }, (_, i) => shiftDay(d, i - weekIndex(d, start)))
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const dayLabels = (start: Preferences['weekStart']) => [...weekdays.slice(start), ...weekdays.slice(0, start)]
const accountabilityDate = getAccountabilityDate
const nextCutoff = getNextCutoffMs
const dateTitle = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
const isFutureDate = (date: Date, current: Date, cutoff: Preferences['cutoff'] = 0) => getDatePhase(dayKey(date), getTodayKey(cutoff, current)) === 'future'
const futureFill = 'bg-future'
const habitGroups = [
  { title: 'Strengths to use', icon: 'bolt', detail: 'Lean into what already works.' },
  { title: 'Weaknesses to reduce', icon: 'minus', detail: 'Notice what keeps getting in the way.' },
  { title: 'Habits to move life forward', icon: 'growth', detail: 'Repeat the small things that add up.' },
] as const

const panel = 'rounded-md border border-edge bg-panel'
const well = 'rounded-md border border-edge bg-well inset-shadow-well'
const iconTile = 'grid size-9 shrink-0 place-items-center rounded-md border border-edge bg-raised text-muted'
const control = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md px-3 text-sm font-medium hover:bg-hover hover:text-ink disabled:cursor-not-allowed disabled:text-muted'
const primaryButton = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-ink bg-ink px-3.5 text-sm font-semibold text-canvas shadow-key hover:bg-strong'
const field = 'w-full rounded-md border border-control-edge bg-well px-3 py-2.5 text-sm text-ink inset-shadow-well placeholder:text-muted'
const eyebrow = 'text-sm font-semibold tracking-[0.11em] text-muted uppercase'
const distractionFields = [{ id: 'name', label: 'Distraction name' }, { id: 'trigger', label: 'What it is / Trigger' }, { id: 'reduce', label: 'How it can be reduced' }] as const

function DailyHabits({ habits, date, readOnly, toggle }: { habits: PracticeItem[]; date: string; readOnly: boolean; toggle: (id: string) => void }) {
  return <section aria-labelledby="daily-habits-heading" className={`${panel} grid min-w-0 shrink-0 items-center gap-x-3 gap-y-1 px-3 py-1.5 sm:grid-cols-[auto_minmax(0,1fr)]`}>
    <h2 id="daily-habits-heading" className="flex items-center gap-1.5 font-semibold whitespace-nowrap"><Icon name="growth" size={16} className="text-muted"/>Daily Habits{readOnly && <span title="Day closed"><Icon name="lock" size={13} className="text-muted"/><span className="sr-only"> (day closed)</span></span>}</h2>
    {habits.length ? <div role="group" aria-labelledby="daily-habits-heading" tabIndex={readOnly ? 0 : undefined} className="-mx-1 flex min-w-0 items-center gap-1.5 overflow-x-auto px-1 py-1.5 focus-visible:outline-2">
      {habits.map(habit => {
        const done = Boolean(habit.logs[date])
        return <button type="button" key={habit.id} aria-pressed={done} disabled={readOnly} onClick={() => toggle(habit.id)} className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-sm font-medium whitespace-nowrap enabled:cursor-pointer disabled:cursor-not-allowed ${done ? 'border-success-edge bg-success-surface text-success enabled:hover:border-success-mark' : 'border-edge bg-well text-muted enabled:hover:border-control-edge enabled:hover:bg-raised'}`}>
          {done ? <Icon name="check" size={14}/> : <span aria-hidden="true" className="size-3 rounded-sm border border-control-edge"/>}{habit.name}
        </button>
      })}
    </div> : <p className="py-2 text-muted">No habits added yet.</p>}
  </section>
}

type CalendarProps = { selected: Date; choose: (d: Date) => void; getDay: (d: Date) => Day }
function MonthCalendar({ selected, choose, getDay, current, open }: CalendarProps & { current: Date; open: (month: Date) => void }) {
  const { cutoff, weekStart, heatmap } = useContext(PreferencesContext)
  const [offset, setOffset] = useState(0)
  useEffect(() => { setOffset(0) }, [selected])
  const month = new Date(selected.getFullYear(), selected.getMonth() + offset, 1)
  const gaps = weekIndex(month, weekStart)
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const monthLabel = month.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
  return <section aria-label="Monthly activity calendar" className={`${panel} max-w-[275px] px-2 py-3 ${heatmap === 'standard' ? '[--activity-low:var(--activity-standard-low)] [--activity-mid:var(--activity-standard-mid)] [--activity-high:var(--activity-standard-high)]' : '[--activity-low:var(--activity-muted-low)] [--activity-mid:var(--activity-muted-mid)] [--activity-high:var(--activity-muted-high)]'}`}>
        <div className="flex min-h-11 items-center justify-between gap-1">
          <div className="group relative">
            <button type="button" onClick={() => open(month)} aria-label={`Open Calendar for ${monthLabel}`} className={`${control} justify-start px-1! font-semibold whitespace-nowrap`}>{monthLabel}</button>
            <span aria-hidden="true" className="pointer-events-none invisible absolute bottom-full left-full z-10 mb-1 rounded-md border border-edge bg-panel px-2 py-1 text-sm whitespace-nowrap text-muted shadow-key group-focus-within:visible group-hover:visible">Open Calendar</span>
          </div>
          <div className="flex">
            <button className={`${control} size-11 px-0! text-muted`} aria-label="Previous month" onClick={() => setOffset(v => v - 1)}><Icon name="left" size={15}/></button>
            <button className={`${control} size-11 px-0! text-muted`} aria-label="Next month" onClick={() => setOffset(v => v + 1)}><Icon name="right" size={15}/></button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-[3px] rounded-md border border-edge bg-well p-1.5 text-center [&>button]:rounded-md [&>button]:ring-inset">
          {dayLabels(weekStart).map(s => <span key={s} title={s} className="pb-1 text-xs text-muted" aria-label={s}>{s[0]}</span>)}
          {Array.from({ length: gaps }, (_, i) => <span key={`gap-${i}`}/>)}
          {Array.from({ length: days }, (_, i) => {
            const d = new Date(month.getFullYear(), month.getMonth(), i + 1)
            const liveTodayKey = getTodayKey(cutoff, current)
            const neutralFuture = getDatePhase(dayKey(d), liveTodayKey) === 'future'
            const tasks = neutralFuture ? [] : getDay(d).tasks
            const done = tasks.filter(t => t.done).length
            const ratio = tasks.length ? done / tasks.length : null
            const color = ratio === null ? undefined : ratio <= 0.5
              ? `color-mix(in srgb, var(--activity-low), var(--activity-mid) ${ratio * 200}%)`
              : `color-mix(in srgb, var(--activity-mid), var(--activity-high) ${(ratio - 0.5) * 200}%)`
            const active = dayKey(d) === dayKey(selected)
            return <button key={dayKey(d)} onClick={() => { choose(d); setOffset(0) }} type="button" title={neutralFuture ? dateTitle(d) : `${dateTitle(d)}: ${tasks.length ? `${done}/${tasks.length} completed` : 'No tasks'}`} aria-label={neutralFuture ? dateTitle(d) : `${dateTitle(d)}, ${tasks.length ? `${done} of ${tasks.length} tasks complete` : 'no tasks'}`} aria-current={dayKey(d) === liveTodayKey ? 'date' : undefined} aria-pressed={active} style={color ? { backgroundColor: color } : undefined} className={`aspect-square min-h-6 cursor-pointer text-xs font-medium tabular-nums hover:ring-1 hover:ring-ink ${neutralFuture ? `border border-edge ${futureFill} text-future-ink` : ratio === null ? 'bg-raised text-muted' : ratio >= 0.65 ? 'text-(--activity-on-high)' : 'text-(--activity-on-low)'} ${active ? 'ring-2 ring-ink' : ''}`}>{i + 1}</button>
          })}
        </div>
        <div className="mt-3 flex items-center justify-between gap-1 text-sm text-muted">
          <span>Less</span><span className="flex gap-1" aria-hidden="true">{['bg-(--activity-low)', 'bg-(--activity-mid)', 'bg-(--activity-high)'].map(tone => <span key={tone} className={`h-2.5 w-5 rounded-md ${tone}`}/>)}</span><span>More</span>
        </div>
      </section>
}

function Brand() {
  return <div className="flex items-center gap-2.5"><img src="./logo.png" alt="Dainikī" className="size-8 shrink-0 rounded-lg object-cover"/><div><p className="text-base leading-tight font-semibold tracking-tight">{appName}</p><p className="mt-0.5 leading-tight text-muted">{appSubtitle}</p></div></div>
}

function sidebarRow(active: boolean) {
  return `flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-md border px-2.5 text-left font-medium ${active ? 'border-edge bg-raised text-ink shadow-key' : 'border-transparent text-muted hover:bg-panel hover:text-ink'}`
}

function Sidebar({ page, setPage, selected, choose, getDay, current, openCalendar }: CalendarProps & { page: Page; setPage: (p: WorkspacePage) => void; current: Date; openCalendar: (month: Date) => void }) {
  const { cutoff } = useContext(PreferencesContext)
  const isCurrentDate = dayKey(selected) === dayKey(accountabilityDate(current, cutoff))
  return <aside className="flex flex-col border-b border-edge bg-sidebar min-[900px]:h-full min-[900px]:min-h-0 min-[900px]:overflow-y-auto min-[900px]:border-r min-[900px]:border-b-0">
    <div className="flex h-16 shrink-0 items-center border-b border-edge px-5"><Brand/></div>
    <div className="grid gap-x-8 px-5 pt-6 sm:grid-cols-2 lg:block">
      <div><div className={`${eyebrow} mb-2`}>Activity</div><MonthCalendar selected={selected} choose={choose} getDay={getDay} current={current} open={openCalendar}/></div>
      <nav aria-labelledby="workspace-nav-label" className="my-6 lg:mt-6 lg:border-t lg:border-edge lg:pt-5">
        <p id="workspace-nav-label" className={`${eyebrow} mb-2`}>Workspace</p>
        <div className="grid gap-1">{nav.map(item => {
          const active = page === item.name && (item.name !== 'Today' || isCurrentDate)
          return <button type="button" key={item.name} onClick={() => setPage(item.name)} aria-current={active ? 'page' : undefined} className={sidebarRow(active)}><Icon name={item.icon}/>{item.name}{active && <Icon name="right" size={14} className="ml-auto text-muted"/>}</button>
        })}</div>
      </nav>
    </div>
    <nav aria-label="Workspace settings" className="mt-auto shrink-0 border-t border-edge px-5 py-3">
      <button type="button" aria-current={page === 'Settings' ? 'page' : undefined} onClick={() => setPage('Settings')} className={sidebarRow(page === 'Settings')}><Icon name="gear"/>Settings</button>
    </nav>
  </aside>
}

function Heading({ tag, title, description, action }: { tag: string; title: string; description: string; action?: ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div><div className={`mb-2 ${eyebrow}`}>{tag}</div><h1 className="text-[30px] leading-tight font-semibold tracking-[-0.04em] sm:text-[36px]">{title}</h1><p className="mt-2 text-muted">{description}</p></div>{action}
  </div>
}
function QuoteCard({ quote, edit, className = '' }: { quote: string; edit?: () => void; className?: string }) {
  return <section className={`${panel} flex items-start gap-3.5 px-4 py-4 sm:items-center sm:px-5 ${className}`}>
    <div className={iconTile}><Icon name="quote" size={18}/></div>
    <div className="min-w-0 flex-1"><h2 className={eyebrow}>Weekly quote</h2><p className="mt-1.5 text-base leading-snug font-medium break-words">{quote ? `“${quote}”` : 'No quote set for this week.'}</p></div>
    {edit && <button className={`${control} border border-edge bg-raised shadow-key`} onClick={edit}><Icon name="edit" size={15}/> Edit</button>}
  </section>
}

function DateJump({ selected, pick }: { selected: Date; pick: (date: Date) => void }) {
  const { weekStart } = useContext(PreferencesContext)
  const [cursor, setCursor] = useState(selected)
  const [error, setError] = useState('')
  const grid = useRef<HTMLDivElement>(null)
  const focusDay = useRef(true)
  const month = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
  const monthLabel = month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const days = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate()
  const gap = weekIndex(month, weekStart)
  const current = dayKey(new Date())

  useEffect(() => {
    if (!focusDay.current) return
    focusDay.current = false
    grid.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus({ preventScroll: true })
  }, [cursor])

  function jump(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const value = String(new FormData(e.currentTarget).get('date') ?? '').trim()
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
    if (match) {
      const [year, m, day] = match.slice(1).map(Number)
      const date = new Date(0)
      date.setHours(0, 0, 0, 0)
      date.setFullYear(year, m - 1, day)
      if (year > 0 && date.getFullYear() === year && date.getMonth() === m - 1 && date.getDate() === day) return pick(date)
    }
    setError('Enter a valid date as YYYY-MM-DD.')
  }

  return <div id="quick-date-picker" role="dialog" aria-label="Choose a date" className={`${panel} absolute top-full left-0 z-30 mt-2 w-full max-w-[342px] p-3 shadow-key`}>
    <div className="mb-1 flex items-center justify-between gap-1">
      <button type="button" className={`${control} size-11 px-0! text-muted`} aria-label="Previous month" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}><Icon name="left" size={16}/></button>
      <p aria-live="polite" className="font-semibold">{monthLabel}</p>
      <button type="button" className={`${control} size-11 px-0! text-muted`} aria-label="Next month" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}><Icon name="right" size={16}/></button>
    </div>
    <div ref={grid} className="grid grid-cols-7 gap-y-0.5 text-center">
      {dayLabels(weekStart).map(label => <span key={label} className="pb-1 text-xs text-muted">{label}</span>)}
      {Array.from({ length: gap }, (_, i) => <span key={`blank-${i}`} aria-hidden="true"/>)}
      {Array.from({ length: days }, (_, i) => {
        const date = new Date(cursor.getFullYear(), cursor.getMonth(), i + 1)
        const key = dayKey(date)
        const active = key === dayKey(selected)
        return <button key={key} type="button" aria-label={date.toLocaleDateString('en-US', { dateStyle: 'full' })} aria-pressed={active} aria-current={key === current ? 'date' : undefined} tabIndex={key === dayKey(cursor) ? 0 : -1} className={`min-h-11 cursor-pointer rounded-md border font-medium tabular-nums focus-visible:outline-offset-[-2px] ${active ? 'border-ink bg-ink text-canvas focus-visible:outline-canvas' : key === current ? 'border-muted bg-raised hover:bg-hover' : 'border-transparent hover:bg-hover'}`} onClick={() => pick(date)} onKeyDown={e => {
          const dayOffsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekIndex(date, weekStart), End: 6 - weekIndex(date, weekStart) }
          const delta = dayOffsets[e.key]
          if (delta === undefined) return
          e.preventDefault()
          if (!delta) return
          focusDay.current = true
          setCursor(shiftDay(date, delta))
        }}>{i + 1}</button>
      })}
    </div>
    <form onSubmit={jump} onInput={() => setError('')} className="mt-2 border-t border-edge pt-2">
      <label htmlFor="quick-date-input" className="text-muted">Jump to date</label>
      <div className="mt-1 flex items-center gap-2"><input id="quick-date-input" name="date" type="text" placeholder="YYYY-MM-DD" autoComplete="off" className={`${field} min-h-11 min-w-0`} aria-invalid={Boolean(error)} aria-describedby={error ? 'quick-date-error' : undefined}/><button type="submit" className={`${control} border border-edge bg-raised`}>Go</button></div>
      {error && <p id="quick-date-error" role="alert" className="mt-1 text-muted">{error}</p>}
    </form>
  </div>
}

const summaryPanel = `${panel} @container relative isolate min-w-0 px-4 pt-4 pb-5 sm:px-5`
const summaryHeadline = 'text-[clamp(1rem,6.7cqi,2.25rem)] leading-tight font-semibold tracking-[-0.045em] whitespace-nowrap'

function SummaryHeader({ icon, label, action }: { icon: IconName; label: ReactNode; action?: ReactNode }) {
  return <div className="flex min-h-11 items-center justify-between gap-2">
    <div className={`${eyebrow} flex min-w-0 items-center gap-2 whitespace-nowrap`}><span className={iconTile}><Icon name={icon}/></span>{label}</div>
    {action}
  </div>
}

function SummaryRadar({ completion }: { completion?: number }) {
  return <div className="pointer-events-none absolute inset-x-0 top-15.5 bottom-0 -z-10 hidden overflow-hidden rounded-b-md @min-[340px]:block" aria-hidden="true">
    <svg viewBox="0 0 144 144" fill="none" className="absolute right-3 bottom-0 w-[min(29%,6.25rem)]">
      <g stroke="var(--color-edge)"><circle cx="72" cy="72" r="63"/><circle cx="72" cy="72" r="50"/><circle cx="72" cy="72" r="34"/><circle cx="72" cy="72" r="19"/><path d="M72 1v142M1 72h142M22 22l100 100m0-100L22 122" strokeDasharray="2 5"/></g>
      {completion === undefined ? <>
        <circle cx="72" cy="22" r="3" fill="var(--color-muted)"/><circle cx="72" cy="72" r="3" fill="var(--color-control-edge)"/>
      </> : <>
        <circle cx="72" cy="72" r="50" stroke="var(--color-track)" strokeWidth="3"/>
        {completion > 0 && <circle cx="72" cy="72" r="50" pathLength="100" transform="rotate(-90 72 72)" stroke={`color-mix(in oklab, var(--color-danger-mark), var(--color-success-mark) ${completion}%)`} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${completion} 100`} opacity="0.7"/>}
      </>}
    </svg>
  </div>
}

function DailyCover({ selected, current, future, choose }: { selected: Date; current: boolean; future: boolean; choose: (date: Date) => void }) {
  const [weekday, date] = dateTitle(selected).split(', ')
  const [open, setOpen] = useState(false)
  const navigator = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const stepClass = `${control} size-11 px-0! text-muted hover:text-ink`

  useEffect(() => {
    if (!open) return
    function outside(e: PointerEvent) {
      if (e.target instanceof Node && !navigator.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  function closePicker() { setOpen(false); trigger.current?.focus({ preventScroll: true }) }
  function step(delta: number) { setOpen(false); choose(shiftDay(selected, delta)) }

  return <section className={`${summaryPanel} ${open ? 'z-20' : ''}`}>
    <SummaryRadar/>
    <div ref={navigator} onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false) }} onKeyDown={e => { if (open && e.key === 'Escape') { e.stopPropagation(); closePicker() } }}>
      <SummaryHeader icon="today" label={<span>{future ? 'Schedule ahead' : current ? 'Today’s log' : 'Daily log'}</span>} action={
        <div className="flex shrink-0"><button type="button" onClick={() => step(-1)} aria-label="Previous day" className={stepClass}><Icon name="left" size={16}/></button><button type="button" onClick={() => step(1)} aria-label="Next day" className={stepClass}><Icon name="right" size={16}/></button></div>
      }/>
      <div className="relative mt-2">
        <h1 className={`${summaryHeadline} ${future ? 'text-[clamp(0.875rem,6.1cqi,2.25rem)]!' : ''}`}>
          <button ref={trigger} type="button" onClick={() => open ? closePicker() : setOpen(true)} aria-label={`${weekday}, ${date}. Choose a date`} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? 'quick-date-picker' : undefined} className="-ml-1.5 flex min-h-11 w-fit cursor-pointer items-center gap-1.5 rounded-md px-1.5 text-left hover:bg-raised"><span>{weekday}<span className="font-medium text-muted"> / {date}</span></span><Icon name="down" size={16} className={`shrink-0 text-muted ${open ? 'rotate-180' : ''}`}/></button>
        </h1>
        {open && <DateJump selected={selected} pick={value => { closePicker(); choose(value) }}/>}
      </div>
    </div>
    <p className="mt-1 text-muted">{future ? 'Plan what to work on and reserve time for it.' : 'Follow your plan and reflect on what worked.'}</p>
  </section>
}

function DaySummary({ completion, completed, tasks, current }: { completion: number; completed: number; tasks: Task[]; current: boolean }) {
  const remaining = tasks.filter(task => !task.done)
  const timed = remaining.filter(task => task.start && task.end).length
  return <section className={summaryPanel}>
    <SummaryRadar completion={completion}/>
    <SummaryHeader icon="list" label={<h2>Task completion</h2>}/>
    <div className={`${summaryHeadline} mt-2 flex min-h-11 items-center gap-2 tabular-nums`} role="progressbar" aria-label="Task completion" aria-valuenow={completion} aria-valuetext={`${completion}%, ${completed} of ${tasks.length} tasks completed`}>
      <strong>{completion}%</strong><span className="font-medium text-muted">/ {completed} of {tasks.length} tasks</span>
    </div>
    <p className="mt-1 text-muted">{!tasks.length ? 'No tasks planned for this day.' : !remaining.length ? (current ? 'All tasks completed for today.' : 'All tasks completed for this day.') : `${timed} timed · ${remaining.length - timed} untimed remaining.`}</p>
  </section>
}

function WeeklyResolution({ goals, open }: { goals: Goal[]; open: () => void }) {
  const active = goals.filter(goal => goal.progress < 100)
  return <section className={`${panel} mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5`} aria-labelledby="weekly-resolution">
    <button className={`${control} px-0! text-left`} onClick={open}><Icon name="target" className="text-muted"/><span id="weekly-resolution">This Week’s Resolution</span><Icon name="right" size={13} className="text-muted"/></button>
    {active.length ? <ul className="grid min-w-0 flex-[1_1_320px] gap-2.5 md:grid-cols-2 xl:grid-cols-3">{active.map((goal, i) => <li key={i} className="min-w-0"><span className="flex justify-between gap-2 text-muted"><span className="wrap-break-word text-ink">{goal.title}</span><span className="tabular-nums">{goal.progress}%</span></span><div aria-hidden="true" className="mt-1.5 h-1 overflow-hidden rounded-full bg-track"><div className="h-full rounded-full bg-muted" style={{ width: `${goal.progress}%` }}/></div></li>)}</ul> : <p className="text-muted">No active weekly goals.</p>}
  </section>
}

function RealitySpotlight({ items }: { items: Distraction[] }) {
  const [index, setIndex] = useState(0)
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (hover || focus || paused || items.length < 2) return
    const timer = window.setTimeout(() => setIndex(i => (i + 1) % items.length), 6000)
    return () => window.clearTimeout(timer)
  }, [index, hover, focus, paused, items.length])
  const current = items[index]
  return <section aria-label="Reality Check spotlight" className={`${panel} min-w-0 px-4 py-3 sm:px-5`} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => setFocus(true)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false) }}>
    <div className="flex items-center justify-between gap-2"><h2 className="flex items-center gap-2 font-semibold"><Icon name="eye" className="text-muted"/>Reality Check</h2>{items.length > 1 && <button type="button" onClick={() => setPaused(p => !p)} aria-pressed={paused} aria-label="Pause spotlight rotation" className={`${control} size-11 px-0! text-muted`}><Icon name={paused ? 'play' : 'pause'} size={15}/></button>}</div>
    {current ? <div key={index} className="motion-safe:animate-[spotlight-in_300ms_ease-out]"><h3 className="flex items-center gap-2 font-semibold wrap-break-word"><span className="rounded-md border border-edge bg-raised px-1.5 py-0.5 text-xs text-muted">#{index + 1}</span>{current.name}</h3><p className="mt-1 text-muted">{current.reduce}</p></div> : <p className="text-muted">No distractions listed yet.</p>}
    {items.length > 1 && <div className="-ml-3 mt-1 flex flex-wrap" role="group" aria-label="Choose a distraction">{items.map((item, i) => <button key={i} type="button" onClick={() => setIndex(i)} aria-label={`Show #${i + 1}: ${item.name}`} aria-pressed={index === i} className="grid size-11 cursor-pointer place-items-center rounded-md"><span className={`size-1.5 rounded-full ${index === i ? 'bg-ink' : 'bg-muted'}`}/></button>)}</div>}
  </section>
}

const completeFields = [{ id: 'learned', label: 'What I learned' }, { id: 'wrong', label: 'What went wrong' }, { id: 'problems', label: 'Problems faced & how solved' }]
const missedFields = [{ id: 'why', label: 'Why' }, { id: 'reason', label: 'Reason' }, { id: 'avoid', label: 'How to avoid it next time' }]
function Reflection({ task, change }: { task: Task; change?: (t: Task) => void }) {
  function setNote(id: string, value: string) { change?.({ ...task, notes: { ...task.notes, [id]: value } }) }
  const fields = task.done ? completeFields : missedFields
  return <div className="border-t border-edge bg-well px-4 py-4 sm:px-5">
    <h3 className="mb-3 flex items-center gap-2 font-semibold"><Icon name="note" size={16}/> Daily reflection</h3>
    {!change ? <dl className="grid gap-3 sm:grid-cols-2">{[...fields, ...(task.done ? [{ id: 'satisfied', label: 'Satisfied or not?' }] : [])].map(({ id, label }) => <div key={id} className="min-w-0">
      <dt className="text-muted">{label}</dt><dd className="mt-1 wrap-break-word whitespace-pre-wrap">{task.notes?.[id] || <span className="text-muted">Not recorded</span>}</dd>
    </div>)}</dl> : <div className="grid gap-3 sm:grid-cols-2">
      {fields.map(({ id, label }) => <label key={id} className="grid gap-1.5 text-muted">{label}<textarea rows={2} className={field} value={task.notes?.[id] ?? ''} placeholder="Write a note…" onChange={e => setNote(id, e.target.value)}/></label>)}
      {task.done && <fieldset><legend className="mb-1.5 text-muted">Satisfied or not?</legend><div className="flex gap-2">{['Yes', 'No'].map(answer => <button key={answer} className={`${control} border ${task.notes?.satisfied === answer ? 'border-muted bg-raised' : 'border-edge'}`} onClick={() => setNote('satisfied', answer)} aria-pressed={task.notes?.satisfied === answer}>{answer}</button>)}</div></fieldset>}
    </div>}
  </div>
}

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
const formatTime = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
const timerSeconds = getTimerSeconds
function layoutBlocks(tasks: Task[], minMinutes: number) {
  const timed = tasks.flatMap(task => task.start && task.end ? [{ task, from: minutes(task.start), to: minutes(task.end), lane: 0, columns: 1 }] : []).sort((a, b) => a.from - b.from)
  let clusterStart = 0
  const laneEnds: number[] = []
  for (let i = 0; i < timed.length; i++) {
    const block = timed[i]
    if (laneEnds.length && laneEnds.every(end => end <= block.from)) {
      for (let j = clusterStart; j < i; j++) timed[j].columns = laneEnds.length
      clusterStart = i
      laneEnds.length = 0
    }
    const free = laneEnds.findIndex(end => end <= block.from)
    block.lane = free < 0 ? laneEnds.length : free
    laneEnds[block.lane] = Math.max(block.to, block.from + minMinutes)
  }
  for (let j = clusterStart; j < timed.length; j++) timed[j].columns = laneEnds.length
  return { timed, untimed: tasks.filter(task => !task.start || !task.end) }
}

type BlockStatus = 'Completed' | 'Missed' | 'Upcoming' | 'Not completed'
function blockStatus(task: Task, date: Date, current: Date, cutoff: Preferences['cutoff']): BlockStatus {
  const phase = getDatePhase(dayKey(date), getTodayKey(cutoff, current))
  if (phase === 'future') return 'Upcoming'
  if (task.done) return 'Completed'
  if (phase === 'past' || (task.end && (stamp(date) < stamp(current) || minutes(task.end) <= current.getHours() * 60 + current.getMinutes()))) return 'Missed'
  return !task.end ? 'Not completed' : 'Upcoming'
}

const statusTone: Record<BlockStatus, string> = { Completed: 'text-success', Missed: 'text-danger', Upcoming: 'text-muted', 'Not completed': 'text-muted' }

function WeekOverlay({ anchor, id, tooltip = false, close, children, enter, leave }: { anchor: HTMLButtonElement; id: string; tooltip?: boolean; close: (restoreFocus: boolean) => void; children: ReactNode; enter?: () => void; leave?: () => void }) {
  const popup = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = popup.current
    if (!el) return
    function position() {
      if (!el) return
      const box = anchor.getBoundingClientRect()
      const grid = anchor.closest('[data-week-grid]')?.getBoundingClientRect()
      const visible = box.bottom > Math.max(0, grid?.top ?? 0) && box.top < Math.min(window.innerHeight, grid?.bottom ?? window.innerHeight) && box.right > (grid?.left ?? 0) && box.left < (grid?.right ?? window.innerWidth)
      const { width, height } = el.getBoundingClientRect()
      const below = box.bottom + 7
      const top = below + height <= window.innerHeight - 8 ? below : box.top - height - 7
      el.style.left = `${Math.max(8, Math.min(box.left, window.innerWidth - width - 8))}px`
      el.style.top = `${Math.max(8, Math.min(top, window.innerHeight - height - 8))}px`
      el.style.visibility = visible ? 'visible' : 'hidden'
    }
    position()
    if (!tooltip) el.focus({ preventScroll: true })
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    return () => { window.removeEventListener('resize', position); window.removeEventListener('scroll', position, true) }
  }, [anchor, tooltip])

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.preventDefault(); close(!tooltip) }
    }
    function outside(e: PointerEvent) {
      if (!tooltip && e.target instanceof Node && !popup.current?.contains(e.target) && !anchor.contains(e.target)) close(false)
    }
    document.addEventListener('keydown', key)
    if (!tooltip) document.addEventListener('pointerdown', outside)
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', outside) }
  }, [anchor, close, tooltip])

  return createPortal(<div ref={popup} id={id} role={tooltip ? 'tooltip' : 'dialog'} aria-label={tooltip ? undefined : 'Untimed tasks'} tabIndex={tooltip ? undefined : -1} onMouseEnter={enter} onMouseLeave={leave} onBlur={e => {
    if (!tooltip && e.relatedTarget && e.relatedTarget !== anchor && !e.currentTarget.contains(e.relatedTarget)) close(false)
  }} style={{ visibility: 'hidden' }} className={`${panel} fixed max-w-[calc(100vw-1rem)] shadow-key ${tooltip ? 'z-40 w-max sm:max-w-[18rem]' : 'z-50 w-[18rem] focus:outline-none'}`}>{children}</div>, document.body)
}

function CalendarBlock({ task, date, status, future, tall, openDay }: { task: Task; date: Date; status: BlockStatus; future: boolean; tall: boolean; openDay: () => void }) {
  const { timeFormat } = useContext(PreferencesContext)
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const leaveTimer = useRef<number | undefined>(undefined)
  const id = useId()
  const range = taskRange(task, timeFormat)
  useEffect(() => () => window.clearTimeout(leaveTimer.current), [])
  function show(target: HTMLButtonElement) {
    window.clearTimeout(leaveTimer.current)
    setAnchor(target)
  }
  function dismissSoon(target: HTMLButtonElement | null) {
    window.clearTimeout(leaveTimer.current)
    leaveTimer.current = window.setTimeout(() => {
      if (target !== document.activeElement) setAnchor(null)
    }, 180)
  }
  return <>
    <button type="button" aria-label={`${task.title}. Open ${dateTitle(date)}`} aria-describedby={id} onMouseEnter={e => show(e.currentTarget)} onMouseLeave={e => dismissSoon(e.currentTarget)} onFocus={e => show(e.currentTarget)} onBlur={() => { window.clearTimeout(leaveTimer.current); setAnchor(null) }} onClick={openDay} className={`flex size-full cursor-pointer flex-col overflow-hidden rounded-md border border-l-[3px] px-1 py-0.5 text-left text-ink hover:outline-1 hover:outline-offset-[-1px] hover:outline-muted focus-visible:outline-offset-[-2px] ${future ? `border-edge border-l-control-edge ${futureFill}` : status === 'Completed' ? 'border-success-edge border-l-success-mark bg-success-surface' : status === 'Missed' ? 'border-danger-edge border-l-danger-mark bg-danger-surface' : 'border-edge border-l-control-edge bg-raised'}`}>
      <span className="w-full text-xs leading-[12px] font-medium wrap-anywhere">{task.title}</span>{tall && <span aria-hidden="true" className="mt-1 text-xs leading-tight tabular-nums text-future-ink">{range}</span>}
    </button>
    {!anchor && <span id={id} className="sr-only">{range}, {status}</span>}
    {anchor && <WeekOverlay anchor={anchor} id={id} tooltip close={() => setAnchor(null)} enter={() => window.clearTimeout(leaveTimer.current)} leave={() => dismissSoon(anchor)}><div className="px-3 py-2.5"><p className="font-semibold wrap-break-word">{task.title}</p><p className="mt-1 text-muted tabular-nums">{range} <span aria-hidden="true">·</span> <span className={statusTone[status]}>{status}</span></p></div></WeekOverlay>}
  </>
}

function UntimedCell({ date, tasks, current, openDay }: { date: Date; tasks: Task[]; current: Date; openDay: () => void }) {
  const { cutoff } = useContext(PreferencesContext)
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const id = useId()
  function close(restoreFocus: boolean) {
    setAnchor(null)
    if (restoreFocus) anchor?.focus({ preventScroll: true })
  }
  return <div className={`sticky bottom-0 z-20 flex min-h-11 items-center justify-center border-t border-edge ${isFutureDate(date, current, cutoff) ? futureFill : dayKey(date) === getTodayKey(cutoff, current) ? 'bg-calendar-today' : 'bg-panel'}`}>
    {tasks.length ? <button type="button" aria-label={`${tasks.length} untimed ${tasks.length === 1 ? 'task' : 'tasks'} for ${dateTitle(date)}`} aria-haspopup="dialog" aria-expanded={Boolean(anchor)} aria-controls={anchor ? id : undefined} onClick={e => anchor ? close(false) : setAnchor(e.currentTarget)} className={`${control} min-w-11 px-0! tabular-nums focus-visible:outline-offset-[-2px]`}><span className="rounded-md border border-edge bg-raised px-2 leading-6">{tasks.length}</span></button> : <span className="text-muted">—</span>}
    {anchor && <WeekOverlay anchor={anchor} id={id} close={close}>
      <div className="flex items-center justify-between gap-2 border-b border-edge px-3 py-1"><div><h3 className="font-semibold">Untimed tasks</h3><p className="text-muted">{dateTitle(date)}</p></div><button type="button" className={`${control} size-11 shrink-0 px-0! text-muted`} aria-label="Close untimed tasks" onClick={() => close(true)}><Icon name="close" size={16}/></button></div>
      <ul className="max-h-52 divide-y divide-edge overflow-y-auto px-3">{tasks.map(task => {
        const status = blockStatus(task, date, current, cutoff)
        return <li key={task.id} className="py-2"><p className="font-medium wrap-break-word">{task.title}</p><p className={`mt-0.5 ${statusTone[status]}`}>{status}</p></li>
      })}</ul>
      <div className="border-t border-edge px-2"><button type="button" className={`${control} justify-start! text-muted hover:text-ink`} onClick={openDay}>Open day <Icon name="right" size={14}/></button></div>
    </WeekOverlay>}
  </div>
}

function TimeBlocks({ date, layout, first, last, hourHeight, current, openDay }: { date: Date; layout: ReturnType<typeof layoutBlocks>; first: number; last: number; hourHeight: number; current: Date; openDay: () => void }) {
  const { cutoff, timeFormat } = useContext(PreferencesContext)
  const minuteNow = current.getHours() * 60 + current.getMinutes()
  const isToday = dayKey(date) === getTodayKey(cutoff, current)
  const future = isFutureDate(date, current, cutoff)
  return <ul className="relative" style={{ height: (last - first) * hourHeight }}>
    <li aria-hidden="true" className="pointer-events-none absolute inset-0">{Array.from({ length: last - first }, (_, i) => <div key={i} className="border-b border-edge" style={{ height: hourHeight }}/>)}</li>
    {layout.timed.map(({ task, from, to, lane, columns }) => {
      return <li key={task.id} style={{ top: (from / 60 - first) * hourHeight, height: Math.max(44, (to - from) / 60 * hourHeight - 1), left: `calc(${lane / columns * 100}% + 2px)`, width: `calc(${100 / columns}% - 4px)` }} className="absolute">
        <CalendarBlock task={task} date={date} status={blockStatus(task, date, current, cutoff)} future={future} tall={to - from >= 60} openDay={openDay}/>
      </li>
    })}
    {isToday && <li data-current-time aria-label={`Current time: ${displayClock(minuteNow, timeFormat)}`} className="pointer-events-none absolute inset-x-0 z-10 border-t border-muted" style={{ top: (minuteNow / 60 - first) * hourHeight }}><span className="absolute -top-[3px] left-0 size-[5px] rounded-full bg-muted"/></li>}
  </ul>
}

function TimeAxis({ first, last, height }: { first: number; last: number; height: number }) {
  const { timeFormat } = useContext(PreferencesContext)
  return <div className="flex flex-col text-center text-muted">{Array.from({ length: last - first }, (_, i) => <span key={i} style={{ height }} className="border-b border-edge pt-1 text-xs tabular-nums">{displayClock((first + i) * 60, timeFormat)}</span>)}</div>
}

function WeekCalendar({ selected, choose, getDay, now, openDay }: CalendarProps & { now: number; openDay: (date: Date) => void }) {
  const { cutoff, weekStart, compactRows, timeFormat } = useContext(PreferencesContext)
  const grid = useRef<HTMLDivElement>(null)
  const hourHeight = compactRows ? 72 : 88
  const minMinutes = Math.ceil(44 / hourHeight * 60)
  const week = weekDays(selected, weekStart).map(date => ({ date, layout: layoutBlocks(getDay(date).tasks, minMinutes) }))
  const labels = dayLabels(weekStart)
  const start = week[0].date
  const end = week[6].date
  const blocks = week.flatMap(d => d.layout.timed)
  const columnWidths = week.map(({ layout }) => 104 * Math.max(1, ...layout.timed.map(block => block.columns)))
  const current = new Date(now)
  const currentKey = getTodayKey(cutoff, current)
  const thisWeek = week.some(d => dayKey(d.date) === currentKey)
  const first = Math.min(thisWeek ? current.getHours() : 8, 8, ...blocks.map(block => Math.floor(block.from / 60)))
  const last = Math.max(thisWeek ? current.getHours() + 1 : 14, 14, ...blocks.map(block => Math.ceil(Math.max(block.to, block.from + minMinutes) / 60)))
  const axis = timeFormat === '12' ? 78 : 56
  const label = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  function jumpToToday() {
    choose(new Date())
    requestAnimationFrame(() => {
      const scroller = grid.current
      const marker = scroller?.querySelector('[data-current-time]')
      if (!scroller || !marker) return
      const viewport = scroller.getBoundingClientRect()
      const time = marker.getBoundingClientRect()
      scroller.scrollTo({
        top: scroller.scrollTop + time.top - viewport.top - viewport.height / 2,
        left: time.right > viewport.right || time.left < viewport.left ? scroller.scrollLeft + time.left - viewport.left - 8 : scroller.scrollLeft,
      })
    })
  }
  return <section aria-labelledby="week-heading" className={`${panel} min-w-0`}>
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
      <div><h2 id="week-heading" className="text-lg font-semibold tracking-tight">Weekly time blocking</h2><p className="text-muted">{label(start)} – {label(end)}, {end.getFullYear()}</p></div>
      <div className="flex items-center gap-2"><button type="button" className={`${control} border border-edge bg-raised`} aria-label="Today, jump to this week" onClick={jumpToToday}>Today</button><div className={`${well} flex gap-1`}><button type="button" className={`${control} size-11 px-0!`} aria-label="Previous week" onClick={() => choose(shiftDay(selected, -7))}><Icon name="left"/></button><button type="button" className={`${control} size-11 px-0!`} aria-label="Next week" onClick={() => choose(shiftDay(selected, 7))}><Icon name="right"/></button></div></div>
    </div>
    <div ref={grid} data-week-grid className={`${well} mx-3 mb-3 max-h-[min(70dvh,680px)] overflow-auto focus-visible:outline-2 focus-visible:outline-offset-2`} role="region" aria-label="Seven-day time grid" tabIndex={0}>
      <div className="grid" style={{ minWidth: axis + columnWidths.reduce((sum, width) => sum + width, 0), gridTemplateColumns: `${axis}px ${columnWidths.map(width => `minmax(${width}px, 1fr)`).join(' ')}` }}>
        <div><div className="sticky top-0 z-20 grid h-12 place-items-center border-b border-edge bg-panel text-muted"><Icon name="clock" size={16}/><span className="sr-only">Time</span></div><TimeAxis first={first} last={last} height={hourHeight}/><div className="sticky bottom-0 z-20 grid min-h-11 place-items-center border-t border-edge bg-panel text-xs text-muted">Untimed</div></div>
        {week.map(({ date, layout }, i) => {
          const key = dayKey(date)
          const active = key === dayKey(selected)
          const isToday = key === currentKey
          const future = isFutureDate(date, current, cutoff)
          return <div key={key} className={`min-w-0 border-l border-edge ${future ? futureFill : isToday ? 'bg-calendar-today' : active ? 'bg-calendar-selected' : ''}`}>
            <button type="button" aria-label={`Open ${dateTitle(date)}`} aria-current={isToday ? 'date' : undefined} onClick={() => openDay(date)} className={`sticky top-0 z-20 flex h-12 w-full cursor-pointer items-center justify-center gap-1.5 border-b border-edge hover:text-ink focus-visible:outline-offset-[-3px] ${future ? `${futureFill} text-future-ink` : active || isToday ? 'bg-raised text-ink' : 'bg-panel text-muted hover:bg-raised'}`}><span>{labels[i]}</span><span className={`rounded-md px-1 font-semibold tabular-nums ${isToday ? 'bg-ink text-canvas' : ''}`}>{date.getDate()}</span></button>
            <TimeBlocks date={date} layout={layout} first={first} last={last} hourHeight={hourHeight} current={current} openDay={() => openDay(date)}/>
            <UntimedCell date={date} tasks={layout.untimed} current={current} openDay={() => openDay(date)}/>
          </div>
        })}
      </div>
    </div>
  </section>
}

function formatDurationShort(totalMinutes: number) {
  const hours = Math.floor(totalMinutes / 60)
  const mins = totalMinutes % 60
  if (hours && mins) return `${hours}h ${mins}m`
  if (hours) return `${hours}h`
  return `${mins}m`
}

const extraDurationPresets = [
  { label: '15m', minutes: 15 },
  { label: '30m', minutes: 30 },
  { label: '1h', minutes: 60 },
  { label: '2h', minutes: 120 },
] as const

function TaskTimerPopover({
  scheduledTime,
  durationMinutes,
  onApply,
  onClear,
  align = 'right',
}: {
  scheduledTime: string
  durationMinutes?: number
  onApply: (next: { scheduledTime: string; durationMinutes?: number }) => void
  onClear: () => void
  align?: 'left' | 'right'
}) {
  const { timeFormat } = useContext(PreferencesContext)
  const is12h = timeFormat === '12'
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'time' | 'duration'>('time')
  const [atHourDraft, setAtHourDraft] = useState('')
  const [atMinDraft, setAtMinDraft] = useState('')
  const [atPeriod, setAtPeriod] = useState<'AM' | 'PM'>('PM')
  const [hoursDraft, setHoursDraft] = useState(durationMinutes ? String(Math.floor(durationMinutes / 60)) : '')
  const [minsDraft, setMinsDraft] = useState(durationMinutes ? String(durationMinutes % 60) : '')
  const wrap = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    if (scheduledTime) {
      const [hhStr, mmStr] = scheduledTime.split(':')
      const hh = Number.parseInt(hhStr ?? '0', 10) || 0
      const mm = Number.parseInt(mmStr ?? '0', 10) || 0
      setAtPeriod(hh >= 12 ? 'PM' : 'AM')
      setAtHourDraft(is12h ? String(hh % 12 || 12) : padTime(hh))
      setAtMinDraft(padTime(mm))
    } else {
      setAtHourDraft('')
      setAtMinDraft('')
      setAtPeriod('PM')
    }
    setHoursDraft(durationMinutes ? String(Math.floor(durationMinutes / 60)) : '')
    setMinsDraft(durationMinutes ? String(durationMinutes % 60) : '')
  }, [open, scheduledTime, durationMinutes, is12h])

  useEffect(() => {
    if (!open) return
    function onPointerDown(e: PointerEvent) {
      if (e.target instanceof Node && !wrap.current?.contains(e.target)) setOpen(false)
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.preventDefault(); setOpen(false) }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const parsedScheduledTime = (() => {
    if (!atHourDraft.trim() && !atMinDraft.trim()) return ''
    const rawH = Number.parseInt(atHourDraft || (is12h ? '12' : '0'), 10)
    const rawM = Number.parseInt(atMinDraft || '0', 10)
    const mm = Math.max(0, Math.min(59, Number.isFinite(rawM) ? rawM : 0))
    if (is12h) {
      const h12 = Math.max(1, Math.min(12, Number.isFinite(rawH) ? rawH : 12))
      const hh = atPeriod === 'PM' ? (h12 % 12) + 12 : h12 % 12
      return `${padTime(hh)}:${padTime(mm)}`
    }
    const hh = Math.max(0, Math.min(23, Number.isFinite(rawH) ? rawH : 0))
    return `${padTime(hh)}:${padTime(mm)}`
  })()

  const parsedDuration = (() => {
    const h = Math.max(0, Number.parseInt(hoursDraft || '0', 10) || 0)
    const m = Math.max(0, Number.parseInt(minsDraft || '0', 10) || 0)
    const total = Math.min(1440, h * 60 + m)
    return total > 0 ? total : undefined
  })()

  const hasTimer = Boolean(scheduledTime || durationMinutes)

  return <div ref={wrap} className="relative shrink-0">
    <button
      type="button"
      onClick={() => setOpen(v => !v)}
      aria-expanded={open}
      aria-label="Set optional time or duration"
      title={hasTimer ? 'Edit task time / duration' : 'Set optional time or duration'}
      className={`${control} relative size-11 px-0! border ${hasTimer ? 'border-ink bg-raised text-ink' : 'border-edge bg-well text-muted'}`}
    >
      <Icon name="clock" size={16}/>
      {hasTimer && <span aria-hidden="true" className="absolute top-2 right-2 size-1.5 rounded-full bg-ink"/>}
    </button>
    {open && <div role="dialog" aria-label="Task timer options" className={`${panel} absolute top-full z-30 mt-2 w-72 p-3 shadow-key ${align === 'left' ? 'left-0' : 'right-0'}`}>
      <div className={`${well} grid grid-cols-2 gap-0.5 p-0.5`} role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'time'} onClick={() => setTab('time')} className={`min-h-9 cursor-pointer rounded-md text-xs font-medium ${tab === 'time' ? 'bg-raised text-ink' : 'text-muted hover:text-ink'}`}>At time</button>
        <button type="button" role="tab" aria-selected={tab === 'duration'} onClick={() => setTab('duration')} className={`min-h-9 cursor-pointer rounded-md text-xs font-medium ${tab === 'duration' ? 'bg-raised text-ink' : 'text-muted hover:text-ink'}`}>Duration</button>
      </div>
      {tab === 'time' ? <div className={`mt-3 grid gap-2 ${is12h ? 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]' : 'grid-cols-2'}`}>
        <label className="text-xs text-muted">Hour
          <input type="number" min={is12h ? 1 : 0} max={is12h ? 12 : 23} placeholder={is12h ? '12' : '00'} value={atHourDraft} onChange={e => setAtHourDraft(e.target.value)} className={`mt-1 min-h-9 px-2.5 py-1.5 ${field} tabular-nums`}/>
        </label>
        <label className="text-xs text-muted">Minute
          <input type="number" min={0} max={59} placeholder="00" value={atMinDraft} onChange={e => setAtMinDraft(e.target.value)} className={`mt-1 min-h-9 px-2.5 py-1.5 ${field} tabular-nums`}/>
        </label>
        {is12h && <div className="grid gap-1">
          <span className="text-xs text-muted">Period</span>
          <div className={`${well} grid min-h-9 grid-cols-2 gap-0.5 p-0.5`} role="group" aria-label="AM or PM">
            {(['AM', 'PM'] as const).map(period => (
              <button key={period} type="button" aria-pressed={atPeriod === period} onClick={() => setAtPeriod(period)} className={`cursor-pointer rounded-md px-2 text-xs font-medium ${atPeriod === period ? 'bg-raised text-ink' : 'text-muted hover:text-ink'}`}>{period}</button>
            ))}
          </div>
        </div>}
      </div> : <div className="mt-3 grid gap-2.5">
        <div className="flex flex-wrap gap-1.5">
          {extraDurationPresets.map(preset => {
            const active = parsedDuration === preset.minutes
            return <button
              key={preset.label}
              type="button"
              onClick={() => {
                setHoursDraft(String(Math.floor(preset.minutes / 60)))
                setMinsDraft(String(preset.minutes % 60))
              }}
              className={`min-h-8 cursor-pointer rounded-md border px-2.5 text-xs font-medium tabular-nums ${active ? 'border-ink bg-raised text-ink' : 'border-edge bg-well text-muted hover:text-ink'}`}
            >{preset.label}</button>
          })}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs text-muted">Hours
            <input type="number" min={0} max={24} placeholder="0" value={hoursDraft} onChange={e => setHoursDraft(e.target.value)} className={`mt-1 min-h-9 px-2.5 py-1.5 ${field} tabular-nums`}/>
          </label>
          <label className="text-xs text-muted">Minutes
            <input type="number" min={0} max={59} placeholder="0" value={minsDraft} onChange={e => setMinsDraft(e.target.value)} className={`mt-1 min-h-9 px-2.5 py-1.5 ${field} tabular-nums`}/>
          </label>
        </div>
      </div>}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-edge pt-2.5">
        <button type="button" onClick={() => { setAtHourDraft(''); setAtMinDraft(''); setAtPeriod('PM'); setHoursDraft(''); setMinsDraft(''); onClear(); setOpen(false) }} className={`${control} min-h-9! px-2.5! text-xs text-muted`}>Clear</button>
        <button type="button" onClick={() => { onApply({ scheduledTime: parsedScheduledTime, durationMinutes: parsedDuration }); setOpen(false) }} className={`${primaryButton} min-h-9! px-3! text-xs`}>Set timer</button>
      </div>
    </div>}
  </div>
}

function TaskRow({ task, change, open, toggle, time, running, toggleTimer }: { task: Task; change?: (t: Task) => void; open: boolean; toggle: () => void; time: number; running: boolean; toggleTimer?: () => void }) {
  const { compactRows, timeFormat } = useContext(PreferencesContext)
  const duration = task.start && task.end ? (minutes(task.end) - minutes(task.start)) * 60 : 0
  const extraDuration = !duration && task.durationMinutes ? Math.round(task.durationMinutes * 60) : 0
  const scheduledLabel = !duration && task.scheduledTime ? displayClock(minutes(task.scheduledTime), timeFormat) : ''
  const extraDurationLabel = !duration && task.durationMinutes ? formatDurationShort(task.durationMinutes) : ''
  const extraFinished = extraDuration > 0 && time >= extraDuration
  const extraRemaining = Math.max(0, extraDuration - time)
  const extraPillLabel = (() => {
    if (extraDuration > 0 && running) return formatTime(extraRemaining)
    if (extraFinished) return `Done (${extraDurationLabel})`
    if (extraDuration > 0 && time > 0) return formatTime(extraRemaining)
    if (scheduledLabel && extraDurationLabel) return `${scheduledLabel} · ${extraDurationLabel}`
    return scheduledLabel || extraDurationLabel
  })()

  return <div>
    <div className={`grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-x-1 px-2 @min-[530px]:grid-cols-[44px_minmax(0,1fr)_140px_148px_44px] sm:px-3 ${compactRows ? 'min-h-11' : 'min-h-[59px] py-1'}`}>
      <button type="button" role="checkbox" disabled={!change} aria-checked={task.done} aria-label={`Complete ${task.title}`} title={!change ? (task.done ? 'Completed · day closed' : 'Not completed · day closed') : task.done ? 'Mark not completed' : 'Mark completed'} onClick={() => change?.({ ...task, done: !task.done })} className="grid size-11 place-items-center rounded-md enabled:cursor-pointer enabled:hover:bg-hover">
        <span className={`grid size-[18px] place-items-center rounded-[4px] border ${task.done ? 'border-success-mark bg-success-surface text-success' : 'border-control-edge'}`}>{task.done && <Icon name="check" size={13}/>}</span>
      </button>
      <span className={`min-w-0 font-medium wrap-break-word ${compactRows ? 'py-1' : 'py-2'} ${task.done ? 'text-muted' : ''}`}>{task.title}</span>
      <span className="col-start-2 row-start-2 flex items-center gap-1.5 text-sm tabular-nums text-muted @min-[530px]:col-start-auto @min-[530px]:row-start-auto">{duration > 0 && <><Icon name="clock" size={15} className="shrink-0"/><span>{taskRange(task, timeFormat)}</span></>}</span>
      <div className="col-start-2 row-start-3 flex items-center @min-[530px]:col-start-auto @min-[530px]:row-start-auto">
        {duration > 0 && <div className={`flex min-w-0 flex-col items-start gap-0.5 ${compactRows ? '' : 'py-1'}`}>
          <button type="button" disabled={!toggleTimer} onClick={toggleTimer} title={!toggleTimer ? 'Day closed — timer unavailable' : undefined} aria-label={`${toggleTimer && running ? 'Pause' : 'Start'} timer for ${task.title}${toggleTimer ? '' : ' (day closed)'}`} className={`${control} gap-1.5 border border-edge bg-raised px-2! disabled:bg-well disabled:hover:bg-well`}>
            <Icon name={!toggleTimer ? 'lock' : running ? 'pause' : 'play'} size={14}/>{toggleTimer && running ? 'Pause timer' : 'Start timer'}
          </button>
          <span className="px-1 font-mono text-sm tabular-nums text-muted">{formatTime(time)} / {formatTime(duration)}</span>
        </div>}
        {!duration && (scheduledLabel || extraDuration > 0) && (
          extraDuration > 0 && toggleTimer ? <button
            type="button"
            onClick={toggleTimer}
            aria-label={`${running ? 'Pause' : extraFinished ? 'Restart' : 'Start'} timer for ${task.title}`}
            className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap tabular-nums ${compactRows ? 'min-h-8' : 'min-h-9'} ${extraFinished ? 'border-success-edge bg-success-surface text-success' : running ? 'border-ink bg-raised text-ink' : 'border-edge bg-raised text-ink hover:border-muted'}`}
          >
            {!extraFinished && <Icon name={running ? 'pause' : 'play'} size={12}/>}
            <span>{extraPillLabel}</span>
          </button> : <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border border-edge bg-well px-2.5 text-xs font-medium whitespace-nowrap text-muted tabular-nums ${compactRows ? 'min-h-8' : 'min-h-9'}`}>
            {scheduledLabel && !extraDuration && <Icon name="clock" size={12} className="shrink-0"/>}
            <span>{extraPillLabel}</span>
          </span>
        )}
      </div>
      <button aria-label={`${open ? 'Close' : 'Open'} reflection for ${task.title}`} aria-expanded={open} onClick={toggle} className={`${control} col-start-3 row-start-1 size-11 px-0! text-muted @min-[530px]:col-start-auto @min-[530px]:row-start-auto`}><Icon name="down" size={16} className={open ? 'rotate-180' : ''}/></button>
    </div>
    {open && <Reflection task={task} change={change}/>}
  </div>
}

const padTime = (value: number) => String(value).padStart(2, '0')
const clockTime = (value: number) => `${padTime(Math.floor(value / 60))}:${padTime(value % 60)}`
function clockParts(value: number) {
  const hour = Math.floor(value / 60)
  return { hour: hour % 12 || 12, minute: padTime(value % 60), pm: hour >= 12 }
}
function displayClock(value: number, format: Preferences['timeFormat']) {
  if (format === '24') return clockTime(value)
  const { hour, minute, pm } = clockParts(value)
  return `${padTime(hour)}:${minute} ${pm ? 'PM' : 'AM'}`
}
function taskRange(task: Task, format: Preferences['timeFormat']) {
  return task.start && task.end ? `${displayClock(minutes(task.start), format)} – ${displayClock(minutes(task.end), format)}` : 'No time block'
}
const durationPresets = [{ text: '30m', length: 30 }, { text: '45m', length: 45 }, { text: '1h', length: 60 }, { text: '1.5h', length: 90 }]

function TimePicker({ kind, value, start, onChange, onDurationSelect }: { kind: 'start' | 'end'; value: string; start: string; onChange: (value: string) => void; onDurationSelect?: (minutes: number) => void }) {
  const { timeFormat } = useContext(PreferencesContext)
  const twelve = timeFormat === '12'
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(() => clockParts(540))
  const wrap = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const picker = useRef<HTMLDivElement>(null)
  const hourList = useRef<HTMLDivElement>(null)
  const label = kind === 'start' ? 'Start' : 'End'
  const id = `planner-${kind}-time`
  const display = value ? displayClock(minutes(value), timeFormat) : ''
  const ready = /^\d{1,2}$/.test(draft.minute) && Number(draft.minute) < 60
  const option = 'min-h-11 cursor-pointer rounded-md border border-transparent px-1.5 font-medium tabular-nums focus-visible:outline-offset-[-2px]'
  const optionStyle = (active: boolean) => `${option} ${active ? 'bg-ink text-canvas focus-visible:outline-canvas' : 'text-muted hover:bg-hover hover:text-ink'}`

  useEffect(() => {
    if (!open) return
    picker.current?.focus()
    const currentHour = hourList.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
    if (currentHour && hourList.current) hourList.current.scrollTop = Math.max(0, currentHour.offsetTop - 44)
    function outside(e: PointerEvent) {
      if (e.target instanceof Node && !wrap.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  function close() { setOpen(false); trigger.current?.focus() }
  function commit(next: string) { onChange(next); close() }
  function apply() {
    if (ready) commit(clockTime((draft.hour % 12 + (draft.pm ? 12 : 0)) * 60 + Number(draft.minute)))
  }

  return <div ref={wrap} className="grid min-w-0 gap-1.5" onBlur={e => {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false)
  }} onKeyDown={e => { if (open && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() } }}>
    <span id={`${id}-label`} className="text-muted">{label}</span>
    <button ref={trigger} type="button" aria-labelledby={`${id}-label ${id}-value`} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => {
      if (open) return close()
      setDraft(clockParts(value ? minutes(value) : kind === 'end' && start ? Math.min(1380, minutes(start) + 30) : kind === 'start' ? 540 : 570))
      setOpen(true)
    }} className={`${field} flex min-h-11 cursor-pointer items-center justify-between gap-1.5 text-left hover:bg-raised`}>
      <span id={`${id}-value`} className={`tabular-nums ${display ? '' : 'text-muted'}`}>{display || 'Set time'}</span><Icon name="clock" size={15} className="shrink-0 text-muted"/>
    </button>
    {open && <div ref={picker} id={id} role="dialog" aria-label={`Select ${kind} time`} tabIndex={-1} className={`${panel} absolute top-full z-30 mt-2 max-h-[min(28rem,calc(100dvh-2rem))] w-full max-w-[19rem] overflow-y-auto p-3 shadow-key focus:outline-none ${kind === 'start' ? 'left-0' : 'right-0'}`}>
      <div className={`grid gap-2.5 ${twelve ? 'grid-cols-3' : 'grid-cols-2'}`}>
        <div role="group" aria-label="Hour" className="min-w-0">
          <p className="mb-1.5 text-muted">Hour</p>
          <div ref={hourList} className="relative grid max-h-44 overflow-y-auto rounded-md border border-edge bg-well">{Array.from({ length: twelve ? 12 : 24 }, (_, i) => twelve ? i + 1 : i).map(hour => {
            const active = twelve ? draft.hour === hour : draft.hour % 12 + (draft.pm ? 12 : 0) === hour
            return <button key={hour} type="button" aria-pressed={active} className={optionStyle(active)} onClick={() => setDraft(d => twelve ? { ...d, hour } : { ...d, hour: hour % 12 || 12, pm: hour >= 12 })}>{padTime(hour)}</button>
          })}</div>
        </div>
        <div role="group" aria-label="Minute" className="min-w-0">
          <p className="mb-1.5 text-muted">Minute</p>
          <div className="grid max-h-44 overflow-y-auto rounded-md border border-edge bg-well">{['00', '15', '30', '45'].map(minute => <button key={minute} type="button" aria-pressed={draft.minute !== '' && Number(draft.minute) === Number(minute)} className={optionStyle(draft.minute !== '' && Number(draft.minute) === Number(minute))} onClick={() => setDraft(d => ({ ...d, minute }))}>{minute}</button>)}</div>
        </div>
        <div hidden={!twelve} role="group" aria-label="AM or PM" className="min-w-0">
          <p className="mb-1.5 text-muted">Period</p>
          <div className="grid rounded-md border border-edge bg-well">{['AM', 'PM'].map((period, i) => <button type="button" key={period} aria-pressed={draft.pm === Boolean(i)} className={optionStyle(draft.pm === Boolean(i))} onClick={() => setDraft(d => ({ ...d, pm: Boolean(i) }))}>{period}</button>)}</div>
        </div>
      </div>
      <label className="mt-3 flex items-center justify-between gap-2 text-muted">Exact minute <input type="text" inputMode="numeric" maxLength={2} value={draft.minute} aria-invalid={!ready} onChange={e => { const minute = e.target.value.replace(/\D/g, ''); setDraft(d => ({ ...d, minute })) }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); apply() } }} className={`${field} min-h-11 w-20 text-center tabular-nums selection:bg-ink selection:text-canvas`}/></label>
      {!ready && <p className="mt-1 text-muted">Enter a minute from 00 to 59.</p>}
      {kind === 'end' && <div className="mt-3 border-t border-edge pt-2">
        <p className="text-muted">{start ? 'From start time' : onDurationSelect ? 'Standalone duration' : 'Set a start time to use durations'}</p>
        <div role="group" aria-label="End time duration presets" className="mt-1 grid grid-cols-4 gap-1">{durationPresets.map(preset => {
          const end = start ? minutes(start) + preset.length : 0
          const disabled = start ? end > 1380 : !onDurationSelect
          return <button key={preset.text} type="button" className={`${option} border-edge bg-raised hover:border-muted disabled:cursor-not-allowed disabled:bg-well disabled:text-muted`} disabled={disabled} onClick={() => {
            if (start) commit(clockTime(end))
            else if (onDurationSelect) { onDurationSelect(preset.length); close() }
          }}>{preset.text}</button>
        })}</div>
      </div>}
      <div className="mt-3 flex items-center justify-between gap-2"><button type="button" onClick={() => commit('')} className={`${control} text-muted`}>Clear</button><button type="button" disabled={!ready} onClick={apply} className={`${primaryButton} focus-visible:outline-ink! disabled:cursor-not-allowed disabled:bg-raised disabled:text-muted`}>Set time</button></div>
    </div>}
  </div>
}

function FuturePlanner({ tasks, update }: { tasks: Task[]; update: (change: (d: Day) => Day) => void }) {
  const { compactRows, timeFormat } = useContext(PreferencesContext)
  const nameRef = useRef<HTMLInputElement>(null)
  const [editing, setEditing] = useState<Task | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pendingDelete, setPendingDelete] = useState<Task | null>(null)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [futureTimer, setFutureTimer] = useState<{ scheduledTime: string; durationMinutes?: number }>({ scheduledTime: '' })
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const data = new FormData(form)
    const title = String(data.get('title')).trim()
    if (!title) return setError('Enter a task title.')
    if ((start || end) && (!start || !end || minutes(start) >= minutes(end))) return setError('Enter both times, with the end after the start.')
    if (start && (minutes(start) < 360 || minutes(end) > 1380)) return setError(`Choose a time block between ${displayClock(360, timeFormat)} and ${displayClock(1380, timeFormat)}.`)
    const task: Task = {
      id: editing?.id ?? globalThis.crypto.randomUUID(),
      done: editing?.done ?? false,
      title,
      start,
      end,
      scheduledTime: futureTimer.scheduledTime || undefined,
      durationMinutes: futureTimer.durationMinutes,
    }
    update(d => ({ ...d, tasks: editing ? d.tasks.map(t => t.id === task.id ? { ...t, ...task } : t) : [...d.tasks, task] }))
    setEditing(null)
    setStart('')
    setEnd('')
    setFutureTimer({ scheduledTime: '' })
    form.reset()
    setError('')
    setNotice(editing ? 'Changes saved.' : 'Task added to this day.')
  }
  function begin(task: Task | null) {
    setEditing(task)
    setStart(task?.start ?? '')
    setEnd(task?.end ?? '')
    setFutureTimer({ scheduledTime: task?.scheduledTime ?? '', durationMinutes: task?.durationMinutes })
    setError('')
    setNotice('')
    requestAnimationFrame(() => nameRef.current?.focus())
  }
  function removeTask() {
    if (!pendingDelete) return
    update(d => ({ ...d, tasks: d.tasks.filter(task => task.id !== pendingDelete.id) }))
    setPendingDelete(null)
    if (editing?.id === pendingDelete.id) begin(null)
    else requestAnimationFrame(() => nameRef.current?.focus())
    setNotice('Task deleted.')
  }
  return <div className="mt-4">
    <section className={`${panel} min-w-0 p-4 sm:p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">{editing ? 'Edit task' : 'Plan this day'}</h2><button type="button" onClick={() => begin(null)} className={primaryButton}><Icon name="plus" size={16}/> Add Task</button></div>
      <form key={editing?.id ?? 'new'} onSubmit={save} onInput={() => { setError(''); setNotice('') }} className="mt-4 grid gap-3">
        <label className="grid gap-1.5 text-muted">Task title<input name="title" required ref={nameRef} defaultValue={editing?.title} className={`min-h-11 ${field}`} placeholder="e.g. Outline the project"/></label>
        <fieldset><legend className="mb-2 text-muted">Optional time block</legend><div className="relative grid grid-cols-2 gap-3">
          <TimePicker kind="start" value={start} start={start} onChange={value => { setStart(value); setError(''); setNotice('') }}/>
          <TimePicker kind="end" value={end} start={start} onChange={value => { setEnd(value); setError(''); setNotice('') }} onDurationSelect={durationMinutes => { setFutureTimer(old => ({ ...old, durationMinutes })); setEnd(''); setError(''); setNotice('') }}/>
        </div></fieldset>
        {error && <p role="alert">{error}</p>}
        <div className="flex flex-wrap items-center gap-2"><button className={`${control} border border-edge bg-raised`} type="submit">{editing ? 'Save changes' : 'Save task'}</button><TaskTimerPopover align="left" scheduledTime={futureTimer.scheduledTime} durationMinutes={futureTimer.durationMinutes} onApply={next => { setFutureTimer(next); setError(''); setNotice('') }} onClear={() => setFutureTimer({ scheduledTime: '' })}/>{editing && <button className={control} type="button" onClick={() => begin(null)}>Cancel</button>}<span role="status" className="text-muted">{notice}</span></div>
      </form>
      <div className="mt-5 border-t border-edge pt-4">
        <h3 className="font-semibold">Planned tasks <span className="ml-1 text-muted tabular-nums">{tasks.length}</span></h3>
        {tasks.length ? <ul className="mt-2 divide-y divide-edge">{tasks.map(task => {
          const hasBlock = Boolean(task.start && task.end)
          const scheduledLabel = !hasBlock && task.scheduledTime ? displayClock(minutes(task.scheduledTime), timeFormat) : ''
          const durationLabel = !hasBlock && task.durationMinutes ? formatDurationShort(task.durationMinutes) : ''
          const pillLabel = scheduledLabel && durationLabel ? `${scheduledLabel} · ${durationLabel}` : scheduledLabel || durationLabel
          return <li key={task.id} className={`flex items-center justify-between gap-2 ${compactRows ? 'py-0.5' : 'py-1'}`}>
            <div className="min-w-0 flex-1">
              <p className="wrap-break-word">{task.title}</p>
              {hasBlock && <p className="text-muted tabular-nums">{taskRange(task, timeFormat)}</p>}
              {!hasBlock && !pillLabel && <p className="text-muted tabular-nums">{taskRange(task, timeFormat)}</p>}
            </div>
            {pillLabel && <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border border-edge bg-well px-2.5 text-xs font-medium whitespace-nowrap text-muted tabular-nums ${compactRows ? 'min-h-8' : 'min-h-9'}`}>
              {scheduledLabel && !durationLabel && <Icon name="clock" size={12} className="shrink-0"/>}
              <span>{pillLabel}</span>
            </span>}
            <div className="flex shrink-0"><button type="button" className={`${control} size-11 px-0! text-muted`} aria-label={`Edit ${task.title}`} onClick={() => begin(task)}><Icon name="edit" size={16}/></button><button type="button" className={`${control} size-11 px-0! text-muted`} aria-label={`Delete ${task.title}`} onClick={() => setPendingDelete(task)}><Icon name="trash" size={16}/></button></div>
          </li>
        })}</ul> : <p className="mt-2 text-muted">No tasks planned yet.</p>}
      </div>
    </section>
    {pendingDelete && <Dialog title="Delete task?" close={() => setPendingDelete(null)}>
      <p className="text-muted wrap-break-word">“{pendingDelete.title}” will be removed from this day’s plan and calendar.</p>
      <div className="mt-4 flex flex-wrap justify-end gap-2"><button type="button" autoFocus className={`${control} border border-edge`} onClick={() => setPendingDelete(null)}>Cancel</button><button type="button" className={primaryButton} onClick={removeTask}>Delete task</button></div>
    </Dialog>}
  </div>
}

function Dialog({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    const opener = document.activeElement
    dialog?.showModal()
    return () => { dialog?.close(); if (opener instanceof HTMLElement) opener.focus() }
  }, [])
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={e => { e.preventDefault(); close() }} className={`${panel} fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto p-5 text-ink backdrop:bg-scrim`}>
    <div className="mb-4 flex items-center justify-between"><h2 id="dialog-title" className="text-lg font-semibold">{title}</h2><button type="button" className={`${control} size-11 px-0! text-muted`} aria-label="Close dialog" onClick={close}><Icon name="close"/></button></div>
    {children}
  </dialog>
}

function emptySnapshot(): Snapshot {
  return {
    version: 1, profile: null, preferences: defaultPreferences, seeded: false, days: {}, times: {}, walkthrough: [], journal: {},
    goals: { Yearly: [], Monthly: [], Weekly: [] },
    quote: '',
    distractions: [], practices: [[], [], []],
  }
}
function initialSnapshot(): Snapshot {
  const stored = readWorkspace()
  if (stored) return stored
  let profile: Profile | null = null
  try {
    profile = parseProfile(JSON.parse(readLocal(legacyKeys[0]) ?? 'null'))
  } catch { /* Ignore malformed legacy profile data. */ }
  return { ...emptySnapshot(), profile, preferences: { ...defaultPreferences, startup: readLocal(legacyKeys[1]) !== 'false' },
    walkthrough: (readLocal(legacyKeys[2]) ?? '').split(',').filter(Boolean) }
}

function SplashScreen({ fading, status }: { fading: boolean; status: string }) {
  const [progress, setProgress] = useState(18)
  useEffect(() => {
    const t1 = window.setTimeout(() => setProgress(68), 120)
    const t2 = window.setTimeout(() => setProgress(100), 750)
    return () => { window.clearTimeout(t1); window.clearTimeout(t2) }
  }, [])
  return <main aria-label="Loading Dainikī" className={`flex h-screen w-full flex-col items-center justify-center overflow-hidden bg-[#0f0f10] px-6 text-zinc-100 transition-opacity duration-300 ${fading ? 'pointer-events-none opacity-0' : 'opacity-100'}`}>
    <img src="./logo.png" alt="Dainikī" className="size-16 rounded-2xl object-cover"/>
    <h1 className="mt-4 text-2xl font-semibold tracking-tight text-zinc-100">{appName}</h1>
    <p className="mt-1 text-sm text-zinc-400">{appSubtitle}</p>
    <p role="status" className="mt-7 text-xs text-zinc-400">{status}</p>
    <div className="mt-2 h-1 w-72 overflow-hidden rounded-full bg-zinc-800 sm:w-80">
      <div className="h-full rounded-full bg-[#d6b26e] transition-[width] duration-700 ease-out" style={{ width: `${progress}%` }}/>
    </div>
  </main>
}

function ProfileSetup({ save }: { save: (profile: Profile) => void }) {
  const nameRef = useRef<HTMLInputElement>(null)
  const ageRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<'name' | 'age' | null>(null)
  const inputClass = 'min-h-11 w-full rounded-md border border-zinc-700/80 bg-[#161619] px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-400 focus:ring-0 focus:outline-none'
  useEffect(() => {
    nameRef.current?.focus()
  }, [])

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const name = nameRef.current?.value.trim() ?? ''
    const age = ageRef.current?.valueAsNumber ?? NaN
    if (!name) { setError('name'); nameRef.current?.focus(); return }
    if (!validAge(age)) { setError('age'); ageRef.current?.focus(); return }
    save({ name, age })
  }

  return <main className="grid h-screen w-full grid-cols-1 overflow-hidden bg-[#0f0f10] text-zinc-100 md:grid-cols-2">
    <section aria-labelledby="profile-heading" aria-describedby="profile-details" className="flex min-h-0 flex-col justify-center px-8 py-8 sm:px-14 lg:px-20">
      <div className="mx-auto w-full max-w-[380px]">
        <div className="mb-6 flex items-center gap-2.5 md:hidden">
          <img src="./logo.png" alt="Dainikī" className="size-8 shrink-0 rounded-lg object-cover"/>
          <span className="text-base font-semibold tracking-tight text-zinc-100">{appName}</span>
        </div>
        <h1 id="profile-heading" className="text-[26px] leading-tight font-semibold tracking-tight text-zinc-100">Set up your workspace</h1>
        <p id="profile-details" className="mt-2 text-sm text-zinc-400">Saved locally on this device. No account needed.</p>
        <form onSubmit={submit} onInput={() => setError(null)} className="mt-6 grid gap-4" noValidate>
          <label className="grid gap-1.5 text-sm font-medium text-zinc-300">Name
            <input ref={nameRef} autoFocus required maxLength={48} autoComplete="given-name" aria-invalid={error === 'name'} aria-describedby={error === 'name' ? 'profile-error' : undefined} placeholder="e.g., Alex" className={inputClass}/>
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-zinc-300">Age
            <input ref={ageRef} type="number" inputMode="numeric" required min={1} max={150} step={1} aria-invalid={error === 'age'} aria-describedby={error === 'age' ? 'profile-error' : undefined} placeholder="e.g., 21" className={inputClass}/>
          </label>
          {error && <p id="profile-error" role="alert" className="text-sm text-zinc-300">{error === 'name' ? 'Enter your name to continue.' : 'Enter a whole-number age from 1 to 150.'}</p>}
          <button type="submit" className="mt-2 inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-zinc-100 px-4 text-sm font-medium text-zinc-950 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-100">Continue <Icon name="forward" size={16}/></button>
        </form>
      </div>
    </section>
    <aside aria-hidden="true" className="hidden min-h-0 flex-col items-center justify-center border-l border-zinc-800/70 bg-[#141416] px-10 md:flex">
      <img src="./logo.png" alt="" className="h-48 w-48 rounded-3xl object-contain lg:h-56 lg:w-56"/>
      <p className="mt-6 text-4xl font-semibold tracking-tight text-zinc-100 lg:text-5xl">{appName}</p>
      <p className="mt-2 text-sm text-zinc-400">{appSubtitle}</p>
    </aside>
  </main>
}

const walkthroughs = [
  { id: 'basics', icon: 'logo', title: `Get started with ${appName}`, description: 'Learn how locked history and future-only planning work.', steps: ['Review a past log. Closed days are read-only.', 'Open a future day to add or edit its plan.'] },
  { id: 'rhythm', icon: 'clock', title: 'Build your daily rhythm', description: 'Time-block tomorrow and review your weekly habits.', steps: ['Give one task tomorrow a start and end time.', 'Review this week’s habit streaks in Growth & Habits.'] },
  { id: 'profile', icon: 'user', title: 'Personalize your workspace', description: 'Update your profile and preferences.', steps: ['Review your name and age.', 'Choose whether Welcome opens on startup.'] },
] as const
const checkboxClass = 'size-4 shrink-0 cursor-pointer accent-ink'
const welcomeLink = `${control} min-h-9! w-full justify-start! px-2.5 py-1.5! text-left text-ink hover:bg-raised`
type WelcomeAction = { icon: IconName; label: string; run: () => void }

function WelcomePage({ profile, current, days, getDay, recent, openRecent, actions, startup, setStartup, openSettings, steps, toggleStep }: {
  profile: Profile | null; current: Date; days: Record<string, Day>; getDay: (date: Date) => Day; recent: RecentDestination[]; openRecent: (destination: RecentDestination) => void; actions: WelcomeAction[]; startup: boolean; setStartup: (enabled: boolean) => void; openSettings: () => void; steps: string[]; toggleStep: (id: string) => void
}) {
  const [expanded, setExpanded] = useState<string | null>(null)
  const savedLogDates: RecentDestination[] = Object.entries(days)
    .filter(([, dayData]) => dayData.tasks.length > 0)
    .map(([dateStr]) => dateStr)
    .sort((a, b) => b.localeCompare(a))
    .map(dateStr => {
      const [y, m, d] = dateStr.split('-').map(Number)
      return { page: 'Today' as const, date: new Date(y, m - 1, d) }
    })
  const defaults: RecentDestination[] = [
    { page: 'Today', date: current },
    { page: 'Growth & Habits' },
  ]
  const destinations = [...recent, ...savedLogDates, ...defaults].filter((item, i, all) => all.findIndex(other => destinationKey(other) === destinationKey(item)) === i).slice(0, 5)
  return <section id="welcome-view" aria-labelledby="welcome-title" className="mx-auto flex h-full min-h-0 w-full max-w-5xl flex-col overflow-hidden px-4 sm:px-8 lg:px-12">
    <div className="flex min-h-0 flex-1 flex-col justify-center overflow-hidden py-2">
      <div className="mb-4 shrink-0 border-b border-edge pb-4">
        <div className="flex items-center gap-4">
          <img src="./logo.png" alt="Dainikī" className="h-14 w-14 shrink-0 rounded-2xl object-contain lg:h-16 lg:w-16"/>
          <div>
            <h1 id="welcome-title" className="text-[clamp(1.85rem,4.5cqi,3.15rem)] leading-none font-semibold tracking-[-0.055em] text-strong">{appName}</h1>
            <p className="mt-1.5 text-base text-muted">{appSubtitle}</p>
          </div>
        </div>
        {profile && <p className="mt-3 font-medium wrap-anywhere">{`Welcome back, ${profile.name}`}</p>}
      </div>
      <div className="grid min-h-0 items-start gap-x-10 gap-y-4 overflow-hidden @min-[600px]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-x-16">
        <div className="grid min-h-0 min-w-0 gap-3.5">
          <section aria-labelledby="welcome-start">
            <h2 id="welcome-start" className="mb-1.5 text-lg font-semibold tracking-tight">Start</h2>
            <ul className="grid">{actions.map(({ icon, label, run }) => <li key={label}><button type="button" onClick={run} className={welcomeLink}><Icon name={icon} size={16} className="shrink-0 text-muted"/>{label}</button></li>)}</ul>
          </section>
          <section aria-labelledby="welcome-recent">
            <h2 id="welcome-recent" className="mb-1.5 text-lg font-semibold tracking-tight">Recent</h2>
            <ul className="grid">{destinations.map(destination => {
              const date = destination.page === 'Today' ? destination.date : null
              const offset = date ? stamp(date) - stamp(current) : 0
              const tasks = date ? getDay(date).tasks : []
              const label = date ? `${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · ${offset > 0 ? 'Planned' : offset < 0 ? 'Past Log' : 'Today'}` : destination.page
              const count = offset > 0 ? `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}` : `${tasks.filter(task => task.done).length}/${tasks.length} tasks`
              const icon = date ? 'clock' : (nav.find(item => item.name === destination.page)?.icon ?? 'list')
              return <li key={destinationKey(destination)} className="border-b border-edge last:border-b-0"><button type="button" onClick={() => openRecent(destination)} className={welcomeLink}>
                <Icon name={icon} size={15} className="shrink-0 text-muted"/><span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5"><span>{label}</span>{date && <span className="text-muted tabular-nums">{count}</span>}</span>
              </button></li>
            })}</ul>
          </section>
        </div>
        <section aria-labelledby="welcome-walkthroughs" className="flex max-h-full min-h-0 min-w-0 flex-col overflow-hidden">
          <h2 id="welcome-walkthroughs" className="mb-2 shrink-0 text-lg font-semibold tracking-tight">Walkthroughs</h2>
          <div className="grid min-h-0 gap-2.5 overflow-y-auto">{walkthroughs.map(({ id, icon, title, description, steps: guideSteps }) => {
            const count = guideSteps.filter((_, i) => steps.includes(`${id}-${i}`)).length
            const progress = count / guideSteps.length * 100
            const open = expanded === id
            return <div key={id} className={panel}>
              <button type="button" onClick={() => setExpanded(open ? null : id)} aria-expanded={open} aria-controls={`walkthrough-${id}`} className="grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 rounded-md p-3 text-left hover:bg-raised focus-visible:outline-offset-[-2px]">
                <span className={iconTile}><Icon name={icon} size={17}/></span>
                <span className="min-w-0"><span className="block leading-snug font-semibold">{title}</span><span className="mt-0.5 block leading-snug text-muted wrap-anywhere">{id === 'profile' && profile ? `Update your profile (${profile.name}, Age ${profile.age}) and preferences.` : description}</span></span>
                <Icon name="down" size={15} className={`mt-0.5 text-muted ${open ? 'rotate-180' : ''}`}/>
              </button>
              <div id={`walkthrough-${id}`} hidden={!open} className="mx-3 border-t border-edge pt-1">
                {guideSteps.map((text, i) => {
                  const step = `${id}-${i}`
                  return <label key={step} className="flex min-h-9 cursor-pointer items-center gap-2.5 py-0.5 text-muted"><input type="checkbox" checked={steps.includes(step)} onChange={() => toggleStep(step)} className={checkboxClass}/>{text}</label>
                })}
              </div>
              <div className="mx-3 mt-0.5 mb-3 h-1 overflow-hidden rounded-full bg-track" role="progressbar" aria-label={`${title} progress`} aria-valuenow={progress} aria-valuetext={`${count} of ${guideSteps.length} steps complete`}><div className="h-full rounded-full bg-muted" style={{ width: `${progress}%` }}/></div>
              {id === 'profile' && <div className="border-t border-edge px-2"><button type="button" onClick={openSettings} className={`${control} min-h-9! py-1! text-muted hover:text-ink`}><Icon name="gear" size={15}/> Open Settings <Icon name="right" size={14}/></button></div>}
            </div>
          })}</div>
        </section>
      </div>
    </div>
    <footer className="flex shrink-0 justify-center border-t border-edge py-2">
      <label className="flex min-h-8 cursor-pointer items-center gap-2 text-muted"><input type="checkbox" className={checkboxClass} checked={startup} onChange={e => setStartup(e.target.checked)}/> Show welcome page on startup</label>
    </footer>
  </section>
}

type JournalFilter = JournalCategory | 'all'
const journalFilters = [{ id: 'all', label: 'All' }, ...journalCategories] as const

function JournalSegments({ value, onChange, includeAll = false }: { value: JournalFilter; onChange: (value: JournalFilter) => void; includeAll?: boolean }) {
  const name = useId()
  return <fieldset className={`${well} flex min-w-0 max-w-full flex-wrap gap-0.5 p-0.5`}>
    <legend className="sr-only">{includeAll ? 'Filter entries by category' : 'Entry category'}</legend>
    {(includeAll ? journalFilters : journalCategories).map(option => <label key={option.id} className="relative min-w-0 flex-auto cursor-pointer">
      <input className="peer sr-only" type="radio" name={name} checked={value === option.id} onChange={() => onChange(option.id)}/>
      <span className={`flex min-h-11 items-center justify-center rounded-md border px-2.5 text-center font-medium peer-focus-visible:outline-2 peer-focus-visible:outline-offset-[-2px] peer-focus-visible:outline-focus ${value === option.id ? 'border-edge bg-raised text-ink' : 'border-transparent text-muted hover:bg-hover hover:text-ink'}`}>{option.label}</span>
    </label>)}
  </fieldset>
}

function JournalRows({ entries, edit, remove }: { entries: JournalEntry[]; edit?: (entry: JournalEntry) => void; remove?: (id: string) => void }) {
  const { timeFormat } = useContext(PreferencesContext)
  return <ul className="divide-y divide-edge">
    {[...entries].sort((a, b) => b.createdAt - a.createdAt).map(entry => {
      const date = new Date(entry.createdAt)
      const tag = journalCategories.find(category => category.id === entry.category)?.tag
      const clock = displayClock(date.getHours() * 60 + date.getMinutes(), timeFormat)
      return <li key={entry.id} className="flex items-start gap-2 px-3 py-3">
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-edge bg-panel px-1.5 py-0.5 text-xs font-medium text-muted">{tag}</span>
            <time dateTime={date.toISOString()} className="text-sm text-muted tabular-nums">{clock}</time>
          </div>
          <p className="leading-relaxed wrap-anywhere whitespace-pre-wrap">{entry.text}</p>
        </div>
        {(edit || remove) && <div className="-my-1 flex shrink-0">
          {edit && <button type="button" onClick={() => edit(entry)} aria-label={`Edit ${tag?.toLowerCase()} entry at ${clock}`} title="Edit entry" className={`${control} size-11 px-0! text-muted hover:text-ink`}><Icon name="edit" size={16}/></button>}
          {remove && <button type="button" onClick={() => remove(entry.id)} aria-label={`Delete ${tag?.toLowerCase()} entry at ${clock}`} title="Delete entry" className={`${control} size-11 px-0! text-muted hover:text-danger`}><Icon name="trash" size={16}/></button>}
        </div>}
      </li>
    })}
  </ul>
}

function DailyJournal({ entries, readOnly, add, edit, remove }: { entries: JournalEntry[]; readOnly: boolean; add: (category: JournalCategory, text: string) => boolean; edit: (id: string, category: JournalCategory, text: string) => boolean; remove: (id: string) => boolean }) {
  const [category, setCategory] = useState<JournalCategory>('activity')
  const [draft, setDraft] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const composer = useRef<HTMLTextAreaElement>(null)
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!draft.trim()) return
    const ok = editingId ? edit(editingId, category, draft) : add(category, draft)
    if (!ok) { setStatus('This day is closed.'); return }
    setDraft('')
    setStatus(editingId ? 'Entry updated.' : 'Entry added.')
    setEditingId(null)
    composer.current?.focus()
  }
  function startEdit(entry: JournalEntry) {
    setEditingId(entry.id)
    setCategory(entry.category)
    setDraft(entry.text)
    composer.current?.focus()
  }
  function cancelEdit() {
    setEditingId(null)
    setDraft('')
    composer.current?.focus()
  }
  function deleteEntry(id: string) {
    if (!remove(id)) { setStatus('This day is closed.'); return }
    if (editingId === id) { setEditingId(null); setDraft('') }
    setStatus('Entry deleted.')
    composer.current?.focus()
  }
  return <section aria-labelledby="daily-journal-heading" className={`${panel} flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden p-3.5 sm:p-4`}>
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
      <h2 id="daily-journal-heading" className="flex items-center gap-2 text-lg font-semibold tracking-tight"><Icon name="note" className="text-muted"/>Daily Journal</h2>
      {readOnly ? <span className={`${well} inline-flex items-center gap-1.5 px-2 py-1.5 text-muted`}><Icon name="lock" size={15}/> Day closed</span>
        : <JournalSegments value={category} onChange={value => { if (value !== 'all') setCategory(value) }}/>}
    </div>
    {!readOnly && <form onSubmit={submit} className="mt-2.5 grid shrink-0 gap-2">
      <textarea ref={composer} className={`${field} min-h-16`} aria-label="Journal entry" rows={2} value={draft} maxLength={journalEntryLimit} onChange={e => setDraft(e.target.value)} placeholder={journalCategories.find(item => item.id === category)?.prompt}/>
      <div className="flex justify-end gap-2">
        {editingId && <button type="button" onClick={cancelEdit} className={`${control} border border-edge`}>Cancel</button>}
        <button type="submit" disabled={!draft.trim()} className={`${primaryButton} disabled:cursor-not-allowed disabled:border-edge! disabled:bg-raised! disabled:text-muted!`}><Icon name={editingId ? 'check' : 'plus'} size={16}/> {editingId ? 'Save changes' : 'Add entry'}</button>
      </div>
    </form>}
    <p role="status" className="sr-only">{status}</p>
    {entries.length ? <div className={`${well} mt-2.5 min-h-0 flex-1 overflow-y-auto`}><JournalRows entries={entries} edit={readOnly ? undefined : startEdit} remove={readOnly ? undefined : deleteEntry}/></div>
      : <p className="mt-2.5 shrink-0 text-muted">{readOnly ? 'No journal entries were saved for this day.' : 'No entries yet today.'}</p>}
  </section>
}

function JournalFeed({ journal, through }: { journal: Journal; through: string }) {
  const [filter, setFilter] = useState<JournalFilter>('all')
  const days = Object.entries(journal)
    .filter(([date]) => date <= through)
    .map(([date, entries]) => ({ date, entries: filter === 'all' ? entries : entries.filter(entry => entry.category === filter) }))
    .filter(day => day.entries.length > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
  return <div className="mx-auto max-w-[850px]">
    <Heading tag="Reflections" title="Journal" description="Read back your entries from today and earlier, newest first."/>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <JournalSegments value={filter} onChange={setFilter} includeAll/>
      <span className="inline-flex items-center gap-1.5 text-muted"><Icon name="lock" size={15}/> Read-only feed</span>
    </div>
    {days.length ? <div className="grid gap-3">{days.map(({ date, entries }) => <section key={date} aria-labelledby={`journal-${date}`} className={`${panel} min-w-0`}>
      <h2 id={`journal-${date}`} className="border-b border-edge px-3 py-3 text-base font-semibold"><time dateTime={date}>{new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { dateStyle: 'full' })}</time>{date === through && <span className="ml-2 text-sm font-medium text-muted">· Today</span>}</h2>
      <JournalRows entries={entries}/>
    </section>)}</div> : <p className={`${panel} p-5 text-muted`}>{filter === 'all' ? 'No entries saved yet. Add your first entry from Today’s log.' : 'No saved entries match this category.'}</p>}
  </div>
}

export default function App() {
  const [initial] = useState(initialSnapshot)
  const [hydrated, setHydrated] = useState(() => !window.dainikiAPI)
  const [splashPhase, setSplashPhase] = useState<'loading' | 'fading' | 'done'>('loading')
  const [splashStatus, setSplashStatus] = useState('Loading workspace…')
  const [systemTheme, setSystemTheme] = useState<'dark' | 'light' | null>(null)
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({ state: 'idle' })
  const [updateDismissed, setUpdateDismissed] = useState(false)
  const [profile, setProfile] = useState(initial.profile)
  const [preferences, setPreferences] = useState(initial.preferences)
  const [walkthrough, setWalkthrough] = useState(initial.walkthrough)
  const [seeded, setSeeded] = useState(initial.seeded)
  const [storageFailed, setStorageFailed] = useState(false)
  const [recent, setRecent] = useState<RecentDestination[]>([])
  const workspace = useRef<HTMLElement>(null)
  const topBar = useRef<HTMLElement>(null)
  const [page, setPage] = useState<Page>(() => preferences.startup || !profile ? 'Welcome' : preferences.landing)
  const [selected, setSelected] = useState(() => page === 'Calendar' ? new Date() : accountabilityDate(new Date(), preferences.cutoff))
  const [days, setDays] = useState(initial.days)
  const [journal, setJournal] = useState(initial.journal)
  const [drawer, setDrawer] = useState('')
  const [addingTask, setAddingTask] = useState(false)
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [newTaskTimer, setNewTaskTimer] = useState<{ scheduledTime: string; durationMinutes?: number }>({ scheduledTime: '' })
  const [period, setPeriod] = useState<Period>('Yearly')
  const [goals, setGoals] = useState(initial.goals)
  const [quote, setQuote] = useState(initial.quote)
  const [distractions, setDistractions] = useState(initial.distractions)
  const [practices, setPractices] = useState(initial.practices)
  const [modal, setModal] = useState<'quote' | 'distraction' | 'goal' | 'practice' | null>(null)
  const [distractionIndex, setDistractionIndex] = useState<number | null>(null)
  const [practiceGroup, setPracticeGroup] = useState(0)
  const [editingPractice, setEditingPractice] = useState<{ group: number; id: string; draft: string } | null>(null)
  const [error, setError] = useState('')
  const [timer, setTimer] = useState<{ key: string; since: number; limit: number } | null>(() => {
    const saved = initial.activeTimer
    if (!saved) return null
    const nowMs = Date.now()
    const total = saved.elapsedSeconds + timerSeconds(saved.startedAt, nowMs, initial.preferences.cutoff)
    if (total >= saved.limit || nowMs >= nextCutoff(saved.startedAt, initial.preferences.cutoff)) return null
    return { key: saved.key, since: saved.startedAt, limit: saved.limit }
  })
  const [times, setTimes] = useState(() => {
    const saved = initial.activeTimer
    if (!saved) return initial.times
    const nowMs = Date.now()
    const total = saved.elapsedSeconds + timerSeconds(saved.startedAt, nowMs, initial.preferences.cutoff)
    if (total >= saved.limit || nowMs >= nextCutoff(saved.startedAt, initial.preferences.cutoff)) {
      return { ...initial.times, [saved.key]: Math.min(total, saved.limit) }
    }
    return { ...initial.times, [saved.key]: saved.elapsedSeconds }
  })
  const [now, setNow] = useState(Date.now)
  const key = dayKey(selected)
  const getDay = (d: Date) => days[dayKey(d)] ?? { tasks: [], rating: 0 }
  const day = getDay(selected)
  const completed = day.tasks.filter(t => t.done).length
  const completion = day.tasks.length ? Math.round(completed * 100 / day.tasks.length) : 0
  const periodGoals = goals[period]
  const finishedGoals = periodGoals.filter(goal => goal.progress === 100).length
  const currentDate = new Date(now)
  const openDate = accountabilityDate(currentDate, preferences.cutoff)
  const liveDateKey = getTodayKey(preferences.cutoff, currentDate)
  const practiceWeek = weekDays(openDate, preferences.weekStart)
  const phase = getDatePhase(key, liveDateKey)
  const future = phase === 'future'
  const past = phase === 'past'
  const breadcrumbLabel = page === 'Today' && (past || future)
    ? `${future ? 'Schedule Ahead · ' : ''}${selected.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
    : page
  const activeTimer = useMemo<ActiveTimer | null>(() => (
    timer ? { key: timer.key, startedAt: timer.since, elapsedSeconds: times[timer.key] ?? 0, limit: timer.limit } : null
  ), [timer, times])
  const snapshot = useMemo<Snapshot>(() => ({ version: 1, profile, preferences, seeded, days, goals, quote, distractions, practices, times, activeTimer, walkthrough, journal }),
    [profile, preferences, seeded, days, goals, quote, distractions, practices, times, activeTimer, walkthrough, journal])
  const latestSnapshotRef = useRef(snapshot)
  const hydratedRef = useRef(hydrated)
  latestSnapshotRef.current = snapshot
  hydratedRef.current = hydrated
  useEffect(() => {
    const api = window.dainikiAPI
    if (!api) return
    let active = true
    void api.getSystemTheme().then(theme => { if (active) setSystemTheme(theme) })
    const unsubscribe = api.onSystemThemeChange(theme => setSystemTheme(theme))
    return () => { active = false; unsubscribe() }
  }, [])
  useEffect(() => {
    const api = window.dainikiAPI
    if (!api) return
    let active = true
    void api.getUpdateStatus().then(status => { if (active && status) setUpdateStatus(status) })
    const unsubscribe = api.onUpdateStatus(status => {
      if (!active) return
      setUpdateStatus(status)
      if (status.state === 'downloaded' || status.state === 'downloading') {
        setUpdateDismissed(false)
      }
    })
    return () => { active = false; unsubscribe() }
  }, [])
  useEffect(() => {
    if (!hydrated) return
    void window.dainikiAPI?.setAutoDownloadUpdates(Boolean(preferences.autoDownloadUpdates))
  }, [hydrated, preferences.autoDownloadUpdates])
  useEffect(() => {
    const api = window.dainikiAPI
    if (!api) return
    let active = true
    void api.loadData().then(raw => {
      if (!active) return
      if (raw) {
        const parsed = parseSnapshot(JSON.stringify(raw))
        if (parsed) {
          restoreState(parsed)
          const nextPage: Page = parsed.preferences.startup || !parsed.profile ? 'Welcome' : parsed.preferences.landing
          setPage(nextPage)
          setSelected(nextPage === 'Calendar' ? new Date() : accountabilityDate(new Date(), parsed.preferences.cutoff))
        }
      }
      setHydrated(true)
    }).catch(() => {
      if (active) setHydrated(true)
    })
    return () => { active = false }
  }, [])
  function persistSnapshotNow(data: Snapshot) {
    const ok = writeWorkspace(data)
    if (window.dainikiAPI) {
      void window.dainikiAPI.saveData(data).then(() => setStorageFailed(false)).catch(() => setStorageFailed(true))
    } else {
      setStorageFailed(!ok)
    }
  }
  useEffect(() => {
    if (!hydrated || !snapshot.profile) return
    const saveTimer = window.setTimeout(() => persistSnapshotNow(snapshot), 300)
    return () => window.clearTimeout(saveTimer)
  }, [hydrated, snapshot])
  useEffect(() => {
    const flushOnClose = () => {
      if (!hydratedRef.current || !latestSnapshotRef.current.profile) return
      writeWorkspace(latestSnapshotRef.current)
      window.dainikiAPI?.saveDataSync(latestSnapshotRef.current)
    }
    window.addEventListener('beforeunload', flushOnClose)
    return () => window.removeEventListener('beforeunload', flushOnClose)
  }, [])
  useLayoutEffect(() => {
    Object.assign(document.documentElement.dataset, { workspaceTheme: preferences.theme, workspaceFont: preferences.font, workspaceScale: preferences.scale })
    document.documentElement.style.colorScheme = preferences.theme === 'system' && systemTheme ? systemTheme : ''
  }, [preferences.theme, preferences.font, preferences.scale, systemTheme])
  function changePreference<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    setPreferences(old => ({ ...old, [key]: value }))
    setNow(Date.now())
  }

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), timer ? 250 : 30000)
    return () => window.clearInterval(interval)
  }, [timer])
  const elapsed = (id: string) => (times[id] ?? 0) + (timer?.key === id ? timerSeconds(timer.since, now, preferences.cutoff) : 0)
  function toggleTimer(id: string, limit: number) {
    const instant = Date.now()
    if (getDatePhase(key, getTodayKey(preferences.cutoff, new Date(instant))) !== 'today') return
    const previous = timer ? Math.min(timer.limit, (times[timer.key] ?? 0) + timerSeconds(timer.since, instant, preferences.cutoff)) : 0
    const restart = timer?.key === id ? previous >= limit : (times[id] ?? 0) >= limit
    setTimes(old => ({ ...old, ...(timer ? { [timer.key]: previous } : {}), ...(restart ? { [id]: 0 } : {}) }))
    setNow(instant)
    setTimer(timer?.key === id && !restart ? null : { key: id, since: instant, limit })
  }
  useEffect(() => {
    if (!timer) return
    const total = (times[timer.key] ?? 0) + timerSeconds(timer.since, now, preferences.cutoff)
    if (total < timer.limit && now < nextCutoff(timer.since, preferences.cutoff)) return
    setTimes(old => ({ ...old, [timer.key]: Math.min(total, timer.limit) }))
    setTimer(null)
  }, [now, timer, times, preferences.cutoff])

  function visit(destination: RecentDestination) {
    setPage(destination.page)
    setRecent(old => [destination, ...old.filter(item => destinationKey(item) !== destinationKey(destination))].slice(0, 5))
  }
  function choose(d: Date, view: 'Today' | 'Calendar' = 'Today') {
    setNow(Date.now()); setSelected(new Date(d)); setDrawer(''); setAddingTask(false); setNewTaskTitle(''); setNewTaskTimer({ scheduledTime: '' })
    visit(view === 'Today' ? { page: view, date: d } : { page: view })
  }
  function openWorkspace(view: WorkspacePage) {
    if (view === 'Today') choose(accountabilityDate(new Date(), preferences.cutoff))
    else visit({ page: view })
    if (view === 'Settings' || view === 'Journal') focusWorkspace()
  }
  function focusWorkspace() {
    requestAnimationFrame(() => {
      workspace.current?.focus({ preventScroll: true })
      topBar.current?.scrollIntoView({ block: 'start' })
    })
  }
  function openWelcome() {
    setPage('Welcome')
    focusWorkspace()
  }
  function updateDay(mode: 'plan' | 'execute', change: (d: Day) => Day) {
    const currentPhase = getDatePhase(key, getTodayKey(preferences.cutoff))
    if (mode === 'plan' ? currentPhase !== 'future' : currentPhase !== 'today') return
    setDays(old => ({ ...old, [key]: change(old[key] ?? { tasks: [], rating: 0 }) }))
  }
  function updateJournal(change: (entries: JournalEntry[], at: number) => JournalEntry[]) {
    const instant = new Date()
    setNow(instant.getTime())
    if (page !== 'Today' || getTodayKey(preferences.cutoff, instant) !== key) return false
    setJournal(old => ({ ...old, [key]: change(old[key] ?? [], instant.getTime()) }))
    return true
  }
  function addJournalEntry(category: JournalCategory, draft: string) {
    const text = draft.trim()
    if (!text || text.length > journalEntryLimit) return false
    const id = globalThis.crypto.randomUUID()
    return updateJournal((entries, createdAt) => [...entries, { id, category, text, createdAt }])
  }
  function editJournalEntry(id: string, category: JournalCategory, draft: string) {
    const text = draft.trim()
    if (!text || text.length > journalEntryLimit) return false
    return updateJournal(entries => entries.map(entry => entry.id === id ? { ...entry, category, text } : entry))
  }
  function deleteJournalEntry(id: string) {
    return updateJournal(entries => entries.filter(entry => entry.id !== id))
  }
  function openModal(value: NonNullable<typeof modal>) { setError(''); setModal(value) }
  function openDistraction(index: number | null) { setDistractionIndex(index); openModal('distraction') }
  function logPractice(group: number, id: string, delta: 1 | -1 = 1, expectedDate?: string) {
    const date = dayKey(accountabilityDate(new Date(), preferences.cutoff))
    if (expectedDate && date !== expectedDate) return
    setPractices(old => old.map((items, i) => i === group ? items.map(item => {
      if (item.id !== id) return item
      const count = item.logs[date] ?? 0
      return { ...item, logs: { ...item.logs, [date]: group === 2 ? Number(!count) : Math.max(0, count + delta) } }
    }) : items))
  }
  function renamePractice(group: number, id: string, draft: string) {
    const name = draft.trim()
    setEditingPractice(null)
    if (!name) return
    setPractices(old => old.map((items, i) => i === group ? items.map(item => item.id === id ? { ...item, name } : item) : items))
  }
  function deletePractice(group: number, id: string) {
    const nextPractices = practices.map((items, i) => i === group ? items.filter(item => item.id !== id) : items)
    setPractices(nextPractices)
    if (editingPractice?.group === group && editingPractice.id === id) setEditingPractice(null)
    if (hydrated && snapshot.profile) persistSnapshotNow({ ...snapshot, practices: nextPractices })
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const values = new FormData(e.currentTarget)
    const text = (name: string) => String(values.get(name) ?? '').trim()
    if (modal === 'quote') {
      setQuote(text('quote'))
    } else if (modal === 'goal') {
      if (!text('title')) return setError('Enter a goal title.')
      const goal = { title: text('title'), detail: text('detail'), progress: 0 }
      setGoals(old => ({ ...old, [period]: [...old[period], goal] }))
    } else if (modal === 'practice') {
      if (!text('name')) return setError('Enter a name.')
      const item: PracticeItem = { id: globalThis.crypto.randomUUID(), name: text('name'), logs: {} }
      setPractices(old => old.map((items, i) => i === practiceGroup ? [...items, item] : items))
    } else if (modal === 'distraction') {
      if (!text('name') || !text('trigger') || !text('reduce')) return setError('Fill in all three distraction fields.')
      const item = { name: text('name'), trigger: text('trigger'), reduce: text('reduce') }
      setDistractions(old => distractionIndex === null ? [...old, item] : old.map((d, i) => i === distractionIndex ? item : d))
    }
    setModal(null)
  }
  function updateGoal(index: number, change: (goal: Goal) => Goal) {
    setGoals(old => ({ ...old, [period]: old[period].map((goal, i) => i === index ? change(goal) : goal) }))
  }

  function saveProfile(next: Profile) {
    setProfile(next)
    if (!profile) openWelcome()
  }
  function restoreState(next: Snapshot) {
    const nowMs = Date.now()
    const saved = next.activeTimer
    let nextTimer: { key: string; since: number; limit: number } | null = null
    let nextTimes = next.times
    if (saved) {
      const total = saved.elapsedSeconds + timerSeconds(saved.startedAt, nowMs, next.preferences.cutoff)
      if (total >= saved.limit || nowMs >= nextCutoff(saved.startedAt, next.preferences.cutoff)) {
        nextTimes = { ...next.times, [saved.key]: Math.min(total, saved.limit) }
      } else {
        nextTimes = { ...next.times, [saved.key]: saved.elapsedSeconds }
        nextTimer = { key: saved.key, since: saved.startedAt, limit: saved.limit }
      }
    }
    setProfile(next.profile); setPreferences(next.preferences); setSeeded(next.seeded); setDays(next.days)
    setJournal(next.journal)
    setGoals(next.goals); setQuote(next.quote); setDistractions(next.distractions); setPractices(next.practices)
    setTimes(nextTimes); setWalkthrough(next.walkthrough); setTimer(nextTimer); setDrawer('')
    setNow(nowMs); setStorageFailed(false)
  }
  function importBackup(next: Snapshot) {
    if (!writeWorkspace(next) && !window.dainikiAPI) return false
    if (window.dainikiAPI) void window.dainikiAPI.saveData(next).catch(() => setStorageFailed(true))
    restoreState(next)
    return true
  }
  function resetWorkspace() {
    if (!clearWorkspace() && !window.dainikiAPI) return false
    const fresh = emptySnapshot()
    if (window.dainikiAPI) void window.dainikiAPI.saveData(fresh).catch(() => setStorageFailed(true))
    restoreState(fresh)
    setRecent([]); setPeriod('Yearly'); setSelected(new Date()); setPage('Welcome')
    return true
  }
  function openRecent(destination: RecentDestination) {
    if (destination.page === 'Today') choose(destination.date)
    else visit(destination)
    focusWorkspace()
  }
  const welcomeActions: WelcomeAction[] = [
    { icon: 'today', label: 'Open Today’s Log', run: () => openRecent({ page: 'Today', date: accountabilityDate(new Date(), preferences.cutoff) }) },
    { icon: 'clock', label: 'Plan Tomorrow', run: () => openRecent({ page: 'Today', date: shiftDay(new Date(), 1) }) },
    { icon: 'target', label: 'Set Weekly Resolution', run: () => { openRecent({ page: 'Resolutions' }); setPeriod('Weekly'); requestAnimationFrame(() => openModal('goal')) } },
    { icon: 'eye', label: 'Add a Reality Check', run: () => { openRecent({ page: 'Reality Check' }); requestAnimationFrame(() => openDistraction(null)) } },
    { icon: 'growth', label: 'Track a Habit', run: () => {
      visit({ page: 'Growth & Habits' })
      requestAnimationFrame(() => document.getElementById('habits-practice')?.focus())
    } },
  ]

  useEffect(() => {
    const statusTimer = window.setTimeout(() => setSplashStatus('Preparing local journal…'), 650)
    return () => window.clearTimeout(statusTimer)
  }, [])
  useEffect(() => {
    if (!hydrated || splashPhase !== 'loading') return
    const fadeTimer = window.setTimeout(() => setSplashPhase('fading'), 1350)
    return () => window.clearTimeout(fadeTimer)
  }, [hydrated, splashPhase])
  useEffect(() => {
    if (splashPhase !== 'fading') return
    const doneTimer = window.setTimeout(() => setSplashPhase('done'), 300)
    return () => window.clearTimeout(doneTimer)
  }, [splashPhase])
  if (splashPhase !== 'done') {
    return <PreferencesContext.Provider value={preferences}><SplashScreen fading={splashPhase === 'fading'} status={splashStatus}/></PreferencesContext.Provider>
  }
  if (!profile) {
    return <PreferencesContext.Provider value={preferences}><ProfileSetup save={saveProfile}/></PreferencesContext.Provider>
  }

  const showUpdateBar =
    (updateStatus.state === 'available' && !updateDismissed) ||
    updateStatus.state === 'downloading' ||
    updateStatus.state === 'downloaded'

  return <PreferencesContext.Provider value={preferences}><div className="flex h-screen min-h-0 flex-col overflow-hidden min-[900px]:grid min-[900px]:grid-cols-[240px_minmax(0,1fr)] min-[900px]:grid-rows-[minmax(0,1fr)] lg:grid-cols-[260px_minmax(0,1fr)]">
    <Sidebar page={page} setPage={openWorkspace} selected={selected} choose={choose} getDay={getDay} current={currentDate} openCalendar={month => choose(month.getMonth() === selected.getMonth() && month.getFullYear() === selected.getFullYear() ? selected : month, 'Calendar')}/>
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      {showUpdateBar && <div role="status" className="flex min-h-9 shrink-0 items-center justify-between gap-3 border-b border-edge bg-well px-4 py-1 text-xs sm:px-8">
        <div className="flex min-w-0 items-center gap-2.5">
          {updateStatus.state === 'available' && <span className="truncate text-ink">Update <span className="font-mono">v{updateStatus.version}</span> available</span>}
          {updateStatus.state === 'downloading' && <>
            <span className="truncate text-muted">Downloading{updateStatus.version ? <> <span className="font-mono text-ink">v{updateStatus.version}</span></> : ''}… <span className="font-mono text-ink tabular-nums">{updateStatus.percent}%</span></span>
            <div className="h-1 w-24 overflow-hidden rounded-full border border-edge bg-raised">
              <div className="h-full rounded-full bg-ink transition-[width] duration-200" style={{ width: `${updateStatus.percent}%` }}/>
            </div>
          </>}
          {updateStatus.state === 'downloaded' && <span className="truncate text-ink">Update <span className="font-mono">v{updateStatus.version}</span> ready to install</span>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {updateStatus.state === 'available' && <>
            <button type="button" onClick={() => void window.dainikiAPI?.downloadUpdate()} className="inline-flex min-h-7 cursor-pointer items-center rounded-md border border-ink bg-ink px-2.5 text-xs font-semibold text-canvas hover:bg-strong">Download</button>
            <button type="button" aria-label="Dismiss update notification" onClick={() => setUpdateDismissed(true)} className="grid size-7 cursor-pointer place-items-center rounded-md text-muted hover:bg-hover hover:text-ink"><Icon name="close" size={14}/></button>
          </>}
          {updateStatus.state === 'downloaded' && (
            <button type="button" onClick={() => void window.dainikiAPI?.quitAndInstall()} className="inline-flex min-h-7 cursor-pointer items-center rounded-md border border-ink bg-ink px-2.5 text-xs font-semibold text-canvas hover:bg-strong">Restart</button>
          )}
        </div>
      </div>}
      <header ref={topBar} className="flex min-h-14 shrink-0 items-center justify-between gap-2 border-b border-edge px-4 py-1.5 sm:px-8">
        <nav aria-label="Breadcrumb" className="flex min-w-0 flex-wrap items-center gap-x-2.5">
          <span className="inline-flex items-center gap-2.5">
            <button type="button" onClick={openWelcome} title="Open Welcome" aria-current={page === 'Welcome' ? 'page' : undefined} className={`-ml-2 inline-flex min-h-11 cursor-pointer items-center rounded-md px-2 hover:bg-panel hover:text-strong ${page === 'Welcome' ? 'font-medium text-ink' : 'text-muted'}`}>Workspace</button>
            {page !== 'Welcome' && <Icon name="right" size={13} className="shrink-0 text-muted"/>}
          </span>
          {page !== 'Welcome' && <span aria-current="page" className="min-w-0 font-medium">{breadcrumbLabel}</span>}
        </nav>
        <button className={`${control} shrink-0 border border-edge bg-panel text-muted shadow-key hover:text-ink`} onClick={() => openWorkspace('Today')}><Icon name="today" size={16}/> {page === 'Today' && !past && !future ? 'Today' : 'Back to today'}</button>
      </header>
      <main ref={workspace} tabIndex={-1} className="@container flex w-full flex-1 min-h-0 flex-col overflow-hidden focus:outline-none">
        {storageFailed && <p role="status" className={`${panel} mx-4 mt-4 shrink-0 p-3 text-muted sm:mx-8 lg:mx-10`}>Browser storage is unavailable or full. Changes may not survive reload.</p>}
        {page === 'Welcome' && <WelcomePage profile={profile} current={openDate} days={days} getDay={getDay} recent={recent} openRecent={openRecent} actions={welcomeActions} startup={preferences.startup} setStartup={enabled => changePreference('startup', enabled)} openSettings={() => openWorkspace('Settings')} steps={walkthrough} toggleStep={id => setWalkthrough(old => old.includes(id) ? old.filter(step => step !== id) : [...old, id])}/>}
        {page !== 'Welcome' && <div className="min-h-0 flex-1 overflow-y-auto">
        <div className={`mx-auto px-4 pt-8 pb-10 sm:px-8 lg:px-10 lg:pt-9 ${page === 'Calendar' ? '' : 'max-w-[1190px]'}`}>
        {page === 'Today' && <>
          <div className={`grid gap-4 ${future ? '' : '@min-[580px]:grid-cols-2'}`}>
            <DailyCover selected={selected} current={!past && !future} future={future} choose={choose}/>
            {!future && <DaySummary completion={completion} completed={completed} tasks={day.tasks} current={!past}/>}
          </div>
          {!future && <WeeklyResolution goals={goals.Weekly} open={() => { setPeriod('Weekly'); openWorkspace('Resolutions') }}/>}
          <div className={future ? '' : 'mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,2.1fr)_minmax(0,1fr)]'}>
          {future ? <><FuturePlanner key={key} tasks={day.tasks} update={change => updateDay('plan', change)}/><WeeklyResolution goals={goals.Weekly} open={() => { setPeriod('Weekly'); openWorkspace('Resolutions') }}/></> : <div className="grid min-w-0 gap-3">
          <section aria-labelledby="tasks-heading" className={`${panel} @container min-w-0`}>
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-4 sm:px-5">
              <div><h2 id="tasks-heading" className="text-lg font-semibold tracking-tight">Daily tasks</h2><p className="mt-0.5 text-muted">{past ? 'Review task status and saved reflections.' : 'Add tasks, run a timer, or open a reflection.'}</p></div>
              {past ? <span className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-well px-2.5 py-1.5 text-muted"><Icon name="lock" size={15}/> Day closed</span>
                : <button type="button" className={`${control} border border-edge bg-well text-ink`} onClick={() => { setAddingTask(v => !v); setNewTaskTitle(''); setNewTaskTimer({ scheduledTime: '' }) }}><Icon name={addingTask ? 'close' : 'plus'} size={15}/> {addingTask ? 'Cancel' : 'Add task'}</button>}
            </div>
            {!past && addingTask && <form onSubmit={e => {
              e.preventDefault()
              const title = newTaskTitle.trim()
              if (!title) return
              const nextTask: Task = {
                id: globalThis.crypto.randomUUID(),
                title,
                done: false,
                ...(newTaskTimer.scheduledTime ? { scheduledTime: newTaskTimer.scheduledTime } : {}),
                ...(newTaskTimer.durationMinutes ? { durationMinutes: newTaskTimer.durationMinutes } : {}),
              }
              updateDay('execute', d => ({ ...d, tasks: [...d.tasks, nextTask] }))
              setNewTaskTitle('')
              setNewTaskTimer({ scheduledTime: '' })
              setAddingTask(false)
            }} className="mx-3 mb-3 flex items-center gap-2">
              <input type="text" autoFocus required value={newTaskTitle} onChange={e => setNewTaskTitle(e.target.value)} placeholder="Add a task for today…" aria-label="New task title" className={`min-h-11 min-w-0 flex-1 ${field}`}/>
              <TaskTimerPopover scheduledTime={newTaskTimer.scheduledTime} durationMinutes={newTaskTimer.durationMinutes} onApply={setNewTaskTimer} onClear={() => setNewTaskTimer({ scheduledTime: '' })}/>
              <button type="submit" disabled={!newTaskTitle.trim()} className={`${primaryButton} shrink-0 disabled:cursor-not-allowed disabled:border-edge! disabled:bg-raised! disabled:text-muted!`}><Icon name="plus" size={16}/> Add</button>
            </form>}
            <div className={`${well} mx-3 overflow-hidden`}>
              <div aria-hidden="true" className="grid grid-cols-[44px_minmax(0,1fr)_44px] gap-x-1 border-b border-edge px-2 py-2.5 font-medium text-muted @min-[530px]:grid-cols-[44px_minmax(0,1fr)_140px_148px_44px] sm:px-3"><span/><span>Task</span><span className="hidden @min-[530px]:block">Time block</span><span className="hidden @min-[530px]:block">Timer</span><span/></div>
              <div className="max-h-[420px] divide-y divide-edge overflow-y-auto">
                {!day.tasks.length && <p className="p-6 text-muted">No tasks were planned for this day.</p>}
                {day.tasks.map(task => {
                  const id = `${key}-${task.id}`
                  const duration = task.start && task.end ? (minutes(task.end) - minutes(task.start)) * 60 : (task.durationMinutes ? Math.round(task.durationMinutes * 60) : 0)
                  return <TaskRow key={id} task={task} change={past ? undefined : t => updateDay('execute', d => ({ ...d, tasks: d.tasks.map(item => item.id === t.id ? t : item) }))} open={drawer === id} toggle={() => setDrawer(old => old === id ? '' : id)} time={Math.min(duration, elapsed(id))} running={timer?.key === id && elapsed(id) < duration} toggleTimer={past ? undefined : () => toggleTimer(id, duration)}/>
                })}
              </div>
            </div>
            <p className="flex items-center gap-2 px-4 py-3 text-muted sm:px-5"><Icon name="note" size={15} className="shrink-0"/> {past ? 'Open any task’s reflection to review what was recorded.' : 'Open any task’s reflection to capture what you learned or what got in the way.'}</p>
          </section>
          <DailyHabits habits={practices[2]} date={key} readOnly={past} toggle={id => logPractice(2, id, 1, key)}/>
          <DailyJournal key={key} entries={journal[key] ?? []} readOnly={past} add={addJournalEntry} edit={editJournalEntry} remove={deleteJournalEntry}/>
          </div>}
          <div className={`grid gap-4 md:grid-cols-2 ${future ? 'mt-4' : 'xl:grid-cols-1'}`}><QuoteCard quote={quote}/><RealitySpotlight items={distractions}/></div>
          </div>
        </>}
        {page === 'Settings' && <Suspense fallback={<p role="status" className="text-muted">Opening Settings…</p>}><Settings snapshot={timer ? { ...snapshot, times: { ...times, [timer.key]: Math.min(timer.limit, elapsed(timer.key)) } } : snapshot} change={changePreference} saveProfile={saveProfile} importBackup={importBackup} reset={resetWorkspace} Dialog={Dialog}/></Suspense>}
        {page === 'Journal' && <JournalFeed journal={journal} through={liveDateKey}/>}
        {page === 'Calendar' && <>
          <Heading tag="Schedule" title="Calendar" description="Review your week and open any day to see its plan."/>
          <WeekCalendar selected={selected} choose={d => choose(d, 'Calendar')} getDay={getDay} now={now} openDay={date => {
            choose(date)
            requestAnimationFrame(() => { window.scrollTo(0, 0); workspace.current?.focus({ preventScroll: true }) })
          }}/>
        </>}
        {page === 'Resolutions' && <>
          <Heading tag="Direction" title="Resolutions" description="Set an intention, make a plan, and track your follow-through."/>
          <div className="grid gap-4 md:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
            <QuoteCard quote={quote} edit={() => openModal('quote')}/>
            <section className={`${panel} flex items-center gap-3.5 px-4 py-4 sm:px-5`}>
              <span className={iconTile}><Icon name="target"/></span>
              <div><h2 className={eyebrow}>{period} progress</h2><p className="mt-1 text-muted"><strong className="text-xl font-semibold text-ink tabular-nums">{finishedGoals} / {periodGoals.length}</strong> goals complete</p></div>
            </section>
          </div>
          <section className="mt-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 id="goals-title" className="text-lg font-semibold tracking-tight">Goals</h2>
              <div className="flex flex-wrap items-center gap-2"><div className={`${well} flex w-fit p-0.5`} role="group" aria-labelledby="goals-title">{periods.map(p => <button key={p} className={`${control} ${p === period ? 'bg-raised text-ink' : 'text-muted'}`} aria-pressed={p === period} onClick={() => setPeriod(p)}>{p}</button>)}</div><button type="button" className={primaryButton} onClick={() => openModal('goal')}><Icon name="plus" size={16}/> Add Goal</button></div>
            </div>
            <div className="grid gap-4 xl:grid-cols-3">{periodGoals.map((g, i) => <div key={`${period}-${i}`} className={`${panel} flex min-w-0 flex-col gap-3 p-4`}>
              <div className="flex items-center justify-between gap-3"><span className={iconTile}><Icon name="target"/></span><button aria-pressed={g.progress === 100} aria-label={`Toggle completion for ${g.title}`} className={`${control} size-11 px-0!`} onClick={() => updateGoal(i, goal => goal.progress === 100 ? { ...goal, progress: goal.previous ?? 0 } : { ...goal, previous: goal.progress, progress: 100 })}><span className={`grid size-[18px] place-items-center rounded-sm border ${g.progress === 100 ? 'border-ink bg-ink text-canvas' : 'border-muted'}`}>{g.progress === 100 && <Icon name="check" size={13}/>}</span></button></div>
              <div><h3 className="text-base font-semibold wrap-break-word">{g.title}</h3>{g.detail && <p className="mt-1 text-muted wrap-break-word">{g.detail}</p>}</div>
              <label className={`${well} mt-auto flex items-center gap-3 px-3`}><input aria-label={`Progress for ${g.title}`} className="min-h-11 min-w-0 flex-1 cursor-pointer accent-ink" type="range" min="0" max="100" value={g.progress} onChange={e => { const progress = Number(e.target.value); updateGoal(i, goal => ({ ...goal, progress, previous: goal.progress < 100 ? goal.progress : goal.previous })) }}/><span className="w-11 text-right text-muted tabular-nums">{g.progress}%</span></label>
            </div>)}</div>
          </section>
        </>}
        {page === 'Reality Check' && <>
          <Heading tag="Awareness" title="Reality Check" description="Notice what pulls you off track, and decide how to respond." action={<button className={primaryButton} onClick={() => openDistraction(null)}><Icon name="plus" size={17}/> Add Distraction</button>}/>
          <div className="grid gap-4 xl:grid-cols-2">{distractions.map((item, i) => <section key={i} aria-label={`Distraction ${i + 1}`} className={`${panel} min-w-0 p-4 sm:p-5 ${i === 0 ? 'xl:col-span-2' : ''}`}>
            <div className="mb-4 flex items-center justify-between gap-2"><h2 className="flex min-w-0 items-center gap-2.5 text-base font-semibold wrap-break-word"><span className={`${iconTile} text-sm tabular-nums`}>#{i + 1}</span><span className="min-w-0">{item.name}</span></h2><button type="button" onClick={() => openDistraction(i)} aria-label={`Edit ${item.name}`} className={`${control} shrink-0 border border-edge text-muted`}><Icon name="edit" size={15}/> Edit</button></div>
            <dl className="grid gap-4 border-t border-edge pt-4 sm:grid-cols-2">{distractionFields.slice(1).map(({ id, label }) => <div key={id} className="min-w-0"><dt className="font-medium text-muted">{label}</dt><dd className="mt-1 leading-relaxed wrap-break-word whitespace-pre-wrap">{item[id]}</dd></div>)}</dl>
          </section>)}</div>
        </>}
        {page === 'Growth & Habits' && <>
          <Heading tag="Practice" title="Growth & Habits" description="Use your strengths, work on your weaknesses, and choose what to practice."/>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.35fr)]">{habitGroups.map((group, gi) => <section key={group.title} id={gi === 2 ? 'habits-practice' : undefined} tabIndex={gi === 2 ? -1 : undefined} aria-labelledby={`practice-heading-${gi}`} className={`${panel} flex min-w-0 flex-col p-4 ${gi === 2 ? 'sm:col-span-2 xl:col-span-1' : ''}`}>
            <div className="mb-4"><span className={`${iconTile} mb-3`}><Icon name={group.icon}/></span><h2 id={`practice-heading-${gi}`} className="text-base font-semibold">{group.title}</h2><p className="mt-1 text-muted">{group.detail}</p></div>
            <ul className={`${well} divide-y divide-edge`}>{practices[gi].map(item => {
              const checked = Boolean(item.logs[liveDateKey])
              const count = practiceWeek.reduce((sum, date) => sum + (item.logs[dayKey(date)] ?? 0), 0)
              const editing = editingPractice?.group === gi && editingPractice.id === item.id
              const hoverAction = `${control} size-9 px-0! text-muted [@media(hover:hover)]:opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100`
              return <li key={item.id} className="group flex min-h-16 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-3 py-2">
                {editing ? <input type="text" autoFocus aria-label={`Rename ${item.name}`} className={`${field} min-h-9 min-w-0 flex-[1_1_7.5rem] px-2.5 py-1.5`} value={editingPractice.draft} onChange={e => setEditingPractice(old => old ? { ...old, draft: e.target.value } : null)} onBlur={() => renamePractice(gi, item.id, editingPractice.draft)} onKeyDown={e => {
                  if (e.key === 'Enter') { e.preventDefault(); renamePractice(gi, item.id, editingPractice.draft) }
                  else if (e.key === 'Escape') { e.preventDefault(); setEditingPractice(null) }
                }}/> : <span className="min-w-0 flex-[1_1_7.5rem] leading-snug wrap-break-word">{item.name}</span>}
                {gi === 2 ? <div className="flex shrink-0 items-center">
                  <div role="group" aria-label={`Weekly streak for ${item.name}`} className="grid grid-cols-7 gap-1">{practiceWeek.map(date => {
                    const id = dayKey(date)
                    const done = Boolean(item.logs[id])
                    const status = done ? 'logged' : stamp(date) > stamp(openDate) ? 'upcoming' : 'not logged'
                    const label = weekdays[date.getDay()]
                    return <span key={id} title={`${dateTitle(date)}: ${status}`} className={`grid w-3.5 justify-items-center gap-0.5 text-xs ${id === liveDateKey ? 'text-ink' : 'text-muted'}`}><span aria-hidden="true">{label[0]}</span><span className="sr-only">{label}: {status}</span><span aria-hidden="true" className={`size-1.5 rounded-full border ${done ? 'border-success-mark bg-success-mark' : 'border-control-edge bg-track'}`}/></span>
                  })}</div>
                  <button type="button" className={`${hoverAction} hover:text-ink`} aria-label={`Edit ${item.name}`} title={`Edit ${item.name}`} onClick={() => setEditingPractice({ group: gi, id: item.id, draft: item.name })}><Icon name="edit" size={14}/></button>
                  <button type="button" className={`${hoverAction} hover:text-danger`} aria-label={`Delete ${item.name}`} title={`Delete ${item.name}`} onClick={() => deletePractice(gi, item.id)}><Icon name="trash" size={14}/></button>
                  <button className={`${control} size-11 px-0!`} type="button" role="switch" aria-label={`Log ${item.name} for today`} aria-checked={checked} onClick={() => logPractice(gi, item.id)}><span className={`relative block h-5 w-9 rounded-full border ${checked ? 'border-ink bg-ink' : 'border-control-edge bg-raised'}`}><span className={`absolute top-[3px] size-3 rounded-full ${checked ? 'right-[3px] bg-canvas' : 'left-[3px] bg-muted'}`}/></span></button>
                </div> : <div className="ml-auto flex shrink-0 items-center"><span role="status" className="rounded-md border border-edge bg-raised px-1.5 py-0.5 text-xs whitespace-nowrap text-muted tabular-nums">{gi === 0 ? 'Used' : 'Noticed'} {count}x</span>
                  <button type="button" className={`${hoverAction} hover:text-ink`} aria-label={`Edit ${item.name}`} title={`Edit ${item.name}`} onClick={() => setEditingPractice({ group: gi, id: item.id, draft: item.name })}><Icon name="edit" size={14}/></button>
                  <button type="button" className={`${hoverAction} hover:text-danger`} aria-label={`Delete ${item.name}`} title={`Delete ${item.name}`} onClick={() => deletePractice(gi, item.id)}><Icon name="trash" size={14}/></button>
                  <button type="button" className={`${control} size-11 px-0! text-muted [@media(hover:hover)]:opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100`} aria-label={`Undo today’s log for ${item.name}`} disabled={!item.logs[liveDateKey]} onClick={() => logPractice(gi, item.id, -1)}><Icon name="minus" size={15}/></button>
                  <button type="button" className={`${control} size-11 px-0! text-muted`} aria-label={`Log ${item.name}`} onClick={() => logPractice(gi, item.id)}><Icon name="plus" size={15}/></button>
                </div>}
              </li>
            })}</ul>
            <div className="mt-auto pt-2"><button type="button" className={`${control} px-1! text-muted hover:text-ink`} aria-label={`Add ${['a strength', 'a weakness', 'a habit'][gi]}`} onClick={() => { setPracticeGroup(gi); openModal('practice') }}><Icon name="plus" size={16}/> Add</button></div>
          </section>)}</div>
        </>}
        </div>
        </div>}
      </main>
    </div>
    {modal && <Dialog title={modal === 'quote' ? 'Edit weekly quote' : modal === 'goal' ? `Add ${period.toLowerCase()} goal` : modal === 'practice' ? `Add ${['a strength', 'a weakness', 'a habit'][practiceGroup]}` : distractionIndex === null ? 'Add distraction' : 'Edit distraction'} close={() => setModal(null)}>
      <form onSubmit={submit} className="grid gap-4">
        {modal === 'quote' && <label className="grid gap-1.5 text-muted">Weekly motivational quote<textarea name="quote" rows={3} autoFocus className={field} defaultValue={quote}/></label>}
        {modal === 'goal' && <><label className="grid gap-1.5 text-muted">Goal title<input name="title" required autoFocus className={field}/></label><label className="grid gap-1.5 text-muted">Description (optional)<textarea name="detail" rows={2} className={field}/></label></>}
        {modal === 'practice' && <label className="grid gap-1.5 text-muted">{['Strength', 'Weakness', 'Habit'][practiceGroup]} name<input name="name" required autoFocus className={field}/></label>}
        {modal === 'distraction' && distractionFields.map(({ id, label }) => {
          const value = distractionIndex === null ? '' : distractions[distractionIndex][id]
          return <label key={id} className="grid gap-1.5 text-muted">{label}{id === 'name' ? <input name={id} required autoFocus className={field} defaultValue={value}/> : <textarea name={id} rows={3} required className={`${field} resize-none`} defaultValue={value}/>}</label>
        })}
        {error && <p role="alert" className="font-medium">{error}</p>}
        <div className="flex justify-end gap-2"><button className={`${control} border border-edge`} type="button" onClick={() => setModal(null)}>Cancel</button><button className={primaryButton} type="submit">{modal === 'quote' ? 'Save quote' : modal === 'goal' ? 'Add goal' : modal === 'practice' ? 'Add' : distractionIndex === null ? 'Add distraction' : 'Save changes'}</button></div>
      </form>
    </Dialog>}
  </div></PreferencesContext.Provider>
}
