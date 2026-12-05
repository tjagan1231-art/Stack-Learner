import { useEffect, useMemo, useState } from 'react'
import { Briefcase, CalendarDays, Code2, FolderGit2, Home as HomeIcon, Layers3, Menu, Mic, RefreshCw, Settings2, ShieldCheck, Users, X } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { localDate } from '../engine.mjs'
import { questions } from '../data/questions.mjs'
import { useStudyStore, downloadBackup } from '../store.mjs'
import { useSquad } from '../squadSync.mjs'
import { IconButton } from '../UI.jsx'
import Settings from '../Settings.jsx'
import { readiness } from './engine.mjs'
import { BandBadge, Meter } from './ui.jsx'
import Home from './Home.jsx'
import Lab from './Lab.jsx'
import Path from './Path.jsx'
import Skills from './Skills.jsx'
import Build from './Build.jsx'
import Interview from './Interview.jsx'
import Career from './Career.jsx'
import Squad from './Squad.jsx'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-600.css'
import '@fontsource/manrope/latin-600.css'
import '@fontsource/manrope/latin-700.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '../styles.css'
import '../os.css'

const NAV = [
  ['home', 'Today', HomeIcon],
  ['practice', 'Practice', Code2],
  ['path', 'Path', CalendarDays],
  ['skills', 'Skills', Layers3],
  ['build', 'Build', FolderGit2],
  ['interview', 'Interview', Mic],
  ['career', 'Career', Briefcase],
  ['squad', 'Squad', Users],
]
// The phone bar keeps five destinations plus More, so every target stays at least 44 px wide on a 320 px screen.
const MOBILE = ['home', 'practice', 'skills', 'interview', 'career']
const parseHash = () => {
  const [tab, sub = null] = location.hash.slice(1).split('/')
  return NAV.some(([id]) => id === tab) ? { tab, sub } : { tab: 'home', sub: null }
}

export default function App() {
  const { state, setState, status, error } = useStudyStore()
  const [route, setRoute] = useState(parseHash)
  const [date, setDate] = useState(localDate)
  const [settings, setSettings] = useState(false)
  const [more, setMore] = useState(false)
  const [manifest, setManifest] = useState(null)
  const [notice, setNotice] = useState('')
  const [online, setOnline] = useState(navigator.onLine)
  const squad = useSquad(state, date)
  const {
    offlineReady: [offlineReady],
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW()
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}resource-status.json`)
      .then((response) => (response.ok ? response.json() : null))
      .then(setManifest)
      .catch(() => {})
    const handleOnline = () => setOnline(navigator.onLine)
    const handleHash = () => setRoute(parseHash())
    // A PWA left open overnight should roll over to the new day. There is no end date to clamp to.
    const handleVisible = () => document.visibilityState === 'visible' && setDate(localDate())
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOnline)
    window.addEventListener('hashchange', handleHash)
    document.addEventListener('visibilitychange', handleVisible)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOnline)
      window.removeEventListener('hashchange', handleHash)
      document.removeEventListener('visibilitychange', handleVisible)
    }
  }, [])
  const ready = useMemo(() => state && readiness(state.os, state.mocks, date, state.lab), [state, date])
  function navigate(tab, sub = null) {
    location.hash = sub ? `${tab}/${sub}` : tab
    setRoute({ tab, sub })
    setMore(false)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  if (!state)
    return (
      <main className="loading-screen">
        <Layers3 size={36} />
        <h1>Stack</h1>
        <p>{error || 'Opening your study workspace...'}</p>
        {error && <button onClick={() => location.reload()}>Retry storage</button>}
      </main>
    )
  const due = questions.filter((question) => state.reviews[question.id]?.due <= date).length + state.recalls.filter((recall) => !recall.completed && recall.due <= date).length
  const props = { state, setState, date, navigate, sub: route.sub, manifest }
  const inMore = !MOBILE.includes(route.tab)
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="app-header">
        <a className="brand" href="#home" onClick={() => navigate('home')}>
          <img src={`${import.meta.env.BASE_URL}icon-192.png`} width="36" height="36" alt="" />
          <span>
            stack<span className="brand-period">.</span>
          </span>
          <span className="brand-sub">DATA ENGINEERING</span>
        </a>
        <div className="header-actions">
          <span className="header-chip" title="Evidence-based interview readiness">
            {ready.overall}% ready
          </span>
          <span className="storage-status">
            <i className={online ? '' : 'offline'} />
            {online ? status : 'Offline · on this device'}
          </span>
          <IconButton icon={Settings2} label="Settings and backup" onClick={() => setSettings(true)} />
        </div>
      </header>
      <div className="workspace">
        <aside className="sidebar">
          <div className="deadline">
            <p className="eyebrow">READINESS · EVIDENCE ONLY</p>
            <p>
              {ready.overall}% <BandBadge band={ready.band} />
            </p>
            <Meter value={ready.overall} band={ready.band} label="Interview readiness" />
            <div className="micro-row">
              <span>No deadline</span>
              <span>Self-check at 75%</span>
            </div>
          </div>
          <nav className="desktop-nav" aria-label="Main navigation">
            {NAV.map(([id, label, Icon]) => (
              <button key={id} className={route.tab === id ? 'active' : ''} aria-current={route.tab === id ? 'page' : undefined} onClick={() => navigate(id)}>
                <Icon size={19} />
                {label}
                {id === 'interview' && due > 0 && <span className="count-badge">{due}</span>}
              </button>
            ))}
          </nav>
          <div className="sidebar-note">
            <ShieldCheck size={17} />
            <span>
              {squad.squad?.sharing ? 'Squad sharing is on. Notes, code and proofs stay on this device.' : 'Your evidence and code stay on this device.'}
              <br />
              {offlineReady ? 'Ready offline.' : 'Export a backup from Settings.'}
            </span>
          </div>
        </aside>
        <main id="main" className="main-content">
          {error && (
            <div className="alert danger" role="alert">
              {error}
              <button onClick={() => downloadBackup(state)}>Export backup</button>
            </div>
          )}
          {notice && (
            <div className="alert" role="status">
              <span>{notice}</span>
              <IconButton icon={X} label="Dismiss message" onClick={() => setNotice('')} />
            </div>
          )}
          {needRefresh && (
            <div className="alert">
              <span>An app update is ready. Your saved records will stay.</span>
              <button className="secondary" disabled={Boolean(state.active || state.mockDraft) || status !== 'Saved on device'} onClick={() => updateServiceWorker(true)}>
                <RefreshCw size={16} />
                Update
              </button>
            </div>
          )}
          {route.tab === 'home' && <Home {...props} />}
          {route.tab === 'practice' && <Lab {...props} />}
          {route.tab === 'path' && <Path {...props} />}
          {route.tab === 'skills' && <Skills key={route.sub} {...props} />}
          {route.tab === 'build' && <Build {...props} />}
          {route.tab === 'interview' && <Interview {...props} />}
          {route.tab === 'career' && <Career {...props} />}
          {route.tab === 'squad' && <Squad squad={squad} date={date} />}
          <footer className="page-footer">
            <span>NO DEADLINE · EVIDENCE OVER HOURS</span>
            <span>Consistency, not perfection.</span>
          </footer>
        </main>
      </div>
      {more && (
        <div className="more-sheet" role="dialog" aria-label="More destinations">
          {NAV.filter(([id]) => !MOBILE.includes(id)).map(([id, label, Icon]) => (
            <button key={id} className={route.tab === id ? 'active' : ''} onClick={() => navigate(id)}>
              <Icon size={19} />
              {label}
            </button>
          ))}
        </div>
      )}
      <nav className="bottom-nav" aria-label="Mobile navigation">
        {NAV.filter(([id]) => MOBILE.includes(id)).map(([id, label, Icon]) => (
          <button key={id} className={route.tab === id ? 'active' : ''} aria-current={route.tab === id ? 'page' : undefined} onClick={() => navigate(id)}>
            <span>
              <Icon size={21} />
              {id === 'interview' && due > 0 && <i />}
            </span>
            {label}
          </button>
        ))}
        <button className={inMore || more ? 'active' : ''} aria-expanded={more} onClick={() => setMore(!more)}>
          <span>
            <Menu size={21} />
          </span>
          More
        </button>
      </nav>
      {squad.toast && (
        <div className="squad-toast" role="status">
          <Users size={17} aria-hidden="true" />
          <button className="text-button" onClick={() => { squad.dismissToast(); navigate('squad') }}>
            {squad.toast.text}
          </button>
          <IconButton icon={X} label="Dismiss squad update" onClick={squad.dismissToast} />
        </div>
      )}
      {settings && <Settings state={state} setState={setState} status={status} onClose={() => setSettings(false)} notify={setNotice} />}
    </>
  )
}
