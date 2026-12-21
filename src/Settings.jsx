import { useEffect, useState } from 'react'
import { Download, RotateCcw, ShieldCheck, Upload } from 'lucide-react'
import { initialState, validateBackup } from './engine.mjs'
import { GOALS, LEVELS } from './os/engine.mjs'
import { downloadBackup } from './store.mjs'
import { Dialog } from './UI.jsx'
import { AccountSection } from './account/Account.jsx'

export default function Settings({ state, setState, status, onClose, notify, account, focus }) {
  const [incoming, setIncoming] = useState(null)
  const [problem, setProblem] = useState('')
  const [reset, setReset] = useState('')
  const [persist, setPersist] = useState('')
  useEffect(() => {
    if (focus === 'sync') document.getElementById('sync-section')?.scrollIntoView({ block: 'start' })
  }, [focus])
  async function importFile(event) {
    try {
      const file = event.target.files?.[0]
      if (!file) return
      if (file.size > 10_000_000) throw new Error('Maximum backup size is 10 MB.')
      setIncoming(validateBackup(JSON.parse(await file.text())))
      setProblem('')
    } catch (error) {
      setProblem(`Import rejected: ${error.message}`)
    }
    event.target.value = ''
  }
  const change = (key, value) =>
    setState((previous) => ({ ...previous, settings: { ...previous.settings, [key]: value } }))
  return (
    <Dialog title="Your workspace" onClose={onClose}>
      <h3>About you</h3>
      <p>Used to greet you and shape each day's plan. Changing them never changes your progress.</p>
      <label className="field-label">
        Your name
        <input value={state.settings.name || ''} maxLength={40} autoComplete="given-name" onChange={(event) => change('name', event.target.value)} />
      </label>
      <label className="field-label">
        Learning goal
        <select value={state.settings.goal || 'job-ready'} onChange={(event) => change('goal', event.target.value)}>
          {GOALS.map((goal) => (
            <option key={goal.id} value={goal.id}>
              {goal.label}
            </option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>Skill level</legend>
        <div className="segments">
          {LEVELS.map((level) => (
            <button key={level.id} className={(state.settings.level || 'intermediate') === level.id ? 'selected' : ''} aria-pressed={(state.settings.level || 'intermediate') === level.id} onClick={() => change('level', level.id)}>
              {level.label}
            </button>
          ))}
        </div>
        <p className="hint">{LEVELS.find((level) => level.id === (state.settings.level || 'intermediate')).note}</p>
      </fieldset>
      <h3>Study defaults</h3>
      <div className="form-grid">
        <label>
          Weekday start
          <input
            type="time"
            value={state.settings.weekdayTime}
            onChange={(event) => change('weekdayTime', event.target.value)}
          />
        </label>
        <label>
          Weekend start
          <input
            type="time"
            value={state.settings.weekendTime}
            onChange={(event) => change('weekendTime', event.target.value)}
          />
        </label>
      </div>
      <label className="field-label">
        Study place
        <input
          value={state.settings.place}
          maxLength={80}
          onChange={(event) => change('place', event.target.value)}
        />
      </label>
      <fieldset>
        <legend>Focus / break intervals</legend>
        <div className="segments">
          {[25, 50].map((value) => (
            <button
              key={value}
              className={state.settings.timer === value ? 'selected' : ''}
              onClick={() => change('timer', value)}
            >
              {value} / {value === 25 ? 5 : 10} min
            </button>
          ))}
        </div>
      </fieldset>
      <h3>Typical study time</h3>
      <p>
        Used to forecast future days on Path. Each day you still choose the real minutes on Today. There is no
        deadline; this only shapes the plan.
      </p>
      <div className="form-grid">
        {[
          ['weekdayMinutes', 'Weekday minutes', 120],
          ['weekendMinutes', 'Weekend minutes', 360],
        ].map(([key, label, fallback]) => (
          <label key={key}>
            {label}
            <input
              type="number"
              min="10"
              max="720"
              step="10"
              value={state.settings[key] ?? fallback}
              onChange={(event) => {
                const minutes = Math.round(Number(event.target.value))
                if (minutes >= 10 && minutes <= 720) change(key, minutes)
              }}
            />
          </label>
        ))}
      </div>
      {account && <AccountSection account={account} />}
      <h3>Device backup</h3>
      <p>
        Your records live in this browser's IndexedDB. No analytics, and nothing is uploaded unless you sign in to sync
        above. Clearing site data, private browsing or device storage eviction can remove them. Export regularly.
      </p>
      <div className="button-row">
        <button className="secondary" onClick={() => downloadBackup(state)}>
          <Download size={17} />
          Export JSON
        </button>
        <label className="button secondary">
          <Upload size={17} />
          Import JSON
          <input
            className="sr-only"
            type="file"
            accept=".json,application/json"
            onChange={importFile}
          />
        </label>
      </div>
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}
      {incoming && (
        <div className="alert">
          <div>
            <strong>Replace this device's records?</strong>
            <p>
              {incoming.history.length} history entries. Your current records will be exported
              first. Timers are not resumed from imported backups.
            </p>
            <div className="button-row">
              <button
                className="primary"
                onClick={() => {
                  downloadBackup(state)
                  setState(incoming)
                  setIncoming(null)
                  notify('Backup imported. Current device records were exported first.')
                  onClose()
                }}
              >
                Export current & import
              </button>
              <button className="secondary" onClick={() => setIncoming(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      <button
        className="text-button"
        onClick={async () => {
          try {
            const granted = await navigator.storage?.persist?.()
            setPersist(
              granted
                ? 'Persistent storage granted.'
                : 'Storage protection was not granted. Keep exporting backups.',
            )
          } catch {
            setPersist('This browser could not grant persistent storage. Keep backups.')
          }
        }}
      >
        <ShieldCheck size={16} />
        Request persistent storage
      </button>
      {persist && <p role="status">{persist}</p>}
      <p className="quiet-note">
        {status}. Backups contain your notes and check-ins; keep them private.
      </p>
      <h3>Install on your phone</h3>
      <p>
        Open an HTTPS deployment in Chrome on Android and use Install app. On iPhone, use Safari's
        Share menu, then Add to Home Screen. Load once online before using offline.
      </p>
      <p>
        A same-Wi-Fi HTTP address works for preview, but phone service workers and offline
        installation require a secure HTTPS origin. This app has not been tested on a physical
        iPhone.
      </p>
      <details className="details-block">
        <summary>Reset local progress</summary>
        <p>
          This removes local progress after downloading a backup. Type RESET to confirm. It does not
          delete your downloaded backups.
          {account?.signedIn && ' You are signed in, so the reset also replaces your account copy on the next sync. Sign out first to reset only this device.'}
        </p>
        <label>
          Confirmation
          <input
            value={reset}
            onChange={(event) => setReset(event.target.value)}
            placeholder="RESET"
          />
        </label>
        <button
          className="danger-button"
          disabled={reset !== 'RESET'}
          onClick={() => {
            downloadBackup(state)
            setState(initialState())
            notify('Progress reset. A backup was exported first.')
            onClose()
          }}
        >
          <RotateCcw size={16} />
          Export & reset
        </button>
      </details>
    </Dialog>
  )
}
