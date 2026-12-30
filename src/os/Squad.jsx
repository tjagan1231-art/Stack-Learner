import { useState } from 'react'
import { Bell, Check, Copy, Eye, Flame, LogOut, Share2, Users, Volume2, VolumeX, Zap } from 'lucide-react'
import { band } from './engine.mjs'
import { Meter } from './ui.jsx'

const when = (iso) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const formatCode = (code) => code.match(/.{1,4}/g).join('-')

export default function Squad({ squad: sq, date }) {
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">STUDY TOGETHER · LIVE</p>
          <h1>
            Squad<span className="mint">.</span>
          </h1>
          <p className="page-subtitle">Share study wins with a small group or choose Watch only. Your notes, code and project proof are never sent to the group.</p>
        </div>
      </div>
      {sq.error && (
        <div className="alert danger" role="alert">
          {sq.error}
        </div>
      )}
      {!sq.config ? <Connect sq={sq} /> : !sq.squad ? <Enter sq={sq} /> : <Board sq={sq} date={date} />}
    </>
  )
}

function Connect({ sq }) {
  const [url, setUrl] = useState('')
  const [key, setKey] = useState('')
  return (
    <section className="panel">
      <h2>Connect a free Supabase project</h2>
      <p className="micro">One person does steps 1-3. Everyone in the squad then enters the same two values.</p>
      <ol className="squad-steps">
        <li>Create a free project at supabase.com.</li>
        <li>
          In the SQL editor, run <code>supabase/squad.sql</code> from this repository.
        </li>
        <li>Under Authentication &gt; Sign In / Providers, allow anonymous sign-ins.</li>
        <li>Under Project Settings &gt; API, copy the Project URL and the anon (public) key below. Never use the secret or service_role key.</li>
      </ol>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          sq.saveConfig(url, key)
        }}
      >
        <label className="field-label">
          Project URL
          <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://your-project.supabase.co" inputMode="url" autoComplete="off" required />
        </label>
        <label className="field-label">
          Anon (public) key
          <input value={key} onChange={(event) => setKey(event.target.value)} autoComplete="off" spellCheck={false} required />
        </label>
        <button type="submit" className="primary">Connect</button>
      </form>
    </section>
  )
}

function ShareChoice({ value, onChange }) {
  return (
    <fieldset>
      <legend>What do friends see?</legend>
      <div className="segments">
        <button type="button" className={value ? 'selected' : ''} aria-pressed={value} onClick={() => onChange(true)}>
          <Share2 size={15} aria-hidden="true" /> Share my progress
        </button>
        <button type="button" className={value ? '' : 'selected'} aria-pressed={!value} onClick={() => onChange(false)}>
          <Eye size={15} aria-hidden="true" /> Watch only
        </button>
      </div>
      <p className="micro">
        {value
          ? 'Friends see completion titles and daily numbers, not notes, code or proofs. Private account sync is separate.'
          : 'You see your friends and get their notifications. Your progress stays private. Friends only see that you are watching.'}
      </p>
    </fieldset>
  )
}

function Enter({ sq }) {
  const [name, setName] = useState('')
  const [share, setShare] = useState(false)
  const [squadName, setSquadName] = useState('')
  const [code, setCode] = useState('')
  const who = name.trim()
  return (
    <>
      <section className="panel">
        <label className="field-label">
          Your name in the squad
          <input value={name} maxLength={40} onChange={(event) => setName(event.target.value)} autoComplete="nickname" />
        </label>
        <ShareChoice value={share} onChange={setShare} />
      </section>
      <div className="two-col squad-enter">
        <form
          className="panel"
          onSubmit={(event) => {
            event.preventDefault()
            sq.join(code, who, share)
          }}
        >
          <h2>Join a squad</h2>
          <label className="field-label">
            Invite code
            <input value={code} maxLength={20} onChange={(event) => setCode(event.target.value)} placeholder="ABCD-1234-EF56" autoComplete="off" spellCheck={false} />
          </label>
          <button type="submit" className="primary" disabled={sq.busy || !who || code.replace(/[^a-z0-9]/gi, '').length !== 12}>
            Join
          </button>
        </form>
        <form
          className="panel"
          onSubmit={(event) => {
            event.preventDefault()
            sq.create(squadName.trim(), who, share)
          }}
        >
          <h2>Start a squad</h2>
          <label className="field-label">
            Squad name
            <input value={squadName} maxLength={60} onChange={(event) => setSquadName(event.target.value)} placeholder="DE study squad" />
          </label>
          <button type="submit" className="secondary" disabled={sq.busy || !who || !squadName.trim()}>
            Create and get invite code
          </button>
        </form>
      </div>
      {!sq.config.fromEnv && (
        <button className="secondary" onClick={sq.forgetConfig}>
          Use a different Supabase project
        </button>
      )}
    </>
  )
}

function Board({ sq, date }) {
  const [copied, setCopied] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const { squad } = sq
  const names = Object.fromEntries(sq.members.map((member) => [member.user_id, member.display_name]))
  const todayShare = (member) => (member.stats?.date === date && member.stats.total ? member.stats.done / member.stats.total : 0)
  const sorted = [...sq.members].sort(
    (a, b) => Number(b.sharing) - Number(a.sharing) || todayShare(b) - todayShare(a) || (b.stats?.streak || 0) - (a.stats?.streak || 0),
  )
  const sharingCount = sq.members.filter((member) => member.sharing).length
  async function copy() {
    try {
      await navigator.clipboard.writeText(`Join my Stack squad "${squad.name}" with invite code ${formatCode(squad.code)}`)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }
  return (
    <>
      <section className="panel squad-head">
        <p className="eyebrow">
          {sq.members.length} MEMBER{sq.members.length === 1 ? '' : 'S'} · {sharingCount} SHARING
        </p>
        <h2>{squad.name}</h2>
        <div className="invite">
          <span>Invite code</span>
          <code>{formatCode(squad.code)}</code>
          <button className="secondary" onClick={copy}>
            {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy invite'}
          </button>
        </div>
        <p className="micro">
          You are <b>{squad.displayName}</b> · {squad.sharing ? 'sharing your progress' : 'watching only (your progress is private)'}
        </p>
        <div className="button-row">
          <button className="secondary" disabled={sq.busy} onClick={() => sq.setSharing(!squad.sharing)}>
            {squad.sharing ? <Eye size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />}
            {squad.sharing ? 'Switch to watch only' : 'Start sharing my progress'}
          </button>
          {(sq.permission === 'default' || (sq.permission === 'granted' && ['off', 'unavailable'].includes(sq.push))) && (
            <button className="secondary" onClick={sq.enableNotifications}>
              <Bell size={16} aria-hidden="true" /> {sq.permission === 'default' ? 'Turn on alerts (even when the app is closed)' : 'Retry closed-app alerts'}
            </button>
          )}
          {sq.permission === 'granted' && (
            <button className="secondary" disabled={sq.busy} onClick={sq.testNotification}>
              <Bell size={16} aria-hidden="true" /> Test notification
            </button>
          )}
          <button className="secondary" aria-pressed={sq.sound} onClick={() => sq.setSound(!sq.sound)}>
            {sq.sound ? <Volume2 size={16} aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />}
            {sq.sound ? 'Chime on' : 'Chime off'}
          </button>
          {confirmLeave ? (
            <button className="danger-button" disabled={sq.busy} onClick={sq.leave}>
              <LogOut size={16} aria-hidden="true" /> Confirm: leave and delete my squad updates
            </button>
          ) : (
            <button className="secondary" onClick={() => setConfirmLeave(true)}>
              <LogOut size={16} aria-hidden="true" /> Leave squad
            </button>
          )}
        </div>
        <p className="micro">
          {sq.permission === 'granted' && sq.push === 'on'
            ? 'This device is registered for closed-app alerts.'
            : sq.permission === 'granted' && sq.push === 'unavailable'
              ? 'Alerts show while the app is open. Closed-app alerts are not set up on the server yet (README, Step 1b).'
              : sq.permission === 'granted' && sq.push === 'unsupported'
                ? 'This browser only shows alerts while the app is open. On iPhone, open the app from the Home Screen icon.'
                : sq.permission === 'granted'
                  ? 'Device notifications are allowed while the app is open.'
                  : sq.permission === 'denied'
                    ? 'Device notifications are blocked. Allow notifications for this site in your browser and in device settings.'
                    : 'In-app alerts show while the app is open.'}
          {sq.permission === 'granted' && ' Test notification shows the latest friend update in your notification bar without using server push.'}
          {!squad.sharing && ' Updates you shared earlier are hidden from the squad too.'}
        </p>
      </section>

      <div className="two-col">
        <section className="panel" aria-labelledby="squad-board">
          <h2 id="squad-board">
            <Users size={17} aria-hidden="true" /> Today
          </h2>
          <ul className="member-list">
            {sorted.map((member) => {
              const stats = member.stats?.date ? member.stats : null
              const current = stats?.date === date
              const percent = current && stats.total ? Math.round((stats.done / stats.total) * 100) : 0
              const label = `${member.display_name}${member.user_id === sq.userId ? ' (you)' : ''}`
              return (
                <li key={member.user_id} className={member.sharing ? 'member' : 'member watching'}>
                  <div className="member-head">
                    <strong>{label}</strong>
                    {member.sharing ? (
                      current && <span className="micro">{percent === 100 ? 'Day complete' : `${stats.done}/${stats.total} blocks`}</span>
                    ) : (
                      <span className="tier">
                        <Eye size={12} aria-hidden="true" /> Watching only
                      </span>
                    )}
                  </div>
                  {member.sharing &&
                    (stats ? (
                      <>
                        <Meter value={percent} band={band(percent)} label={`${label} today`} />
                        <p className="micro">
                          {current ? `${stats.minutes} min today` : `Not started today (last update ${stats.date})`} ·
                          <Flame size={13} aria-hidden="true" /> {stats.streak}-day streak ·
                          <Zap size={13} aria-hidden="true" /> L{stats.level} · {stats.xp} XP · {stats.ready}% ready
                        </p>
                      </>
                    ) : (
                      <p className="micro">No progress shared yet.</p>
                    ))}
                </li>
              )
            })}
          </ul>
        </section>
        <section className="panel" aria-labelledby="squad-feed">
          <h2 id="squad-feed">Activity</h2>
          {sq.feed.length === 0 ? (
            <p className="micro">No updates yet. Finish a block and it appears here for everyone who shares.</p>
          ) : (
            <ol className="squad-feed">
              {sq.feed.map((row) => (
                <li key={row.id} className={`feed-${row.kind}`}>
                  <span>
                    <b>{row.user_id === sq.userId ? 'You' : names[row.user_id] || 'A friend'}</b> {row.title}
                  </span>
                  <small>{when(row.created_at)}</small>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </>
  )
}
