import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Briefcase, CalendarDays, Code2, FolderGit2, Home as HomeIcon, Layers3, LineChart, Menu, Mic, NotebookPen, RefreshCw, Search as SearchIcon, Settings2, ShieldCheck, Users, X } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { localDate } from '../engine.mjs'
import { useStudyStore, downloadBackup } from '../store.mjs'
import { useSquad } from '../squadSync.mjs'
import { useAccount } from '../account/useAccount.mjs'
import { useSignInPrompt } from '../account/usePrompt.mjs'
import { AccountButton, ConflictDialog } from '../account/Account.jsx'
import SignInPrompt from '../account/SignInPrompt.jsx'
import { IconButton } from '../UI.jsx'
import Settings from '../Settings.jsx'
import { readiness } from './engine.mjs'
import { labProblemById } from '../lab/mastery.mjs'
import { trackAchievements } from './achievements.mjs'
import Celebrations from './Celebrations.jsx'
import { SprintChip } from './Sprint.jsx'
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
import '../studio.css'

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

const brand = `${import.meta.env.BASE_URL}brand/stack.svg`
const brandDark = `${import.meta.env.BASE_URL}brand/stack-dark.svg`

function StackLogo({ theme }) {
  return (
    <picture className="brand-lockup">
      {theme === 'system' && <source media="(prefers-color-scheme: dark)" srcSet={brandDark} />}
      <img src={theme === 'dark' ? brandDark : brand} width="370" height="100" alt="Stack" />
    </picture>
  )
}

export default function App() {
  const { state, committed, recovery, setState, status, error } = useStudyStore()
  const [route, setRoute] = useState(parseHash)
  const [date, setDate] = useState(localDate)
  const [focus, setFocus] = useState(false)
  // Stamped just before a learner edit so the sign-in prompt counts completed tasks, never imports or account pulls.
  const learnerEdit = useRef(0)
  const editStudy = useCallback((edit) => {
    learnerEdit.current = Date.now()
    setState((before) => trackAchievements(before, edit(before), date))
  }, [date, setState])
  const [settings, setSettings] = useState(false)
  const [more, setMore] = useState(false)
  const [manifest, setManifest] = useState(null)
  const [notice, setNotice] = useState('')
  const [online, setOnline] = useState(navigator.onLine)
  const [searching, setSearching] = useState(false)
  const [promptOpen, setPromptOpen] = useState(false)
  const [registration, setRegistration] = useState(null)
  const moreTrigger = useRef(null)
  const moreSheet = useRef(null)
  const theme = state?.settings.theme || 'system'
  const reduceMotion = state?.settings.reduceMotion
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.toggleAttribute('data-still', Boolean(reduceMotion))
    const preference = matchMedia('(prefers-color-scheme: dark)')
    const update = () => {
      const dark = theme === 'dark' || (theme === 'system' && preference.matches)
      document.querySelector('meta[name="theme-color"]').content = dark ? '#101a19' : '#f6f7f3'
    }
    update()
    preference.addEventListener('change', update)
    return () => preference.removeEventListener('change', update)
  }, [theme, reduceMotion])
  const squad = useSquad(committed, date)
  // Returning from an email link (confirm, magic link, password reset) opens the account section.
  const account = useAccount(state, setState, () => setSettings('sync'), error)
  const signInPrompt = useSignInPrompt({ state, learnerEdit, signedIn: account.signedIn, configured: Boolean(account.config), online })
  const {
    offlineReady: [offlineReady],
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW: (_url, worker) => setRegistration(worker),
  })
  useEffect(() => {
    if (!registration) return
    const check = () => {
      if (navigator.onLine && document.visibilityState === 'visible')
        registration.update().catch((problem) => console.warn('Unable to check for an offline update:', problem))
    }
    const timer = setInterval(check, 60 * 60 * 1000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [registration])
  useEffect(() => {
    if (!more) return
    moreSheet.current?.querySelector('button')?.focus()
    const dismiss = (event) => {
      if (!moreSheet.current?.contains(event.target) && !moreTrigger.current?.contains(event.target)) setMore(false)
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
    }
  }, [more])
  useEffect(() => {
    const onKey = (event) => {
      if (document.querySelector('dialog[open]')) return
      if (event.key === 'Escape' && moreSheet.current) {
        setMore(false)
        moreTrigger.current?.focus()
      }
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
    const handleHash = () => {
      setFocus(false)
      setRoute(parseHash())
    }
    // A PWA left open overnight should roll over to the new day. There is no end date to clamp to.
    const handleVisible = () => document.visibilityState === 'visible' && setDate(localDate())
    const rollover = setInterval(handleVisible, 30_000)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOnline)
    window.addEventListener('hashchange', handleHash)
    document.addEventListener('visibilitychange', handleVisible)
    return () => {
      clearInterval(rollover)
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOnline)
      window.removeEventListener('hashchange', handleHash)
      document.removeEventListener('visibilitychange', handleVisible)
    }
  }, [])
  const { os, mocks, lab } = state || {}
  const attempts = lab?.attempts
  const ready = useMemo(() => os && readiness(os, mocks, date, { attempts }), [os, mocks, date, attempts])
  function navigate(tab, sub = null) {
    setFocus(false)
    window.location.assign(`#${sub ? `${tab}/${sub}` : tab}`)
    setRoute({ tab, sub })
    setMore(false)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  if (!state)
    return (
      <main className="loading-screen">
        <h1><StackLogo theme={theme} /></h1>
        <p role={error ? 'alert' : 'status'}>{error || 'Opening your study workspace...'}</p>
        {recovery && <button onClick={() => downloadBackup(recovery)}>Download original records for recovery</button>}
        {error && <button onClick={() => location.reload()}>Retry storage</button>}
      </main>
    )
  const due = dueCardCount(state, date)
  const hasEvidence = ready.overall > 0 && (os.events.length >= 3 || mocks.length > 0)
  const props = { state, setState: editStudy, date, navigate, sub: route.sub, manifest, openSettings: () => setSettings(true) }
  const working = focus || state.active || state.mockDraft || state.sim.draft ||
    (route.tab === 'practice' && labProblemById[route.sub]) ||
    (route.tab === 'interview' && ['recall', 'incidents', 'cases', 'behavioural'].includes(route.sub?.split(':')[0]))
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
      <a href="#main" className="skip-link" onClick={(event) => { event.preventDefault(); document.getElementById('main').focus() }}>
        Skip to content
      </a>
      <header className="app-header">
        <a className="brand" href="#home" aria-label="Stack home" onClick={() => navigate('home')}>
          <StackLogo theme={theme} />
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
            {online ? status : `Offline · ${status}`}
            {account.signedIn && <span>· {({ syncing: 'Syncing', pending: 'Changes pending', synced: 'Synced', offline: 'Offline', error: 'Sync failed' })[account.phase] || 'Action required'}</span>}
          </span>
          <AccountButton account={account} onOpen={() => setSettings('sync')} />
          <SprintChip state={state} date={date} navigate={navigate} />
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
          {hasEvidence ? <div className="deadline">
            <p className="eyebrow">Practice evidence</p>
            <p>
              {ready.overall}% <BandBadge band={ready.band} />
            </p>
            <Meter value={ready.overall} band={ready.band} label="Overall mastery" />
          </div> : <button className="rail-check" onClick={() => navigate('practice', 'check')}>
            <Code2 size={18} /> Find your starting point
            <small>Check your skills on real problems.</small>
          </button>}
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
        <main id="main" className="main-content" tabIndex={-1}>
          {error && (
            <div className="alert danger" role="alert">
              {error}
              <button onClick={() => downloadBackup(state)}>Export backup</button>
            </div>
          )}
          {account.signedIn && (account.phase === 'error' || account.phase === 'choice-later') && (
            <div className="alert" role="status">
              <span>{account.phase === 'error' ? `Sync failed: ${account.syncError}` : 'Sync is paused. Choose which progress to keep.'}</span>
              <button className="secondary" onClick={() => setSettings('sync')}>Review sync</button>
            </div>
          )}
          {notice && !error && (
            <div className="alert" role="status">
              <span>{notice}</span>
              <IconButton icon={X} label="Dismiss message" onClick={() => setNotice('')} />
            </div>
          )}
          {needRefresh && (
            <div className="alert">
              <span>An app update is ready. Your saved records will stay.</span>
              <button className="secondary" disabled={Boolean(working) || status !== 'Saved on device'} onClick={() => updateServiceWorker(true)}>
                <RefreshCw size={16} />
                Update
              </button>
            </div>
          )}
          {route.tab === 'home' && <Home key={date} {...props} focus={focus} setFocus={setFocus} />}
          <Suspense fallback={<p className="loading-inline">Loading…</p>}>
            {route.tab === 'practice' && <Lab {...props} />}
            {route.tab === 'path' && <Path {...props} />}
            {route.tab === 'skills' && <Skills key={route.sub} {...props} />}
            {route.tab === 'build' && <Build key={route.sub} {...props} />}
            {route.tab === 'interview' && <Interview {...props} />}
            {route.tab === 'career' && <Career {...props} />}
            {route.tab === 'squad' && <Squad squad={squad} date={date} />}
            {route.tab === 'learn' && <Lesson {...props} focus={focus} setFocus={setFocus} />}
            {route.tab === 'revise' && <Revision {...props} />}
            {route.tab === 'progress' && <Progress {...props} />}
            {route.tab === 'notes' && <Notes {...props} />}
          </Suspense>
          <footer className="page-footer">
            <span>Stack · Data Engineering</span>
            <span>{online ? status : `Offline · ${status}`}</span>
          </footer>
        </main>
      </div>
      {more && (
        <div className="more-sheet" id="more-destinations" ref={moreSheet} role="dialog" aria-label="More destinations">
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
        <button ref={moreTrigger} aria-controls={more ? 'more-destinations' : undefined} className={!MOBILE.includes(current) || more ? 'active' : ''} aria-expanded={more} onClick={() => setMore(!more)}>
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
          navigate={navigate}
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
      <SignInPrompt
        prompt={signInPrompt}
        account={account}
        paused={Boolean(working || settings || searching || more || account.conflict || account.checkingHistory || error)}
        backup={() => downloadBackup(state)}
        os={state.os}
        date={date}
        onShownChange={setPromptOpen}
      />
      <Celebrations
        state={state}
        setState={setState}
        date={date}
        paused={Boolean(working || settings || searching || more || account.conflict || promptOpen || (online && account.checkingHistory))}
        viewBadges={() => navigate('progress', 'badges')}
      />
      {searching && (
        <Suspense fallback={null}>
          <SearchDialog notes={state.notes} onClose={() => setSearching(false)} navigate={navigate} />
        </Suspense>
      )}
    </>
  )
}
