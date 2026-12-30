import { useEffect, useRef, useState } from 'react'
import { Download, Monitor, Moon, RotateCcw, ShieldCheck, Sun, Upload } from 'lucide-react'
import { BACKUP_BYTES, checkBackupSize, initialState, localDate, validateBackup } from './engine.mjs'
import { summary } from './account/sync.mjs'
import { GOALS, LEVELS } from './os/engine.mjs'
import { SprintSetup, SprintStatus } from './os/Sprint.jsx'
import { acknowledge, baselineBadges } from './os/achievements.mjs'
import { downloadBackup } from './store.mjs'
import { Dialog } from './UI.jsx'
import { AccountSection } from './account/Account.jsx'

function MinutesField({ label, value, save }) {
  const [draft, setDraft] = useState(null)
  const valid = (minutes) => Number.isInteger(minutes) && minutes >= 10 && minutes <= 720
  const invalid = draft !== null && !valid(Number(draft))
  return (
    <label>
      {label}
      <input type="number" inputMode="numeric" min="10" max="720" step="1" value={draft ?? value}
        aria-invalid={invalid}
        onChange={(event) => {
          const text = event.target.value
          setDraft(text)
          if (valid(Number(text))) save(Number(text))
        }}
        onBlur={() => { if (!invalid) setDraft(null) }}
      />
      {invalid && <small role="alert">Use 10 to 720 whole minutes. Still using {value}.</small>}
    </label>
  )
}

export default function Settings({ state, setState, status, onClose, notify, account, focus, navigate }) {
  const [incoming, setIncoming] = useState(null)
  const selection = useRef(0)
  const [problem, setProblem] = useState('')
  const [reset, setReset] = useState('')
  const [persist, setPersist] = useState('')
  useEffect(() => {
    if (focus === 'sync') document.getElementById('sync-section')?.scrollIntoView({ block: 'start' })
  }, [focus])
  async function importFile(event) {
    const file = event.target.files?.[0]
    if (!file) return
    const request = ++selection.current
    event.target.value = ''
    setIncoming(null)
    setProblem('')
    try {
      if (file.size > BACKUP_BYTES) throw new Error('Maximum backup size is 10 MB.')
      const text = await file.text()
      if (request !== selection.current) return
      const restored = validateBackup(JSON.parse(text))
      const state = baselineBadges({ ...restored, pendingBadges: [] })
      checkBackupSize(state)
      setIncoming({ state, name: file.name, ...summary(state) })
    } catch (error) {
      if (request === selection.current) setProblem(`Import rejected: ${error.message}`)
    }
  }
  const change = (key, value) =>
    setState((previous) => ({ ...previous, settings: { ...previous.settings, [key]: value, profileSet: true } }))
  const start = (sub) => {
    change('profileSet', true)
    onClose()
    navigate('practice', sub)
  }
  return (
    <Dialog title="Your workspace" onClose={onClose}>
      <h3>Personalise your practice</h3>
      <p>All fields are optional. Changes save as you go and never erase your work.</p>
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
        <div className="segments level-options">
          {LEVELS.map((level) => (
            <button key={level.id} className={(state.settings.level || 'intermediate') === level.id ? 'selected' : ''} aria-pressed={(state.settings.level || 'intermediate') === level.id} onClick={() => change('level', level.id)}>
              {level.label}
            </button>
          ))}
        </div>
        <p className="hint">{LEVELS.find((level) => level.id === (state.settings.level || 'intermediate')).note}</p>
      </fieldset>
      <div className="form-grid">
        {[['databases', 'Databases'], ['coding', 'Programming']].map(([key, label]) => (
          <label key={key}>{label}
            <select value={state.settings[key] || ''} onChange={(event) => change(key, event.target.value || undefined)}>
              <option value="">Use my level</option>
              <option value="new">New to this</option>
              <option value="familiar">Some practice</option>
              <option value="fluent">Use it at work</option>
            </select>
          </label>
        ))}
      </div>
      <p className="hint">This suggests a starting challenge, not a score. Solving it without assistance is what counts.</p>
      <div className="button-row">
        <button className="primary" onClick={() => start(state.settings.level === 'beginner' ? 'foundation' : 'check')}>
          {state.settings.level === 'beginner' ? 'Try a guided example' : 'Check my skills'}
        </button>
        <button className="secondary" onClick={onClose}>Back to my workspace</button>
      </div>
      <fieldset>
        <legend>Appearance</legend>
        <div className="segments appearance">
          {[['system', 'System', Monitor], ['light', 'Light', Sun], ['dark', 'Dark', Moon]].map(([id, label, Icon]) => (
            <button key={id} className={state.settings.theme === id ? 'selected' : ''} aria-pressed={state.settings.theme === id} onClick={() => change('theme', id)}>
              <Icon size={16} aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
        <label className="checkbox-label">
          <input type="checkbox" checked={state.settings.reduceMotion} onChange={(event) => change('reduceMotion', event.target.checked)} />
          Reduce motion even when device animations are on
        </label>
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
      <h3>Achievements</h3>
      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={state.settings.celebrations}
          onChange={(event) => {
            const enabled = event.target.checked
            setState((previous) => ({
              ...(enabled ? previous : acknowledge(previous, previous.pendingBadges)),
              settings: { ...previous.settings, celebrations: enabled },
            }))
          }}
        />
        Celebrate new badges
      </label>
      <label className="checkbox-label">
        <input type="checkbox" checked={state.settings.badgeSound} disabled={!state.settings.celebrations} onChange={(event) => change('badgeSound', event.target.checked)} />
        Play a soft chime when a badge appears
      </label>
      <p className="hint">Badges stay in Progress even when celebrations are off.</p>
      <h3>Learning plan</h3>
      <p>By default your plan rolls forward with no end date. A sprint gives it a deadline and weekly milestones; turning it off never removes progress.</p>
      {state.settings.sprint ? <SprintStatus state={state} setState={setState} date={localDate()} /> : <SprintSetup state={state} setState={setState} date={localDate()} compact />}
      <h3>Typical study time</h3>
      <p>
        Used to forecast future days on Path. Each day you still choose the real minutes on Today. Without a sprint
        there is no deadline; this only shapes the plan.
      </p>
      <div className="form-grid">
        {[
          ['weekdayMinutes', 'Weekday minutes', 120],
          ['weekendMinutes', 'Weekend minutes', 360],
        ].map(([key, label, fallback]) => (
          <MinutesField key={key} label={label} value={state.settings[key] ?? fallback} save={(minutes) => change(key, minutes)} />
        ))}
      </div>
      {account && <AccountSection account={account} />}
      <h3>Device backup</h3>
      <p>
        Records live in this browser's IndexedDB. Private account sync and Squad sharing are separate choices.
        Clearing site data, private browsing or device storage eviction can remove local records. Export regularly.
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
              {incoming.name}: {incoming.events} study events, {incoming.attempts} graded attempts, {incoming.notes} notes.
              Your current records will be exported first. Timers are not resumed from imported backups.
              {account?.signedIn && ' Imported records will also sync to your account.'}
            </p>
            <div className="button-row">
              <button
                className="primary"
                onClick={() => {
                  downloadBackup(state)
                  setState(incoming.state)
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
