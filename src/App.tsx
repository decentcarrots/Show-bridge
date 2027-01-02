import { useEffect, useReducer, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Copy,
  Download,
  FilePlus2,
  FolderOpen,
  Lightbulb,
  ListMusic,
  LockKeyhole,
  Maximize2,
  MessageSquare,
  Minus,
  Pencil,
  PanelLeft,
  PanelBottom,
  Radio,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Theater,
  Trash2,
  Undo2,
  Volume2,
  X,
} from 'lucide-react'
import { toast, Toaster } from 'sonner'
import { OscSettings } from './components/OscSettings'
import { CueActionEditor } from './components/CueActionEditor'
import { RunningCues } from './components/RunningCues'
import { initialControl, validateAction, type ControlState } from './lib/control'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from '@/components/ui/empty'
import { cn } from '@/lib/utils'
import {
  blankShow,
  deskFor,
  deskReducer,
  formatTime,
  MAX_FILE_BYTES,
  newCue,
  parseShow,
  STORAGE_KEY,
  type Cue,
  type CueType,
  cueTypes,
  type Desk,
  type Show,
} from '@/lib/show'

const typeIcons = {
  QLab: Play,
  X32: Volume2,
  OSC: Radio,
  Lighting: Lightbulb,
  Sound: Volume2,
  Stage: Theater,
  Note: MessageSquare,
}
let recoveryError = ''
function loadDesk() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return deskFor(saved ? parseShow(saved) : blankShow())
  } catch {
    recoveryError =
      'Your saved workspace could not be read. Saving is paused to protect the original data. Open a valid show file or start a new show.'
    return deskFor(blankShow())
  }
}
function CueIcon({ type }: { type: CueType }) {
  const Icon = typeIcons[type]
  return (
    <span className={cn('cue-icon', type.toLowerCase())}>
      <Icon size={16} aria-hidden="true" />
    </span>
  )
}
function Clock({ started }: { started: number | null }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (started === null) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [started])
  return (
    <span className="timer" aria-label="Elapsed show time">
      {formatTime(started === null ? 0 : (now - started) / 1000)}
    </span>
  )
}
type Modal = 'help' | 'edit' | 'add' | 'rename' | 'new' | 'reset' | 'import' | null
export default function App() {
  const [desk, dispatch] = useReducer(deskReducer, undefined, loadDesk)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [inspectorOpen, setInspectorOpen] = useState(true)
  const [inspectorTab, setInspectorTab] = useState<'cue' | 'action' | 'notes'>('cue')
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const [saveMenuOpen, setSaveMenuOpen] = useState(false)
  useEffect(() => {
    if (!saveMenuOpen) return
    const close = (event: PointerEvent) => {
      if (!(event.target as HTMLElement).closest('.save-menu-wrap')) setSaveMenuOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [saveMenuOpen])
  const [activeWidth, setActiveWidth] = useState(() => Math.min(480, Math.max(220, Number(localStorage.getItem('show-bridge.active-width')) || 286)))
  const [inspectorHeight, setInspectorHeight] = useState(() => Math.min(400, Math.max(120, Number(localStorage.getItem('show-bridge.inspector-height')) || 172)))
  useEffect(() => { localStorage.setItem('show-bridge.active-width', String(activeWidth)) }, [activeWidth])
  useEffect(() => { localStorage.setItem('show-bridge.inspector-height', String(inspectorHeight)) }, [inspectorHeight])
  const [controlState, setControlState] = useState<ControlState>(initialControl)
  const [sending, setSending] = useState(false)
  const [recentCalls, setRecentCalls] = useState<Array<{ key: string; number: string; name: string; time: number; testSeconds: number }>>([])
  const sendingRef = useRef(false)
  useEffect(() => {
    const bridge = window.showBridge
    if (!bridge?.onOscState) return
    let mounted = true
    const unsubscribe = bridge.onOscState((s) => {
      if (mounted) setControlState(s)
    })
    void bridge.oscState().then((s) => {
      if (mounted) setControlState(s)
    })
    return () => {
      mounted = false
      unsubscribe()
    }
  }, [])
  const [mode, setMode] = useState(false)
  const [modal, setModal] = useState<Modal>(null)
  const [draft, setDraft] = useState<Cue | null>(null)
  const [inspectorDraft, setInspectorDraft] = useState<Cue | null>(null)
  const [pendingShow, setPendingShow] = useState<Show | null>(null)
  const [history, setHistory] = useState<Desk[]>([])
  const [started, setStarted] = useState<number | null>(null)
  const [storageError, setStorageError] = useState(recoveryError)
  const [saved, setSaved] = useState(false)
  const [fileBusy, setFileBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [selection, setSelection] = useState<string[]>([])
  const selectionAnchor = useRef<string | null>(null)
  const lastDeleteShortcut = useRef(0)
  const selectedRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const selected = desk.show.cues.find((c) => c.id === desk.selected)
  useEffect(() => { setInspectorDraft(selected ? { ...selected } : null) }, [selected])
  const last = desk.show.cues.find((c) => c.id === desk.last)
  const index = desk.show.cues.findIndex((c) => c.id === desk.selected)
  const following = desk.show.cues[index + 1]
  const count = desk.show.cues.length
  const progress = count ? (desk.called.length / count) * 100 : 0
  const actions = useRef({
    go: () => {},
    save: () => {},
    add: () => {},
    undo: () => {},
    panic: () => {},
    remove: () => {},
  })
  useEffect(() => {
    if (recoveryError) return
    setSaved(false)
    const persist = () => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(desk.show))
        setSaved(true)
        setStorageError('')
      } catch {
        setStorageError('Local save failed. Export your show to keep a copy.')
        setSaved(false)
      }
    }
    persist()
  }, [desk.show])
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }, [desk.selected])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (saveMenuOpen) {
        if (event.key === 'Escape') { event.preventDefault(); setSaveMenuOpen(false) }
        return
      }
      if (
        modal ||
        document.querySelector('[role="dialog"]') ||
        fileBusy ||
        event.isComposing ||
        target.closest('input,textarea,select,[contenteditable="true"],[role="dialog"]')
      )
        return
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        actions.current.save()
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (!mode) actions.current.undo()
        return
      }
      if (event.metaKey && !event.ctrlKey && !event.altKey && (event.key === 'Delete' || event.code === 'Delete' || event.key === 'Del')) {
        event.preventDefault()
        if (event.repeat || performance.now() - lastDeleteShortcut.current < 100) return
        lastDeleteShortcut.current = performance.now()
        if (!mode) actions.current.remove()
        else toast('Turn off Show mode to delete cues')
        return
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (event.code === 'Space') {
        // Native buttons retain Space activation. GO and cue rows opt into the show shortcut.
        if (target.closest('button:not([data-show-key])')) return
        event.preventDefault()
        if (!event.repeat) actions.current.go()
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        dispatch({ type: 'step', direction: event.key === 'ArrowDown' ? 1 : -1 })
        listRef.current?.focus()
      } else if (event.key === 'Escape' && !event.repeat) {
        actions.current.panic()
      } else if (event.key === '?' && !event.repeat) {
        setModal('help')
      } else if (event.key.toLowerCase() === 'n' && !event.repeat && !mode) {
        actions.current.add()
      }
    }
    const unsubscribe = window.showBridge?.onDeleteShortcut?.(() => {
      const target = document.activeElement || document.body
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', code: 'Delete', ctrlKey: true, bubbles: true, cancelable: true }))
    })
    window.addEventListener('keydown', onKey, true)
    return () => { window.removeEventListener('keydown', onKey, true); unsubscribe?.() }
  }, [modal, mode, fileBusy, saveMenuOpen])
  useEffect(() => {
    void window.showBridge
      ?.setShowMode(mode)
      .catch(() => toast.error('Could not enable desktop show safeguards.'))
  }, [mode])
  const checkpoint = () => setHistory((h) => [...h.slice(-29), desk])
  function editShow(show: Show, id?: string | null) {
    try {
      parseShow(JSON.stringify(show))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Invalid show')
      return
    }
    checkpoint()
    dispatch({ type: 'edit', show, selected: id })
    setModal(null)
  }
  function undo() {
    const previous = history.at(-1)
    if (!previous || mode) return
    dispatch({ type: 'edit', show: previous.show, selected: previous.selected })
    setHistory((h) => h.slice(0, -1))
    toast('Edit undone')
  }
  async function panic() {
    try {
      await window.showBridge?.oscPanic()
      toast('Panic requested. GO remains available.')
    } catch (e) {
      toast.error(String(e))
    }
  }
  async function go() {
    if (!selected || modal || fileBusy || sendingRef.current) return
    sendingRef.current = true
    setSending(true)
    try {
      if (selected.action) {
        if (!window.showBridge?.oscExecute)
          throw new Error('Network cues require the desktop app and a configured connection')
        const result = (await window.showBridge.oscExecute(selected.action, selected.name)) as {
          cancelled?: boolean
        }
        if (result?.cancelled) return
      }
      if (started === null) setStarted(Date.now())
      dispatch({ type: 'go', id: selected.id })
      if (selected.testSeconds) setRecentCalls((calls) => [{ key: crypto.randomUUID(), number: selected.number, name: selected.name, time: Date.now(), testSeconds: selected.testSeconds! }, ...calls].slice(0, 100))
    } catch (e) {
      toast.error(String(e))
    } finally {
      sendingRef.current = false
      setSending(false)
    }
  }
  function add(type: CueType = 'Note') {
    if (mode || count >= 1000) return
    const cue = newCue(String(count + 1))
    cue.type = type
    const cues = [...desk.show.cues]
    cues.splice(index < 0 ? count : index + 1, 0, cue)
    editShow({ ...desk.show, cues }, cue.id)
    setInspectorOpen(true)
    setInspectorTab('action')
    setAddMenuOpen(false)
  }
  function saveInspector() {
    if (!selected || !inspectorDraft || mode) return
    const cue = { ...inspectorDraft, name: inspectorDraft.name.trim(), number: inspectorDraft.number.trim() }
    if (!cue.name || !cue.number) { toast.error('Cue number and name are required.'); return }
    editShow({ ...desk.show, cues: desk.show.cues.map((item) => item.id === cue.id ? cue : item) }, cue.id)
  }
  function edit() {
    if (!selected || mode) return
    setDraft({ ...selected })
    setModal('edit')
  }
  function reset() {
    dispatch({ type: 'reset' })
    setStarted(null)
    setRecentCalls([])
    setModal(null)
    listRef.current?.focus()
  }
  function replace(show: Show) {
    recoveryError = ''
    setStorageError('')
    dispatch({ type: 'replace', show })
    setHistory([])
    setStarted(null)
    setRecentCalls([])
    setPendingShow(null)
    setModal(null)
  }
  async function save() {
    if (fileBusy) return
    setFileBusy(true)
    try {
      const text = JSON.stringify(desk.show, null, 2)
      if (window.showBridge) {
        if (await window.showBridge.save(text, desk.show.name)) toast.success('Show exported')
      } else {
        const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
        const a = document.createElement('a')
        a.href = url
        a.download = `${desk.show.name.replace(/[^a-z0-9 _-]/gi, '') || 'show'}.showbridge.json`
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
        toast.success('Show exported')
      }
    } catch {
      toast.error('Export failed. Your current show is still open.')
    } finally {
      setFileBusy(false)
    }
  }
  actions.current = { go, save, add, undo, panic, remove }
  async function importFile(file: File | undefined) {
    if (!file || mode) return
    try {
      if (file.size > MAX_FILE_BYTES) throw new Error('Show files must be smaller than 2 MB.')
      const show = parseShow(await file.text())
      setPendingShow(show)
      setModal('import')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not read this file.')
    }
  }
  function move(direction: 1 | -1) {
    if (!selected || mode || index + direction < 0 || index + direction >= count) return
    const cues = [...desk.show.cues]
    ;[cues[index], cues[index + direction]] = [cues[index + direction], cues[index]]
    editShow({ ...desk.show, cues })
  }
  function duplicate() {
    if (!selected || mode || count >= 1000) return
    const cue = {
      ...selected,
      id: crypto.randomUUID(),
      number: `${selected.number.slice(0, 14)}c`,
      name: `${selected.name.slice(0, 113)} (copy)`,
    }
    const cues = [...desk.show.cues]
    cues.splice(index + 1, 0, cue)
    editShow({ ...desk.show, cues }, cue.id)
    toast('Cue duplicated')
  }
  function remove() {
    if (!selected || mode) return
    const deleting = new Set(selection.includes(selected.id) ? selection : [selected.id])
    const cues = desk.show.cues.filter((c) => !deleting.has(c.id))
    setSelection([])
    editShow({ ...desk.show, cues }, cues[Math.min(index, cues.length - 1)]?.id ?? null)
    toast('Cue deleted', { action: { label: 'Undo', onClick: () => actions.current.undo() } })
  }
  function submitCue(event: FormEvent) {
    event.preventDefault()
    if (!draft || !draft.name.trim() || !draft.number.trim()) return
    try { if (draft.action) validateAction(draft.action) } catch (error) { toast.error(String(error)); return }
    const cue = { ...draft, name: draft.name.trim(), number: draft.number.trim() }
    const cues = [...desk.show.cues]
    if (modal === 'add') cues.splice(index < 0 ? count : index + 1, 0, cue)
    else {
      const pos = cues.findIndex((c) => c.id === cue.id)
      if (pos >= 0) cues[pos] = cue
    }
    editShow({ ...desk.show, cues }, cue.id)
  }
  return (
    <div className={cn('app-shell', mode && 'show-mode', !sidebarOpen && 'sidebar-collapsed', !inspectorOpen && 'inspector-closed')} style={{ '--active-width': `${activeWidth}px`, '--inspector-height': `${inspectorHeight}px` } as CSSProperties}>
      <a href="#cue-list" className="skip-link">
        Skip to cue list
      </a>
      <aside id="workspace-sidebar" className="sidebar" aria-label="Workspace">
        <div className="brand">
          <img src="./icon.svg" alt="" />
          <span>
            show bridge<span className="brand-dot">.</span>
          </span>
        </div>
        <div className="workspace-label">
          WORKSPACE <Badge variant="outline">1.0</Badge>
        </div>
        <div className="workspace-item">
          <span className="workspace-avatar">{desk.show.name.slice(0, 1).toUpperCase()}</span>
          <div>
            <strong title={desk.show.name}>{desk.show.name}</strong>
            <span>Local workspace</span>
          </div>
        </div>
        <div className="nav-label">YOUR SHOW</div>
        <div className="nav-current">
          <ClipboardList size={16} />
          <span>Main cue list</span>
          <span className="nav-count">{count}</span>
        </div>
        <div className="sidebar-bottom">
          <div className="local-note">
            <ShieldCheck size={16} />
            <div>
              Yours, locally.<p>No account. No connection needed.</p>
            </div>
          </div>
          <Separator />
          <Button
            aria-label="Workspace help"
            title="Quick guide"
            variant="ghost"
            onClick={() => setModal('help')}
          >
            <CircleHelp data-icon="inline-start" />
            Quick guide <kbd>?</kbd>
          </Button>
          <p className="version-label">
            SHOW BRIDGE <span>LINUX · v2.0.5</span>
          </p>
        </div>
      </aside>
      <RunningCues transport={<>
            {window.showBridge?.customTitlebar && <div className="window-controls" aria-label="Window controls">
              <Button variant="ghost" size="icon-sm" aria-label="Minimize window" onClick={() => void window.showBridge?.windowAction('minimize')}><Minus /></Button>
              <Button variant="ghost" size="icon-sm" aria-label="Maximize window" onClick={() => void window.showBridge?.windowAction('maximize')}><Maximize2 /></Button>
              <Button variant="ghost" size="icon-sm" aria-label="Close window" onClick={() => void window.showBridge?.windowAction('close')}><X /></Button>
            </div>}
      </>} state={controlState} recentCalls={recentCalls} onDismiss={(key) => setRecentCalls((calls) => calls.filter((cue) => cue.key !== key))} />
      <div className="active-resizer" role="separator" aria-label="Resize active cues panel" aria-orientation="vertical" aria-valuemin={220} aria-valuemax={480} aria-valuenow={activeWidth} tabIndex={0} onKeyDown={(event) => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); setActiveWidth((width) => Math.min(480, Math.max(220, width + (event.key === 'ArrowLeft' ? 16 : -16)))) } }} onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); event.preventDefault() }} onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) setActiveWidth(Math.min(480, Math.max(220, window.innerWidth - event.clientX))) }} />
      <main tabIndex={-1}>
        <header className="topbar">
          <div className="breadcrumb">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
              aria-expanded={sidebarOpen}
              aria-controls="workspace-sidebar"
              onClick={() => setSidebarOpen(!sidebarOpen)}
            >
              <PanelLeft />
            </Button>
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>Main cue list</strong>
          </div>
          <div className="window-title"><h1><button type="button" title="Rename show" disabled={mode} onClick={() => setModal('rename')}>{desk.show.name}</button></h1><span>— Show Bridge</span><Button variant="ghost" size="icon-sm" aria-label="Rename show" disabled={mode} onClick={() => setModal('rename')}><Pencil size={13} /></Button></div>
          <div className="topbar-actions">
            {!mode && <div className="save-menu-wrap">
              <Button variant="outline" size="sm" aria-expanded={saveMenuOpen} aria-controls="save-menu" onClick={() => setSaveMenuOpen(!saveMenuOpen)}><Download data-icon="inline-start" /> Save</Button>
              {saveMenuOpen && <div id="save-menu" className="save-menu">
                <Button variant="ghost" onClick={() => { setSaveMenuOpen(false); void save() }} disabled={fileBusy}><Download data-icon="inline-start" /> Export show</Button>
                <Button variant="ghost" onClick={() => { setSaveMenuOpen(false); fileRef.current?.click() }}><FolderOpen data-icon="inline-start" /> Open show</Button>
                <Button variant="ghost" onClick={() => { setSaveMenuOpen(false); setModal('new') }}><FilePlus2 data-icon="inline-start" /> New show</Button>
              </div>}
            </div>}
            <span className={cn('save-status', storageError && 'save-error')}>
              <span />
              {storageError ? 'Save needs attention' : saved ? 'Saved locally' : 'Saving…'}
            </span>
            <Button
              className="mobile-help"
              variant="ghost"
              size="icon-sm"
              aria-label="Quick guide"
              onClick={() => setModal('help')}
            >
              <CircleHelp />
            </Button>

          </div>
        </header>
        <section className="show-heading">
          <div>
            <div className="eyebrow">THE CUE DESK</div>
            <div className="title-line">
              <h1>{desk.show.name}</h1>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Rename show"
                onClick={() => setModal('rename')}
                disabled={mode}
              >
                <Pencil />
              </Button>
            </div>
            <p>{desk.show.subtitle || 'Main cue list'}</p>
          </div>
          <div className="show-clock">
            <span>SHOW TIME</span>
            <Clock started={started} />
          </div>
        </section>
        {storageError && (
          <Alert variant="destructive" className="storage-alert">
            <AlertTitle>Workspace save needs attention</AlertTitle>
            <AlertDescription>{storageError}</AlertDescription>
          </Alert>
        )}
        <section
          className={cn('standby-strip', desk.held && 'is-held')}
          aria-label="Playback controls"
        >
          <div className="standby-content">
            <div className="eyebrow">
              <span className="live-dot" />
              {desk.held
                ? 'ON HOLD'
                : selected
                  ? 'STANDING BY'
                  : count
                    ? 'END OF SHOW'
                    : 'READY WHEN YOU ARE'}
            </div>
            <div className="standby-title">
              <span className="standby-number">{selected?.number ?? '—'}</span>
              <h2 data-testid="standby-name">
                {selected?.name ?? (count ? 'That’s a wrap.' : 'Your first cue starts here.')}
              </h2>
            </div>
            <p>
              {desk.held
                ? 'GO is paused. Resume when you are ready.'
                : selected?.notes ||
                  (count
                    ? 'Select any cue to run it again. Running cues continue.'
                    : 'Add a cue to build your running order.')}
            </p>
          </div>
          {mode && (
            <select
              className="show-cue-picker"
              aria-label="Select cue to run"
              value={desk.selected || ''}
              onChange={(e) => dispatch({ type: 'select', id: e.target.value || null })}
            >
              <option value="">End of list / select a cue</option>
              {desk.show.cues.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.number} · {c.name}
                </option>
              ))}
            </select>
          )}
          <div className="transport">
            <Button
              variant="go"
              data-show-key="true"
              disabled={!selected || sending || fileBusy}
              onClick={() => {
                go()
                listRef.current?.focus()
              }}
              aria-label="GO — call selected cue"
            >
              <Play data-icon="inline-start" fill="currentColor" />
              <span>GO</span>
              <kbd>space</kbd>
            </Button>

          </div>
        </section>
        <div className="desk-body">
          <section className="cue-panel" aria-label="Cue workspace">
            <div className="list-toolbar">
              <div className="list-title">
                <ListMusic size={17} />
                <h2>Main cue list</h2>
                <Badge variant="secondary">{count}</Badge>
              </div>
              <div className="toolbar-actions">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Undo last edit"
                  title="Undo last edit (Ctrl Z)"
                  disabled={!history.length || mode}
                  onClick={undo}
                >
                  <Undo2 />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Reset run"
                  title="Reset run"
                  disabled={!count || mode}
                  onClick={() => (desk.called.length ? setModal('reset') : reset())}
                >
                  <RotateCcw />
                </Button>
                <Button variant="outline" size="sm" aria-expanded={addMenuOpen} aria-haspopup="menu" onClick={() => setAddMenuOpen(!addMenuOpen)} disabled={mode || count >= 1000}>
                  <Plus data-icon="inline-start" />
                  Add cue
                </Button>
                {addMenuOpen && <div className="save-menu cue-type-menu" role="menu" aria-label="Choose cue type">
                  {cueTypes.map((type) => <Button key={type} variant="ghost" role="menuitem" onClick={() => add(type)}><CueIcon type={type} />{type}</Button>)}
                </div>}
              </div>
            </div>
            <div className="column-head" aria-hidden="true">
              <span />
              <span>CUE</span>
              <span>NAME</span>
              <span>TYPE</span>
              <span>STATUS</span>
              <span className="notes-column">OPERATOR NOTES</span>
            </div>
            <div
              id="cue-list"
              ref={listRef}
              className="cue-list"
              role={count ? 'listbox' : 'region'}
              tabIndex={0}
              aria-label="Main cue list"
              aria-multiselectable={count ? true : undefined}
              aria-activedescendant={selected ? `cue-${selected.id}` : undefined}
            >
              {desk.show.cues.map((cue) => {
                const active = cue.id === desk.selected
                const called = desk.called.includes(cue.id)
                return (
                  <button
                    key={cue.id}
                    id={`cue-${cue.id}`}
                    ref={active ? selectedRef : undefined}
                    className={cn('cue-row', (selection.includes(desk.selected ?? '') ? selection.includes(cue.id) : active) && 'selected', called && 'called')}
                    role="option"
                    aria-selected={selection.includes(desk.selected ?? '') ? selection.includes(cue.id) : active}
                    aria-label={`Cue ${cue.number}: ${cue.name}, ${cue.type}, ${active ? 'standing by' : called ? 'called' : 'ready'}`}
                    tabIndex={-1}
                    data-show-key="true"
                    onClick={(event) => {
                      if (event.shiftKey && selectionAnchor.current) {
                        const a = desk.show.cues.findIndex(c => c.id === selectionAnchor.current)
                        const b = desk.show.cues.findIndex(c => c.id === cue.id)
                        setSelection(desk.show.cues.slice(Math.min(a, b), Math.max(a, b) + 1).map(c => c.id))
                      } else if (event.ctrlKey || event.metaKey) {
                        const current = selection.includes(desk.selected ?? '') ? selection : desk.selected ? [desk.selected] : []
                        const next = current.includes(cue.id) ? current.filter(id => id !== cue.id) : [...current, cue.id]
                        setSelection(next)
                        selectionAnchor.current = cue.id
                        dispatch({ type: 'select', id: next.includes(cue.id) ? cue.id : next.at(-1) ?? null })
                        listRef.current?.focus()
                        return
                      } else {
                        setSelection([cue.id])
                        selectionAnchor.current = cue.id
                      }
                      dispatch({ type: 'select', id: cue.id })
                      listRef.current?.focus()
                    }}
                    onDoubleClick={() => {
                      if (!mode) {
                        setDraft({ ...cue })
                        setModal('edit')
                      }
                    }}
                  >
                    <span className="row-pointer">
                      {active ? (
                        <Play size={12} fill="currentColor" />
                      ) : called ? (
                        <Check size={14} />
                      ) : null}
                    </span>
                    <span className="cue-number">{cue.number}</span>
                    <span className="cue-name">
                      <CueIcon type={cue.type} />
                      <span>{cue.name}</span>
                    </span>
                    <span className="department">
                      {cue.action?.target.toUpperCase() || cue.type}
                    </span>
                    <span className={cn('cue-status', active && 'standby')}>
                      {active ? 'Standby' : called ? 'Called' : 'Ready'}
                    </span>
                    <span className="notes-column cue-note" title={cue.notes}>
                      {cue.notes || '—'}
                    </span>
                  </button>
                )
              })}
              {!count && (
                <Empty>
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <ClipboardList />
                    </EmptyMedia>
                    <EmptyTitle>A clear stage.</EmptyTitle>
                    <EmptyDescription>
                      Add your first cue, then press Space to work through the show.
                    </EmptyDescription>
                  </EmptyHeader>
                  <Button onClick={() => add()} disabled={mode}>
                    <Plus />
                    Add first cue
                  </Button>
                </Empty>
              )}
            </div>
            <div className="list-bottom">
              <span>
                {desk.called.length} of {count} cues called
              </span>
              <span>
                {mode ? (
                  <>
                    <LockKeyhole size={12} /> Editing locked
                  </>
                ) : (
                  <>Click to select · Double-click to edit</>
                )}
              </span>
            </div>
            <div
              className="run-progress"
              role="progressbar"
              aria-label="Cues called"
              aria-valuemin={0}
              aria-valuemax={count || 1}
              aria-valuenow={desk.called.length}
            >
              <div style={{ width: `${progress}%` }} />
            </div>
            <div className="last-called">
              <div className="eyebrow">LAST CALLED</div>
                <div>
                  {last ? (
                    <>
                      <span className="called-check">
                        <Check size={14} />
                      </span>
                      <span className="mono">{last.number}</span>
                      <strong>{last.name}</strong>
                      <span className="muted">{last.type}</span>
                    </>
                  ) : (
                    <span className="muted">Press Space to call or run the selected cue.</span>
                  )}
                </div>
            </div>
          </section>
          <aside id="cue-inspector" className="inspector" aria-label="Cue inspector">
            <div className="inspector-resizer" role="separator" aria-label="Resize cue details panel" aria-orientation="horizontal" aria-valuemin={120} aria-valuemax={400} aria-valuenow={inspectorHeight} tabIndex={0} onKeyDown={(event) => { if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); setInspectorHeight((height) => Math.min(400, Math.max(120, height + (event.key === 'ArrowUp' ? 16 : -16)))) } }} onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); event.preventDefault() }} onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) setInspectorHeight(Math.min(400, Math.max(120, window.innerHeight - event.clientY - 18))) }} />
            <div className="inspector-header">
              <h2>Inspector</h2>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Edit selected cue"
                onClick={edit}
                disabled={!selected || mode}
              >
                <Pencil />
              </Button>
            </div>
            <div className="inspector-tabs" role="tablist" aria-label="Cue inspector sections">
              {(['cue', 'action', 'notes'] as const).map((tab) => <button key={tab} type="button" role="tab" aria-selected={inspectorTab === tab} onClick={() => setInspectorTab(tab)}>{tab === 'cue' ? 'Cue' : tab === 'action' ? 'Action' : 'Notes'}</button>)}
            </div>
            {selected ? (
              <>
                {inspectorTab === 'cue' && <>
                <div className="inspector-cue">
                  <CueIcon type={selected.type} />
                  <span>CUE {selected.number}</span>
                  <Badge variant="outline">Standby</Badge>
                </div>
                <h3>{selected.name}</h3>
                {!mode && !modal && inspectorDraft?.id === selected.id && <div className="inspector-form">
                  <Field><FieldLabel htmlFor="inspector-number">Cue number</FieldLabel><Input id="inspector-number" maxLength={16} value={inspectorDraft.number} onChange={(event) => setInspectorDraft({ ...inspectorDraft, number: event.target.value })} /></Field>
                  <Field><FieldLabel htmlFor="inspector-name">Cue name</FieldLabel><Input id="inspector-name" maxLength={120} value={inspectorDraft.name} onChange={(event) => setInspectorDraft({ ...inspectorDraft, name: event.target.value })} /></Field>
                  <Button size="sm" onClick={saveInspector}>Save cue</Button>
                </div>}
                <div className="detail-label">CUE ACTION</div>
                <p className="detail-value">
                  {selected.action
                    ? `${selected.action.target.toUpperCase()} · ${selected.action.address}`
                    : `${selected.type} · Manual call`}
                </p>
                </>}
                {inspectorTab === 'action' && <>
                <div className="inspector-cue"><CueIcon type={selected.type} /><span>{selected.type.toUpperCase()}</span></div>
                <h3>{selected.name}</h3>
                <div className="detail-label">CUE ACTION</div>
                <p className="detail-value">{selected.action ? `${selected.action.target.toUpperCase()} · ${selected.action.address}` : selected.testSeconds ? `Timed test · ${selected.testSeconds} seconds` : `${selected.type} · Manual call`}</p>
                {!mode && !modal && inspectorDraft?.id === selected.id && <div className="inspector-form">
                  <CueActionEditor key={selected.id} cueType={inspectorDraft.type} onCueType={(type) => setInspectorDraft((current) => current ? { ...current, type } : current)} action={inspectorDraft.action} testSeconds={inspectorDraft.testSeconds} onTestSeconds={(testSeconds) => setInspectorDraft((current) => current ? { ...current, testSeconds } : current)} onChange={(action) => setInspectorDraft((current) => current ? { ...current, action } : current)} />
                  <Button size="sm" onClick={saveInspector}>Save action</Button>
                </div>}
                <Button variant="outline" size="sm" onClick={edit} disabled={mode}>Configure action</Button>
                </>}
                {inspectorTab === 'notes' && <>
                <div className="inspector-cue"><CueIcon type={selected.type} /><span>CUE {selected.number}</span></div>
                <h3>{selected.name}</h3>
                <div className="detail-label notes-label"><MessageSquare size={13} /> OPERATOR NOTES</div>
                <p className="operator-notes">{selected.notes || 'No notes for this cue. Add a reminder with the edit button.'}</p>
                {!mode && !modal && inspectorDraft?.id === selected.id && <div className="inspector-form"><Field><FieldLabel htmlFor="inspector-notes">Operator notes</FieldLabel><Textarea id="inspector-notes" maxLength={4000} value={inspectorDraft.notes} onChange={(event) => setInspectorDraft({ ...inspectorDraft, notes: event.target.value })} /></Field><Button size="sm" onClick={saveInspector}>Save notes</Button></div>}
                <Button variant="outline" size="sm" onClick={edit} disabled={mode}>Edit cue and notes</Button>
                </>}
                {inspectorTab === 'cue' && <>
                <Separator />
                <div className="detail-label notes-label">
                  <MessageSquare size={13} /> OPERATOR NOTES
                </div>
                <p className="operator-notes">
                  {selected.notes || 'No notes for this cue. Add a reminder with the edit button.'}
                </p>
                <div className="cue-tools">
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label="Move cue up"
                    onClick={() => move(-1)}
                    disabled={mode || index <= 0}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label="Move cue down"
                    onClick={() => move(1)}
                    disabled={mode || index >= count - 1}
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label="Duplicate cue"
                    onClick={duplicate}
                    disabled={mode || count >= 1000}
                  >
                    <Copy />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Delete cue"
                    onClick={remove}
                    disabled={mode}
                  >
                    <Trash2 />
                  </Button>
                </div>
                <div className="up-next">
                  <div className="eyebrow">
                    FOLLOWING THIS CUE <ArrowUpRight size={13} />
                  </div>
                  <p>
                    {following ? (
                      <>
                        <span>{following.number}</span>
                        {following.name}
                      </>
                    ) : (
                      'End of cue list'
                    )}
                  </p>
                </div>
                </>}
              </>
            ) : (
              <div className="inspector-empty">
                <Check size={28} />
                <h3>{count ? 'All set.' : 'Make it your show.'}</h3>
                <p>
                  {count
                    ? 'Select any cue to return to it, or reset the run for another rehearsal.'
                    : 'Build your cue list and keep your operator notes close at hand.'}
                </p>
              </div>
            )}
          </aside>
        </div>
      </main>
      <div className="desk-corners">
        <Button variant={mode ? 'secondary' : 'outline'} size="sm" aria-pressed={mode}
          onClick={() => { setMode(!mode); setSaveMenuOpen(false); document.querySelector('main')?.focus() }}>
          {mode ? <LockKeyhole data-icon="inline-start" /> : <ShieldCheck data-icon="inline-start" />}
          {mode ? 'Show mode on' : 'Show mode'}
        </Button>
        {!mode && <Button variant={inspectorOpen ? 'secondary' : 'outline'} size="sm" aria-label="Inspector" aria-pressed={inspectorOpen} aria-controls="cue-inspector" onClick={() => setInspectorOpen(!inspectorOpen)}><PanelBottom data-icon="inline-start" />Inspector</Button>}
        {!mode && <div className="corner-settings">
          <OscSettings state={controlState} />
        </div>}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept=".json,.showbridge"
        aria-label="Import show file"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          void importFile(event.target.files?.[0])
          event.target.value = ''
        }}
      />
      <Dialog
        open={modal !== null}
        onOpenChange={(open) => {
          if (!open) setModal(null)
        }}
      >
        <DialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            listRef.current?.focus()
          }}
        >
          {(modal === 'edit' || modal === 'add') && draft && (
            <form onSubmit={submitCue}>
              <DialogHeader>
                <DialogTitle>{modal === 'add' ? 'Add a cue' : 'Edit cue'}</DialogTitle>
                <DialogDescription>
                  Give your operator exactly what they need at the right moment.
                </DialogDescription>
              </DialogHeader>
              <FieldGroup className="my-6 gap-4">
                <div className="form-pair">
                  <Field>
                    <FieldLabel htmlFor="cue-number">Cue number</FieldLabel>
                    <Input
                      id="cue-number"
                      value={draft.number}
                      maxLength={16}
                      required
                      onChange={(e) => setDraft({ ...draft, number: e.target.value })}
                    />
                  </Field>

                </div>
                <Field>
                  <FieldLabel htmlFor="cue-name">Cue name</FieldLabel>
                  <Input
                    id="cue-name"
                    autoFocus
                    value={draft.name}
                    maxLength={120}
                    required
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="cue-notes">Operator notes</FieldLabel>
                  <Textarea
                    id="cue-notes"
                    value={draft.notes}
                    maxLength={4000}
                    rows={4}
                    placeholder="When to call it. What to watch for."
                    onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                  />
                </Field>
                <CueActionEditor
                  key={draft.id}
                  cueType={draft.type}
                  onCueType={(type) => setDraft(current => current ? { ...current, type } : current)}
                  action={draft.action}
                  testSeconds={draft.testSeconds}
                  onTestSeconds={(testSeconds) => setDraft((current) => current ? { ...current, testSeconds } : current)}
                  onChange={(action) => setDraft((current) => current ? { ...current, action } : current)}
                />
              </FieldGroup>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setModal(null)}>
                  Cancel
                </Button>
                <Button type="submit">{modal === 'add' ? 'Add cue' : 'Save changes'}</Button>
              </DialogFooter>
            </form>
          )}
          {modal === 'rename' && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const data = new FormData(e.currentTarget)
                const name = String(data.get('name')).trim()
                if (name)
                  editShow({ ...desk.show, name, subtitle: String(data.get('subtitle')).trim() })
              }}
            >
              <DialogHeader>
                <DialogTitle>Show details</DialogTitle>
                <DialogDescription>
                  A name and a little context for your workspace.
                </DialogDescription>
              </DialogHeader>
              <FieldGroup className="my-6 gap-4">
                <Field>
                  <FieldLabel htmlFor="show-name">Show name</FieldLabel>
                  <Input
                    name="name"
                    id="show-name"
                    defaultValue={desk.show.name}
                    required
                    maxLength={120}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="show-subtitle">Subtitle</FieldLabel>
                  <Input
                    name="subtitle"
                    id="show-subtitle"
                    defaultValue={desk.show.subtitle}
                    maxLength={160}
                  />
                </Field>
              </FieldGroup>
              <DialogFooter>
                <Button type="submit">Save details</Button>
              </DialogFooter>
            </form>
          )}
          {(modal === 'new' || modal === 'import' || modal === 'reset') && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {modal === 'reset'
                    ? 'Take it from the top?'
                    : modal === 'import'
                      ? `Open “${pendingShow?.name}”?`
                      : 'Start a new show?'}
                </DialogTitle>
                <DialogDescription>
                  {modal === 'reset'
                    ? 'This clears the called markers and show timer. Your cue list stays intact.'
                    : 'This replaces your current workspace and resets the run. Export your current show first if you want to keep a separate copy.'}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setModal(null)}>
                  Cancel
                </Button>
                {modal !== 'reset' && (
                  <Button variant="outline" onClick={save} disabled={fileBusy}>
                    Export current show
                  </Button>
                )}
                <Button
                  disabled={fileBusy}
                  onClick={() =>
                    modal === 'reset'
                      ? reset()
                      : replace(modal === 'import' && pendingShow ? pendingShow : blankShow())
                  }
                >
                  {modal === 'reset'
                    ? 'Reset run'
                    : modal === 'import'
                      ? 'Open show'
                      : 'Create new show'}
                </Button>
              </DialogFooter>
            </>
          )}
          {modal === 'help' && (
            <>
              <DialogHeader>
                <DialogTitle>Your show. One cue at a time.</DialogTitle>
                <DialogDescription>
                  Show Bridge is a local cue-calling desk, inspired by the flow of QLab.
                </DialogDescription>
              </DialogHeader>
              <div className="help-keys">
                <p>
                  <kbd>Space</kbd>
                  <span>Call the selected cue and move down.</span>
                </p>
                <p>
                  <kbd>↑ ↓</kbd>
                  <span>Select a cue without calling it.</span>
                </p>
                <p>
                  <kbd>Esc</kbd>
                  <span>Panic QLab and cancel X32 fader ramps. GO remains available.</span>
                </p>
                <p>
                  <kbd>N</kbd>
                  <span>Add a cue in edit mode.</span>
                </p>
                <p>
                  <kbd>Ctrl S</kbd>
                  <span>Export a portable show file.</span>
                </p>
                <p>
                  <kbd>Ctrl Z</kbd>
                  <span>Undo the last cue-list edit.</span>
                </p>
                <p><kbd>Ctrl Delete</kbd><span>Delete the selected cue.</span></p>
              </div>
              <p className="help-copy">
                Show mode locks editing and, in the desktop app, keeps the display awake. Space does
                not call cues while you type, in a dialog, or while a regular button has keyboard
                focus. Click the cue list to return to show shortcuts.
              </p>
              <Alert>
                <AlertTitle>Cue calling, kept simple</AlertTitle>
                <AlertDescription>
                  Configure QLab commands, X32 fader fades or advanced OSC messages per cue. QLab
                  handles all audio playback; Show Bridge plays no media locally. Edits save on this
                  device; export a show file for backups or another computer. Reopening starts a
                  fresh run.
                </AlertDescription>
              </Alert>
              <div className="mobile-files">
                <Button variant="outline" onClick={() => setModal('new')} disabled={mode}>
                  New show
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setModal(null)
                    fileRef.current?.click()
                  }}
                  disabled={mode}
                >
                  Open show
                </Button>
                <Button variant="outline" onClick={save}>
                  Export show
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
      <div className="sr-only" role="status" aria-live="polite">
        {desk.held
          ? 'Cue calling on hold.'
          : last
            ? `Called ${last.number}: ${last.name}. ${selected ? `Standing by ${selected.number}: ${selected.name}.` : 'End of show.'}`
            : 'Ready to call cues.'}
      </div>
      <Toaster theme="dark" position="bottom-center" visibleToasts={3} expand={false} closeButton />
    </div>
  )
}
