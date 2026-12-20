import { useEffect, useRef, useState, type ComponentType, type FormEvent, type ReactNode } from 'react'
import { appName, appSubtitle, fonts, parseSnapshot, storageKey, themes, validAge, type Preferences, type Profile, type Snapshot } from './workspace-data'

const border = 'rounded-md border border-edge'
const button = `${border} inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 bg-raised px-3 text-sm font-medium text-ink hover:border-muted`
const primary = `${button} border-ink! bg-ink! text-canvas!`
const input = `${border} min-h-11 w-full min-w-0 bg-well px-3 text-sm text-ink focus:border-ink`
const storageLocation = `localStorage:${storageKey}`

function Section({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
  return <section aria-labelledby={id} className={`${border} min-w-0 bg-panel`}>
    <div className="border-b border-edge px-4 py-4 sm:px-5">
      <h2 id={id} className="text-lg font-semibold tracking-tight">{title}</h2>
      <p className="mt-1 text-muted">{description}</p>
    </div>
    <div className="grid min-w-0 gap-4 p-4 sm:p-5">{children}</div>
  </section>
}

function Select<T extends string>({ label, value, items, change }: { label: string; value: T; items: readonly { value: T; label: string }[]; change: (value: T) => void }) {
  return <label className="grid min-w-0 gap-1.5 font-medium">{label}
    <select className={input} value={value} onChange={e => change(e.target.value as T)}>
      {items.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
    </select>
  </label>
}

function Toggle({ label, detail, checked, change }: { label: string; detail: string; checked: boolean; change: (value: boolean) => void }) {
  const id = `${label.toLowerCase().replaceAll(' ', '-')}-detail`
  return <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
    <span><span className="block font-medium">{label}</span><span id={id} className="mt-0.5 block text-muted">{detail}</span></span>
    <input type="checkbox" role="switch" aria-label={label} aria-describedby={id} checked={checked} onChange={e => change(e.target.checked)} className="peer sr-only"/>
    <span aria-hidden="true" className={`relative h-6 w-10 shrink-0 rounded-full border peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 ${checked ? 'border-ink bg-ink' : 'border-muted bg-well'}`}><span className={`absolute top-1 size-3.5 rounded-full ${checked ? 'right-1 bg-canvas' : 'left-1 bg-muted'}`}/></span>
  </label>
}

function ProfileForm({ profile, save }: { profile: Profile | null; save: (profile: Profile) => void }) {
  const [status, setStatus] = useState('')
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => { form.current?.reset() }, [profile])
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const values = new FormData(e.currentTarget)
    const name = String(values.get('name') ?? '').trim()
    const age = Number(values.get('age'))
    if (!name || !validAge(age)) { setStatus('Enter a name and a whole-number age from 1 to 150.'); return }
    save({ name, age })
    setStatus('Profile saved.')
  }
  return <form ref={form} onSubmit={submit} onInput={() => setStatus('')} className="grid gap-3 border-b border-edge pb-4">
    <div className="grid gap-3 @min-[440px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <label className="grid min-w-0 gap-1.5 font-medium">Name<input className={input} name="name" autoComplete="given-name" required maxLength={48} defaultValue={profile?.name}/></label>
      <label className="grid min-w-0 gap-1.5 font-medium">Age<input className={input} name="age" type="number" inputMode="numeric" required min={1} max={150} step={1} defaultValue={profile?.age}/></label>
    </div>
    <div className="flex flex-wrap items-center gap-3"><button type="submit" className={button}>Save profile</button><span role="status" className="text-muted">{status}</span></div>
  </form>
}

type SettingsProps = {
  snapshot: Snapshot
  change: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void
  saveProfile: (profile: Profile) => void
  importBackup: (snapshot: Snapshot) => boolean
  reset: () => boolean
  Dialog: ComponentType<{ title: string; children: ReactNode; close: () => void }>
}

export default function Settings({ snapshot, change, saveProfile, importBackup, reset, Dialog }: SettingsProps) {
  const { preferences: prefs, profile } = snapshot
  const picker = useRef<HTMLInputElement>(null)
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState<Snapshot | 'reset' | null>(null)
  const [dataPath, setDataPath] = useState(storageLocation)
  const [storageInfo, setStorageInfo] = useState<{ currentDir: string; defaultDir: string; isCustom: boolean } | null>(null)
  const isElectron = Boolean(window.dainikiAPI)

  useEffect(() => {
    const api = window.dainikiAPI
    if (!api) return
    let active = true
    void api.getDataPath().then(filePath => { if (active && filePath) setDataPath(filePath) })
    void api.getStorageInfo().then(info => { if (active && info) setStorageInfo(info) })
    return () => { active = false }
  }, [])

  async function handleChangeLocation() {
    const api = window.dainikiAPI
    if (!api) return
    try {
      const next = await api.changeStorageLocation()
      if (!next) return
      setStorageInfo(next)
      setDataPath(await api.getDataPath())
      setNotice('Storage location updated.')
    } catch {
      setNotice('Could not change storage location. Nothing was changed.')
    }
  }

  async function handleResetLocation() {
    const api = window.dainikiAPI
    if (!api) return
    try {
      const next = await api.resetStorageLocation()
      setStorageInfo(next)
      setDataPath(await api.getDataPath())
      setNotice('Storage location reset to default.')
    } catch {
      setNotice('Could not reset storage location. Nothing was changed.')
    }
  }

  async function exportBackup() {
    if (window.dainikiAPI) {
      try {
        const saved = await window.dainikiAPI.exportBackup(snapshot)
        if (saved) setNotice('Backup saved.')
      } catch {
        setNotice('Could not save backup. Nothing was changed.')
      }
      return
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'dainiki-backup.json'
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setNotice('Backup download started.')
  }
  async function triggerImport() {
    if (window.dainikiAPI) {
      setNotice('')
      try {
        const raw = await window.dainikiAPI.importBackup()
        if (!raw) return
        const parsed = parseSnapshot(JSON.stringify(raw))
        if (!parsed?.profile) { setNotice(`This is not a valid ${appName} backup. Nothing was changed.`); return }
        setPending(parsed)
      } catch {
        setNotice('Could not read that file. Nothing was changed.')
      }
      return
    }
    picker.current?.click()
  }
  async function selectFile(file: File) {
    setNotice('')
    try {
      if (file.size > 5 * 1024 * 1024) { setNotice('Choose a backup smaller than 5 MB.'); return }
      const parsed = parseSnapshot(await file.text())
      if (!parsed?.profile) { setNotice(`This is not a valid ${appName} backup. Nothing was changed.`); return }
      setPending(parsed)
    } catch { setNotice('Could not read that file. Nothing was changed.') }
  }
  async function copyLocation() {
    try { await navigator.clipboard.writeText(dataPath); setNotice('Storage location copied.') }
    catch { setNotice('Could not copy automatically. Select the storage location to copy it.') }
  }
  function confirm() {
    if (!pending) return
    const importing = pending !== 'reset'
    const ok = importing ? importBackup(pending) : reset()
    setPending(null)
    if (!ok) setNotice('Browser storage is unavailable or full. Nothing was changed.')
    else if (importing) setNotice('Backup restored.')
  }

  return <div className="mx-auto grid max-w-[850px] gap-4 sm:gap-5">
    <div className="mb-2">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm"><span className="font-semibold text-ink">{appName}</span><span className="text-muted">{appSubtitle}</span></p>
      <h1 className="mt-2 text-4xl leading-tight font-semibold tracking-[-0.04em]">Settings</h1>
      <p className="mt-2 text-muted">Make the workspace yours. These settings are stored in this browser.</p>
    </div>
    <Section id="settings-profile" title="Profile & Startup" description={`Update your profile and choose what opens when you launch ${appName}.`}>
      <ProfileForm profile={profile} save={saveProfile}/>
      <Toggle label="Show welcome page on startup" detail="When off, the default landing view opens instead." checked={prefs.startup} change={value => change('startup', value)}/>
      <div className="max-w-sm"><Select label="Default landing view" value={prefs.landing} items={[{ value: 'Today', label: 'Today' }, { value: 'Calendar', label: 'Calendar' }]} change={value => change('landing', value)}/></div>
    </Section>
    <Section id="settings-appearance" title="Appearance" description="Preview workspace colors, typography, and spacing as you change them.">
      <fieldset className="min-w-0">
        <legend className="mb-2 font-medium">Theme</legend>
        <div className="grid gap-2 @min-[520px]:grid-cols-3">{themes.map(theme => {
          const checked = prefs.theme === theme.id
          return <label key={theme.id} className="block min-w-0 cursor-pointer">
            <input type="radio" name="workspace-theme" className="peer sr-only" checked={checked} onChange={() => change('theme', theme.id)}/>
            <span className={`${border} block p-2 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 ${checked ? 'border-ink' : 'hover:border-muted'}`}>
              <span aria-hidden="true" className="flex h-12 overflow-hidden rounded-md border border-edge">
                {theme.previews.map(([canvas, panel, edge, muted]) => <span key={canvas} className="flex min-w-0 flex-1 gap-1 p-1.5" style={{ backgroundColor: canvas }}>
                  <span className="w-1/4 rounded-md border" style={{ backgroundColor: panel, borderColor: edge }}/>
                  <span className="flex min-w-0 flex-1 flex-col gap-1.5 rounded-md border p-1.5" style={{ backgroundColor: panel, borderColor: edge }}><span className="h-1 w-2/5 rounded-full" style={{ backgroundColor: muted }}/><span className="h-1 w-3/4 rounded-full" style={{ backgroundColor: edge }}/></span>
                </span>)}
              </span>
              <span className="mt-2 flex items-center justify-between gap-1 px-1 font-medium">{theme.name}<span aria-hidden="true" className={`size-3.5 shrink-0 rounded-full border ${checked ? 'border-ink bg-ink ring-2 ring-inset ring-panel' : 'border-muted'}`}/></span>
              <span className="block px-1 pb-0.5 text-muted">{theme.description}</span>
            </span>
          </label>
        })}</div>
      </fieldset>
      <div className="grid gap-4 @min-[540px]:grid-cols-2">
        <Select label="Font family" value={prefs.font} items={fonts} change={value => change('font', value)}/>
        <fieldset className="min-w-0">
          <legend className="mb-1.5 font-medium">Font size / UI scale</legend>
          <div className="flex flex-wrap gap-1">{(['compact', 'default', 'comfortable'] as const).map(scale => <label key={scale} className="flex cursor-pointer">
            <input type="radio" name="workspace-scale" className="peer sr-only" checked={prefs.scale === scale} onChange={() => change('scale', scale)}/>
            <span className={`${border} flex min-h-11 items-center px-2.5 font-medium capitalize peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 ${prefs.scale === scale ? 'border-ink bg-raised text-ink' : 'text-muted hover:border-muted'}`}>{scale}</span>
          </label>)}</div>
        </fieldset>
      </div>
      <div className="border-t border-edge pt-3"><Toggle label="Compact rows" detail="Tighten spacing in Daily tasks and Weekly time blocking." checked={prefs.compactRows} change={value => change('compactRows', value)}/></div>
      <div className="max-w-sm"><Select label="Heatmap contrast" value={prefs.heatmap} items={[{ value: 'muted', label: 'Muted' }, { value: 'standard', label: 'Standard' }]} change={value => change('heatmap', value)}/><p className="mt-1.5 text-muted">Future dates stay neutral in both modes.</p></div>
    </Section>
    <Section id="settings-rules" title="Accountability Rules" description="Choose when the previous day locks and how your calendar displays a week.">
      <div className="grid gap-3 @min-[580px]:grid-cols-3">
        <Select label="Day cutoff time" value={String(prefs.cutoff)} items={['12:00 AM', '01:00 AM', '02:00 AM', '03:00 AM'].map((label, i) => ({ value: String(i), label }))} change={value => change('cutoff', Number(value) as Preferences['cutoff'])}/>
        <Select label="Week starts on" value={String(prefs.weekStart)} items={[{ value: '1', label: 'Monday' }, { value: '0', label: 'Sunday' }]} change={value => change('weekStart', Number(value) as Preferences['weekStart'])}/>
        <Select label="Time format" value={prefs.timeFormat} items={[{ value: '24', label: '24-hour (09:00)' }, { value: '12', label: '12-hour (09:00 AM)' }]} change={value => change('timeFormat', value)}/>
      </div>
      <p className="text-muted">Before the cutoff, the previous day is still open for check-ins. Times follow this device’s clock.</p>
    </Section>
    <Section id="settings-backup" title="Local Data & Backup" description="Download a copy of your workspace or restore an existing backup.">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={() => void exportBackup()}>Export data (JSON)</button>
        <button type="button" className={button} onClick={() => void triggerImport()}>Import backup (JSON)</button>
        <input ref={picker} type="file" accept=".json,application/json" hidden onChange={e => { const file = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (file) void selectFile(file) }}/>
      </div>
      <div className="grid gap-2">
        <p className="font-medium">Local storage location</p>
        <div className={`${border} flex w-fit max-w-full items-center gap-1 bg-well pl-3`}>
          <code className="min-w-0 font-mono text-muted wrap-anywhere">{dataPath}</code>
          <button type="button" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-md text-muted hover:bg-raised" aria-label="Copy path" title="Copy path" onClick={copyLocation}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>
          </button>
        </div>
        {isElectron && <div className="flex flex-wrap gap-2">
          <button type="button" className={button} onClick={() => void window.dainikiAPI?.openDataFolder()}>Open data folder</button>
          <button type="button" className={button} onClick={() => void handleChangeLocation()}>Change location</button>
          {storageInfo?.isCustom && <button type="button" className={button} onClick={() => void handleResetLocation()}>Reset to default</button>}
        </div>}
        <p className="text-muted">{isElectron ? 'Saved locally on your device as JSON.' : 'This is a browser storage key, not a file on disk.'}</p>
      </div>
      {notice && <p className="text-muted" role="status">{notice}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-edge pt-4">
        <div><h3 className="font-semibold">Danger zone</h3><p className="mt-0.5 text-muted">Clear saved data and start again with profile setup.</p></div>
        <button type="button" aria-haspopup="dialog" className={`${button} border-danger-edge! text-danger! hover:border-danger!`} onClick={() => setPending('reset')}>Reset workspace</button>
      </div>
    </Section>
    {pending && <Dialog title={pending === 'reset' ? 'Reset workspace?' : 'Replace workspace with this backup?'} close={() => setPending(null)}>
      <p className="text-muted">{pending === 'reset' ? 'This permanently clears this browser’s profile, preferences, tasks, habits, and journal entries. Export a backup first if you want to keep a copy.' : 'Importing replaces this browser’s current workspace data and preferences with the contents of the backup.'}</p>
      <div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" autoFocus className={button} onClick={() => setPending(null)}>Cancel</button><button type="button" className={primary} onClick={confirm}>{pending === 'reset' ? 'Reset workspace' : 'Restore backup'}</button></div>
    </Dialog>}
  </div>
}
