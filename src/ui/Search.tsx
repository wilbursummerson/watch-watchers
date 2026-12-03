import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { NO_FILTERS, useWorkspace } from '../state/workspace.ts'
import { TYPES, buildIndex, findMatches, type Entry } from './searchIndex.ts'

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
        placeholder="Search a ref, nickname, dealer or group   /"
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
