import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { Dataset } from '../domain/types.ts'
import { NO_FILTERS, useWorkspace, type RecordLink } from '../state/workspace.ts'
import { plural } from './format.ts'

const MAX_PER_TYPE = 5
const TYPES = ['Refs', 'Models', 'Dealers', 'Groups'] as const

interface Entry {
  type: (typeof TYPES)[number]
  key: string
  label: string
  detail: string
  /** Lower-case text to search. The first item is the main name. */
  terms: string[]
  /** Breaks ties, so the busiest match comes first. */
  weight: number
  target: RecordLink | { brand: string; model: string }
}

function buildIndex(data: Dataset): Entry[] {
  const refs = [...data.refs.values()].map((stats): Entry => ({
    type: 'Refs',
    key: `ref:${stats.ref}`,
    label: stats.ref,
    detail: stats.model === stats.brand ? stats.brand : `${stats.brand} ${stats.model}`,
    terms: [stats.ref.toLowerCase()],
    weight: stats.listings.length,
    target: { kind: 'ref', id: stats.ref },
  }))

  const models = new Map<string, Entry>()
  for (const { brand, model } of data.listings) {
    const key = `model:${brand}|${model}`
    const known = models.get(key)
    if (known) {
      known.weight += 1
      continue
    }
    const label = model === brand ? brand : `${brand} ${model}`
    const terms = [model.toLowerCase(), label.toLowerCase()]
    models.set(key, { type: 'Models', key, label, detail: '', terms, weight: 1, target: { brand, model } })
  }
  for (const entry of models.values()) entry.detail = plural(entry.weight, 'listing')

  const dealers = [...data.dealers.values()].map((dealer): Entry => ({
    type: 'Dealers',
    key: `dealer:${dealer.key}`,
    label: dealer.name,
    detail: plural(dealer.listings.length, 'listing'),
    terms: [dealer.name.toLowerCase(), dealer.phone ?? ''],
    weight: dealer.listings.length,
    target: { kind: 'dealer', id: dealer.key },
  }))

  const groups = data.groups.map((group): Entry => ({
    type: 'Groups',
    key: `group:${group.name}`,
    label: group.name,
    detail: plural(group.dealers, 'dealer'),
    terms: [group.name.toLowerCase()],
    weight: group.messages,
    target: { kind: 'group', id: group.name },
  }))
  return [...refs, ...models.values(), ...dealers, ...groups]
}

/** 0 starts with the query, 1 has a word that does, 2 contains it, null is no match. */
function rank(entry: Entry, query: string): number | null {
  let best: number | null = null
  for (const term of entry.terms) {
    const score = term.startsWith(query) ? 0 : term.includes(` ${query}`) ? 1 : term.includes(query) ? 2 : null
    if (score !== null && (best === null || score < best)) best = score
  }
  return best
}

function findMatches(index: Entry[], query: string): Entry[] {
  const wanted = query.trim().toLowerCase()
  if (!wanted) return []
  const ranked = index.flatMap((entry) => {
    const score = rank(entry, wanted)
    return score === null ? [] : [{ entry, score }]
  })
  ranked.sort((a, b) => a.score - b.score || b.entry.weight - a.entry.weight)
  return TYPES.flatMap((type) =>
    ranked
      .filter(({ entry }) => entry.type === type)
      .slice(0, MAX_PER_TYPE)
      .map(({ entry }) => entry),
  )
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
}

export function Search() {
  const { data, open, go, setFilters } = useWorkspace()
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const listId = useId()

  const index = useMemo(() => buildIndex(data), [data])
  const matches = useMemo(() => findMatches(index, query), [index, query])
  const showing = expanded && query.trim() !== ''
  const optionId = (position: number) => `${listId}-${position}`

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return
      event.preventDefault()
      input.current?.focus()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    if (showing) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [active, showing, listId])

  function choose(entry: Entry) {
    setQuery('')
    setExpanded(false)
    if ('kind' in entry.target) {
      open(entry.target)
    } else {
      setFilters({ ...NO_FILTERS, ...entry.target })
      go('inventory')
    }
  }

  function onKeyDown(event: ReactKeyboardEvent) {
    if (event.key === 'Escape' && (showing || query)) {
      // Handled here, so the same key press does not also close the drawer.
      event.preventDefault()
      if (showing) setExpanded(false)
      else setQuery('')
      return
    }
    if (matches.length === 0) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      if (showing) setActive((active + step + matches.length) % matches.length)
      else setExpanded(true)
    } else if (event.key === 'Enter' && showing) {
      const entry = matches[active]
      if (!entry) return
      event.preventDefault()
      choose(entry)
    }
  }

  return (
    <div className="search">
      <input
        ref={input}
        type="text"
        role="combobox"
        aria-label="Search refs, models, dealers and groups"
        aria-autocomplete="list"
        aria-expanded={showing}
        aria-controls={listId}
        aria-activedescendant={showing && matches.length > 0 ? optionId(active) : undefined}
        placeholder="Search refs, models, dealers, groups  ( / )"
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setActive(0)
          setExpanded(true)
        }}
        onFocus={() => setExpanded(true)}
        onBlur={() => setExpanded(false)}
        onKeyDown={onKeyDown}
      />
      <div id={listId} className="search-results" role="listbox" aria-label="Search results" hidden={!showing}>
        {showing && matches.length === 0 && <p className="empty">Nothing matches “{query.trim()}”.</p>}
        {showing &&
          TYPES.map((type) => {
            const entries = matches.filter((entry) => entry.type === type)
            if (entries.length === 0) return null
            return (
              <div key={type} role="group" aria-label={type}>
                <h3 aria-hidden="true">{type}</h3>
                {entries.map((entry) => {
                  const position = matches.indexOf(entry)
                  return (
                    <div
                      key={entry.key}
                      id={optionId(position)}
                      className="spread"
                      role="option"
                      aria-selected={position === active}
                      onPointerMove={() => setActive(position)}
                      // Keeps focus in the input, so blur does not hide the list before the click lands.
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => choose(entry)}
                    >
                      <span>{entry.label}</span>
                      <span className="muted">{entry.detail}</span>
                    </div>
                  )
                })}
              </div>
            )
          })}
      </div>
    </div>
  )
}
