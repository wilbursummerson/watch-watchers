import { Component, useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { buildDataset, type ChatSource } from './domain/dataset.ts'
import { buildPairings } from './domain/pairings.ts'
import type { Dataset } from './domain/types.ts'
import { activePairingIds, useCrm } from './state/crm.ts'
import { loadFolderExports, loadPickedFiles, type LoadResult } from './state/exports.ts'
import { NO_FILTERS, VIEWS, WorkspaceContext, type RecordLink, type View, type Workspace } from './state/workspace.ts'
import { Drawer } from './ui/drawers/Drawer.tsx'
import { AddExportButton, LoadErrors, LoadScreen, useFileDrop } from './ui/LoadScreen.tsx'
import { Search } from './ui/Search.tsx'
import { Inventory } from './ui/views/Inventory.tsx'
import { Market } from './ui/views/Market.tsx'
import { MyStock } from './ui/views/MyStock.tsx'
import { Overview } from './ui/views/Overview.tsx'
import { Pairings } from './ui/views/Pairings.tsx'
import { People } from './ui/views/People.tsx'

// View ids stay as they were so old links and bookmarks still open the right page.
const PAGES: Record<View, { label: string; Page: () => ReactNode }> = {
  overview: { label: 'Today', Page: Overview },
  mine: { label: 'My stock', Page: MyStock },
  inventory: { label: 'Stock', Page: Inventory },
  pairings: { label: 'Deals', Page: Pairings },
  market: { label: 'Market', Page: Market },
  people: { label: 'Dealers', Page: People },
}

/** Keeps one bad record from blanking the whole app. Give it a key so it resets. */
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  override render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className="error" role="alert">
        <p>This part of the app could not be shown: {error.message}</p>
        <button type="button" className="button" onClick={() => this.setState({ error: null })}>
          Try again
        </button>
      </div>
    )
  }
}

function subscribeToHash(listener: () => void) {
  window.addEventListener('hashchange', listener)
  return () => window.removeEventListener('hashchange', listener)
}

function useView(): View {
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash.slice(1))
  return VIEWS.find((view) => view === hash) ?? 'overview'
}

function useExports() {
  const [sources, setSources] = useState<ChatSource[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [loading, setLoading] = useState(true)

  const apply = useCallback((result: LoadResult) => {
    setSources((current) => [...current, ...result.sources])
    setErrors(result.errors)
  }, [])

  useEffect(() => {
    // StrictMode mounts twice, so the abandoned first load must not add its sources.
    let live = true
    loadFolderExports()
      .catch((error: Error): LoadResult => ({ sources: [], errors: [`Project folder: ${error.message}`] }))
      .then((result) => {
        if (!live) return
        apply(result)
        setLoading(false)
      })
    return () => {
      live = false
    }
  }, [apply])

  const addFiles = useCallback(
    async (files: File[]) => {
      const usable = files.filter((file) => /\.(zip|txt)$/i.test(file.name))
      if (usable.length === 0) {
        setErrors(['Choose a WhatsApp export: a .zip or .txt file.'])
        return
      }
      setLoading(true)
      apply(await loadPickedFiles(usable))
      setLoading(false)
    },
    [apply],
  )

  const dismissErrors = useCallback(() => setErrors([]), [])
  return { sources, errors, loading, addFiles, dismissErrors }
}

export function App() {
  const { sources, errors, loading, addFiles, dismissErrors } = useExports()
  const data = useMemo(() => (sources.length > 0 ? buildDataset(sources) : null), [sources])
  useFileDrop(addFiles)

  if (!data || data.messages.length === 0) {
    const problems = data && errors.length === 0 ? ['No messages were found in that export.'] : errors
    return <LoadScreen loading={loading} errors={problems} onFiles={addFiles} />
  }
  return (
    <Shell data={data} loading={loading} onFiles={addFiles}>
      <LoadErrors errors={errors} onDismiss={dismissErrors} />
    </Shell>
  )
}

interface ShellProps {
  data: Dataset
  loading: boolean
  onFiles: (files: File[]) => void
  children: ReactNode
}

function Shell({ data, loading, onFiles, children }: ShellProps) {
  const crm = useCrm()
  const view = useView()
  const [filters, setFilters] = useState(NO_FILTERS)
  const [records, setRecords] = useState<RecordLink[]>([])
  const pairings = useMemo(() => buildPairings(data, { keep: activePairingIds(crm) }), [data, crm])

  const closeDrawer = useCallback(() => setRecords([]), [])
  const back = useCallback(() => setRecords((current) => current.slice(0, -1)), [])
  const open = useCallback((record: RecordLink) => {
    setRecords((current) => {
      const top = current[current.length - 1]
      return top?.kind === record.kind && top.id === record.id ? current : [...current, record]
    })
  }, [])
  const go = useCallback((next: View) => {
    window.location.hash = next
    setRecords([])
  }, [])

  const workspace = useMemo<Workspace>(
    () => ({ data, pairings, crm, filters, setFilters, go, open }),
    [data, pairings, crm, filters, go, open],
  )
  const { Page } = PAGES[view]
  const record = records[records.length - 1]

  return (
    <WorkspaceContext value={workspace}>
      <div className="app">
        <Masthead view={view} loading={loading} onGo={go} onFiles={onFiles} />
        <main className="main">
          {children}
          <ErrorBoundary key={view}>
            <Page />
          </ErrorBoundary>
        </main>
        {record && (
          <Drawer record={record} canGoBack={records.length > 1} onBack={back} onClose={closeDrawer} Boundary={ErrorBoundary} />
        )}
      </div>
    </WorkspaceContext>
  )
}

interface MastheadProps {
  view: View
  loading: boolean
  onGo: (view: View) => void
  onFiles: (files: File[]) => void
}

/** A cut stone: the app's mark. */
function Mark() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
      <path d="M13 2 L24 11 L13 24 L2 11 Z" fill="none" stroke="var(--gold)" strokeWidth="2" strokeLinejoin="round" />
      <path
        d="M2 11 H24 M8 11 L13 24 L18 11 M8 11 L10.5 5 M18 11 L15.5 5"
        fill="none"
        stroke="var(--gold)"
        strokeWidth="1.2"
      />
    </svg>
  )
}

function Masthead({ view, loading, onGo, onFiles }: MastheadProps) {
  return (
    <header className="masthead">
      <div className="masthead-inner">
        <button type="button" className="brand" onClick={() => onGo('overview')}>
          <Mark />
          <strong className="brand-name">Watch Watchers</strong>
        </button>
        <nav className="nav" aria-label="Sections">
          {VIEWS.map((name) => (
            <button
              key={name}
              type="button"
              className="nav-item"
              aria-current={name === view ? 'page' : undefined}
              onClick={() => onGo(name)}
            >
              {PAGES[name].label}
            </button>
          ))}
        </nav>
        <div className="masthead-tools">
          <Search />
          <AddExportButton loading={loading} onFiles={onFiles} className="button button-gold" />
        </div>
      </div>
    </header>
  )
}
