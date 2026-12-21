import { useMemo, useState } from 'react'
import { ArrowRight, Download, Star } from 'lucide-react'
import { skillName } from './describe.mjs'
import { lessonNotes, notesMarkdown } from './learn.mjs'

export default function Notes({ state, setState, navigate }) {
  const [query, setQuery] = useState('')
  const [onlyImportant, setOnlyImportant] = useState(false)
  const all = useMemo(() => lessonNotes(state), [state])
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const list = all
    .filter((note) => !onlyImportant || note.important)
    .filter((note) => words.every((word) => `${note.unit.subtopic} ${note.unit.topic} ${note.text}`.toLowerCase().includes(word)))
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
      {!all.length && <p className="hint">No notes yet. Open a lesson from Today and use Notes to write the idea in your own words.</p>}
      {all.length > 0 && !list.length && <p className="hint">No notes match.</p>}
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
              onChange={(event) => setState((previous) => ({ ...previous, notes: { ...previous.notes, [note.key]: event.target.value } }))}
            />
            <button className="text-button" onClick={() => navigate('learn', note.unit.id)}>
              Open lesson <ArrowRight size={14} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
