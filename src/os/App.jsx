import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import { Briefcase, CalendarDays, Code2, FolderGit2, Home as HomeIcon, Layers3, LineChart, Menu, Mic, NotebookPen, RefreshCw, Search as SearchIcon, Settings2, ShieldCheck, Users, X } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { localDate } from '../engine.mjs'
import { useStudyStore, downloadBackup } from '../store.mjs'
import { useSquad } from '../squadSync.mjs'
import { useAccount } from '../account/useAccount.mjs'
import { AccountButton, ConflictDialog } from '../account/Account.jsx'
import { IconButton } from '../UI.jsx'
import Settings from '../Settings.jsx'
import { readiness } from './engine.mjs'
import { dueCardCount } from './learn.mjs'
import { BandBadge, Meter } from './ui.jsx'
import Home from './Home.jsx'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-600.css'
import '@fontsource/manrope/latin-600.css'
import '@fontsource/manrope/latin-700.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '../styles.css'
import '../os.css'
import '../learn.css'

// Today loads with the app; every other screen loads when first opened (and is cached for offline use).
const Lab = lazy(() => import('./Lab.jsx'))
const Path = lazy(() => import('./Path.jsx'))
const Skills = lazy(() => import('./Skills.jsx'))
const Build = lazy(() => import('./Build.jsx'))
const Interview = lazy(() => import('./Interview.jsx'))
const Career = lazy(() => import('./Career.jsx'))
const Squad = lazy(() => import('./Squad.jsx'))
const Lesson = lazy(() => import('./Lesson.jsx'))
const Revision = lazy(() => import('./Revision.jsx'))
const Progress = lazy(() => import('./Progress.jsx'))
const Notes = lazy(() => import('./Notes.jsx'))
const SearchDialog = lazy(() => import('./Search.jsx'))

// Six destinations cover daily learning; the rest sit in a quieter secondary group.
const NAV = [
  ['home', 'Today', HomeIcon],
  ['skills', 'Learn', Layers3],
  ['practice', 'Practice', Code2],
  ['build', 'Projects', FolderGit2],
  ['interview', 'Interview', Mic],
  ['progress', 'Progress', LineChart],
]
const SECONDARY = [
  ['path', 'Plan forecast', CalendarDays],
  ['notes', 'Notes', NotebookPen],
  ['career', 'Career', Briefcase],
  ['squad', 'Squad', Users],
]
// Routes reached from inside screens rather than the menu.
const HIDDEN = ['learn', 'revise']
// The phone bar keeps five destinations plus More, so every target stays at least 44 px wide on a 320 px screen.
const MOBILE = ['home', 'skills', 'practice', 'interview', 'progress']
const ROUTES = [...NAV, ...SECONDARY].map(([id]) => id).concat(HIDDEN)
const parseHash = () => {
  const [tab, sub = null] = location.hash.slice(1).split('/')
  return ROUTES.includes(tab) ? { tab, sub } : { tab: 'home', sub: null }
}
const typing = (target) => target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

export default function App() {
  const { state, setState, status, error } = useStudyStore()
  const [route, setRoute] = useState(parseHash)
  const [date, setDate] = useState(localDate)
  const [settings, setSettings] = useState(false)
  const [more, setMore] = useState(false)
  const [manifest, setManifest] = useState(null)
  const [notice, setNotice] = useState('')
  const [online, setOnline] = useState(navigator.onLine)
  const [searching, setSearching] = useState(false)
  const squad = useSquad(state, date)
  // Returning from an email link (confirm, magic link, password reset) opens the account section.
  const account = useAccount(state, setState, () => setSettings('sync'))
  const {
    offlineReady: [offlineReady],
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    // A tab left open for days should still notice new versions: check hourly and whenever it becomes visible.
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => registration.update().catch(() => {})
      setInterval(check, 60 * 60 * 1000)
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
    },
  })
  useEffect(() => {
    const onKey = (event) => {
      if ((event.key === 'k' && (event.ctrlKey || event.metaKey)) || (event.key === '/' && !typing(event.target))) {
        event.preventDefault()
        setSearching(true)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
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
    window.location.assign(`#${sub ? `${tab}/${sub}` : tab}`)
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
  const due = dueCardCount(state, date)
  const props = { state, setState, date, navigate, sub: route.sub, manifest, openSettings: () => setSettings(true) }
  // Screens opened from inside others highlight the destination they belong to.
  const current = route.tab === 'learn' ? 'skills' : route.tab === 'revise' ? 'home' : route.tab
  const navButton = ([id, label, Icon]) => (
    <button key={id} className={current === id ? 'active' : ''} aria-current={current === id ? 'page' : undefined} onClick={() => navigate(id)}>
      <Icon size={19} />
      {label}
      {id === 'interview' && due > 0 && <span className="count-badge">{due}</span>}
    </button>
  )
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
          <button className="search-trigger" onClick={() => setSearching(true)} aria-label="Search (Ctrl+K)">
            <SearchIcon size={17} aria-hidden="true" />
            <span>Search</span>
            <kbd>Ctrl K</kbd>
          </button>
          <span className="storage-status">
            <i className={online ? '' : 'offline'} />
            {online ? status : 'Offline · on this device'}
          </span>
          <AccountButton account={account} onOpen={() => setSettings('sync')} />
          <IconButton icon={Settings2} label="Settings and backup" onClick={() => setSettings(true)} />
        </div>
      </header>
      <div className="workspace">
        <aside className="sidebar">
          <nav className="desktop-nav" aria-label="Main navigation">
            {NAV.map(navButton)}
          </nav>
          <nav className="desktop-nav secondary-nav" aria-label="More">
            {SECONDARY.map(navButton)}
          </nav>
          <div className="deadline">
            <p className="eyebrow">MASTERY · EVIDENCE ONLY</p>
            <p>
              {ready.overall}% <BandBadge band={ready.band} />
            </p>
            <Meter value={ready.overall} band={ready.band} label="Overall mastery" />
          </div>
          <div className="sidebar-note">
            <ShieldCheck size={17} />
            <span>
              {account.signedIn
                ? `Signed in: your study state syncs to ${account.user.email}.`
                : squad.squad?.sharing
                  ? 'Squad sharing is on. Notes, code and proofs stay on this device.'
                  : 'Your evidence, notes and code stay on this device.'}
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
          <Suspense fallback={<p className="loading-inline">Loading…</p>}>
            {route.tab === 'practice' && <Lab {...props} />}
            {route.tab === 'path' && <Path {...props} />}
            {route.tab === 'skills' && <Skills key={route.sub} {...props} />}
            {route.tab === 'build' && <Build {...props} />}
            {route.tab === 'interview' && <Interview {...props} />}
            {route.tab === 'career' && <Career {...props} />}
            {route.tab === 'squad' && <Squad squad={squad} date={date} />}
            {route.tab === 'learn' && <Lesson {...props} />}
            {route.tab === 'revise' && <Revision {...props} />}
            {route.tab === 'progress' && <Progress {...props} />}
            {route.tab === 'notes' && <Notes {...props} />}
          </Suspense>
          <footer className="page-footer">
            <span>NO DEADLINE · EVIDENCE OVER HOURS</span>
            <span>Consistency, not perfection.</span>
          </footer>
        </main>
      </div>
      {more && (
        <div className="more-sheet" role="dialog" aria-label="More destinations">
          {[...NAV, ...SECONDARY].filter(([id]) => !MOBILE.includes(id)).map(([id, label, Icon]) => (
            <button key={id} className={route.tab === id ? 'active' : ''} onClick={() => navigate(id)}>
              <Icon size={19} />
              {label}
            </button>
          ))}
        </div>
      )}
      <nav className="bottom-nav" aria-label="Mobile navigation">
        {NAV.filter(([id]) => MOBILE.includes(id)).map(([id, label, Icon]) => (
          <button key={id} className={current === id ? 'active' : ''} aria-current={current === id ? 'page' : undefined} onClick={() => navigate(id)}>
            <span>
              <Icon size={21} />
              {id === 'interview' && due > 0 && <i />}
            </span>
            {label}
          </button>
        ))}
        <button className={!MOBILE.includes(current) || more ? 'active' : ''} aria-expanded={more} onClick={() => setMore(!more)}>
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
      {settings && (
        <Settings
          state={state}
          setState={setState}
          status={status}
          account={account}
          focus={settings === 'sync' ? 'sync' : null}
          onClose={() => {
            setSettings(false)
            account.dismissNotice()
          }}
          notify={setNotice}
        />
      )}
      {account.conflict && <ConflictDialog account={account} />}
      {searching && (
        <Suspense fallback={null}>
          <SearchDialog notes={state.notes} onClose={() => setSearching(false)} navigate={navigate} />
        </Suspense>
      )}
    </>
  )
}
