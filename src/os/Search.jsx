import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Search as SearchIcon, X } from 'lucide-react'
import { buildIndex, search, SEARCH_TYPES } from './search.mjs'

// Keyboard: type to search, Up/Down to move, Enter to open, Escape to close.
export default function SearchDialog({ notes, onClose, navigate }) {
  const index = useMemo(() => buildIndex(notes), [notes])
  const [query, setQuery] = useState('')
  const [type, setType] = useState(null)
  const [active, setActive] = useState(0)
  const modal = useRef(null)
  const results = useMemo(() => search(index, query, type), [index, query, type])
  useLayoutEffect(() => {
    const dialog = modal.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  useEffect(() => {
    document.getElementById(`result-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [active, results])
  const open = (entry) => {
    onClose()
    navigate(entry.route[0], entry.route[1])
  }
  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (results.length) setActive((value) => Math.min(results.length - 1, value + 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((value) => Math.max(0, value - 1))
    } else if (event.key === 'Enter' && results[active]) {
      event.preventDefault()
      open(results[active])
    }
  }
  return (
    <dialog className="search-shell" ref={modal} aria-label="Search" onCancel={onClose} onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="search-dialog">
        <div className="search-input">
          <SearchIcon size={18} aria-hidden="true" />
          <input
            type="search"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="search-results"
            aria-activedescendant={results[active] ? `result-${active}` : undefined}
            aria-label="Search lessons, problems, projects, incidents, questions and notes"
            placeholder="Search lessons, problems, questions, notes…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActive(0)
            }}
            onKeyDown={onKeyDown}
          />
          <button className="icon-button" aria-label="Close search" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="search-filters" role="group" aria-label="Filter by type">
          <button className={!type ? 'selected' : ''} aria-pressed={!type} onClick={() => { setActive(0); setType(null) }}>
            All
          </button>
          {SEARCH_TYPES.map(([id, label]) => (
            <button key={id} className={type === id ? 'selected' : ''} aria-pressed={type === id} onClick={() => { setActive(0); setType(type === id ? null : id) }}>
              {label}
            </button>
          ))}
        </div>
        <ul id="search-results" role="listbox" className="search-results" aria-label="Results">
          {results.map((entry, i) => (
            <li key={`${entry.type}-${entry.id}`} id={`result-${i}`} role="option" aria-selected={i === active} className={i === active ? 'active' : ''} onMouseEnter={() => setActive(i)} onClick={() => open(entry)}>
              <strong>{entry.title}</strong>
              <small>{entry.subtitle}</small>
            </li>
          ))}
        </ul>
        {query.trim() && !results.length && <p className="hint search-empty">No matches. Try fewer or different words.</p>}
        {!query.trim() && <p className="hint search-empty">Tip: press Ctrl+K or / anywhere to search.</p>}
      </div>
    </dialog>
  )
}
