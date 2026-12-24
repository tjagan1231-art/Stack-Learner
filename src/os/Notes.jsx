import { useMemo, useState } from 'react'
import { ArrowRight, Download, Star } from 'lucide-react'
import { skillName } from './describe.mjs'
import { lessonNotes, notesMarkdown } from './learn.mjs'
import { cases } from '../data/cases.mjs'

export default function Notes({ state, setState, navigate }) {
  const [query, setQuery] = useState('')
  const [onlyImportant, setOnlyImportant] = useState(false)
  const [editing, setEditing] = useState(null)
  const all = useMemo(() => lessonNotes(state, editing), [state, editing])
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const drafts = cases.filter((item) => state.notes[`case:${item.id}`]?.trim() && words.every((word) => `${item.title} ${state.notes[`case:${item.id}`]}`.toLowerCase().includes(word)))
  const list = all
    .filter((note) => !onlyImportant || note.important)
    .filter((note) => note.key === editing || words.every((word) => `${note.unit.subtopic} ${note.unit.topic} ${note.text}`.toLowerCase().includes(word)))
    .sort((a, b) => Number(b.important) - Number(a.important))
  const exportNotes = () => {
    const url = URL.createObjectURL(new Blob([notesMarkdown(state)], { type: 'text/markdown' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `stack-notes-${new Date().toISOString().slice(0, 10)}.md`
    anchor.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <div className="notes-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{all.length} LESSON NOTE{all.length === 1 ? '' : 'S'}</p>
          <h1>
            Notes<span className="mint">.</span>
          </h1>
          <p className="page-subtitle">Everything you wrote while learning. Write notes from the Notes button inside any lesson.</p>
        </div>
      </div>
      <div className="notes-toolbar">
        <label className="field-label grow">
          Search notes
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="e.g. idempotent" />
        </label>
        <label className="toggle">
          <input type="checkbox" checked={onlyImportant} onChange={(event) => setOnlyImportant(event.target.checked)} /> Important only
        </label>
        <button className="secondary" onClick={exportNotes} disabled={!all.length}>
          <Download size={16} /> Export Markdown
        </button>
      </div>
      {!all.length && <section className="panel">
        <h2>Keep a decision, not a transcript</h2>
        <p>Open My notes in a lesson. Try three lines: what changed, why you chose it, and one test that could prove you wrong.</p>
        <button className="secondary" onClick={() => navigate('skills')}>Find a lesson <ArrowRight size={16} /></button>
      </section>}
      {all.length > 0 && !list.length && <p role="status">No matching notes. <button className="text-button" onClick={() => { setQuery(''); setOnlyImportant(false) }}>Clear filters</button></p>}
      <ul className="note-list">
        {list.map((note) => (
          <li key={note.key} className="panel">
            <div className="notes-head">
              <h2>
                {note.unit.subtopic}
                <small>
                  {skillName(note.unit.skill)} · {note.unit.topic}
                </small>
              </h2>
              <button
                className={`text-button ${note.important ? 'is-on' : ''}`}
                aria-pressed={note.important}
                onClick={() => setState((previous) => ({ ...previous, noteFlags: { ...(previous.noteFlags || {}), [note.key]: !note.important } }))}
              >
                <Star size={15} fill={note.important ? 'currentColor' : 'none'} /> Important
              </button>
            </div>
            <textarea
              aria-label={`Note for ${note.unit.subtopic}`}
              rows={Math.min(12, Math.max(3, note.text.split('\n').length + 1))}
              maxLength={20_000}
              value={note.text}
              onFocus={() => setEditing(note.key)}
              onBlur={() => setEditing(null)}
              onChange={(event) => setState((previous) => ({ ...previous, notes: { ...previous.notes, [note.key]: event.target.value } }))}
            />
            <button className="text-button" onClick={() => navigate('learn', note.unit.id)}>
              Open lesson <ArrowRight size={14} />
            </button>
          </li>
        ))}
      </ul>
      {!onlyImportant && drafts.length > 0 && <section className="panel">
        <h2>Case studio drafts</h2>
        <p className="hint">Included in your full JSON backup. Markdown exports contain lesson notes only.</p>
        {drafts.map((item) => <button key={item.id} className="diagnostic-step" onClick={() => navigate('interview', `cases:${item.id}`)}>
          <span>{item.title}</span><ArrowRight size={17} />
        </button>)}
      </section>}
    </div>
  )
}
