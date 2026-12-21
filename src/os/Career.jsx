import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowUpRight, Bookmark, BriefcaseBusiness, Copy, Search, ShieldAlert } from 'lucide-react'
import { companies, companyById, CATEGORIES, DEFAULT_FOCUS } from '../data/career/companies.mjs'
import { MODES, COMPANY_STATUSES, APPLICATION_STAGES, LOCATIONS, FOCUS_SKILLS, emptyCareer, interviewReadiness, profileCompatibility, compensationFit, priorityClass } from '../career/career.mjs'
import { keywordGap } from '../career/keywords.mjs'
import { EVIDENCE, TOPICS, intelFor, freshness } from '../data/intel/intel.mjs'
import { labMetrics, emptyLab } from '../lab/mastery.mjs'
import { readiness } from './engine.mjs'
import { skillName } from './describe.mjs'

const VIEWS = [
  ['companies', 'Target companies'],
  ['jobs', 'Saved jobs'],
  ['market', 'Market'],
  ['toolkit', 'Resume and outreach'],
  ['applications', 'Applications'],
]
const PAGE = 15
const statusLabel = Object.fromEntries(COMPANY_STATUSES)
const fmt = (date) => (date ? new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const daysFrom = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000)
const newId = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
const useJson = (path) => {
  const [data, setData] = useState(null)
  useEffect(() => {
    let live = true
    fetch(`${import.meta.env.BASE_URL}${path}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((json) => live && setData(json))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [path])
  return data
}

export default function Career({ state, setState, date, sub, navigate }) {
  const career = { ...emptyCareer(), ...(state.career || {}) }
  const skills = useMemo(() => readiness(state.os, state.mocks, date, state.lab).skills, [state.os, state.mocks, date, state.lab])
  const status = useJson('career-status.json')
  const market = useJson('intel/jobs.json')
  const update = (fn) => setState((previous) => ({ ...previous, career: fn({ ...emptyCareer(), ...(previous.career || {}) }) }))
  const target = { min: career.prefs.targetMin, max: career.prefs.targetMax }
  const merged = (company) => {
    const entry = career.companies[company.id] || {}
    return { ...company, ...entry, experienceFit: entry.experienceFit || 'unknown', compensation: entry.compensation || [], focus: DEFAULT_FOCUS[company.category], entry }
  }
  const company = sub && companyById[sub]
  const view = company ? 'company' : VIEWS.some(([id]) => id === sub) ? sub : 'companies'
  const props = { career, update, skills, date, navigate, target, merged, status, market, state }
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">DISCOVER EARLY · LEARN DEEPLY · APPLY WHEN READY</p>
          <h1>
            Career<span className="mint">.</span>
          </h1>
          <p className="page-subtitle">Research target companies from day one. Every fact shows its source; anything unsourced says Unknown. Nothing here ever applies or contacts anyone for you.</p>
        </div>
      </div>
      <ModeSwitch career={career} update={update} skills={skills} />
      <div className="tabs scroll-tabs" role="tablist" aria-label="Career views">
        {VIEWS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={view === id || (view === 'company' && id === 'companies')} onClick={() => navigate('career', id)}>
            {label}
          </button>
        ))}
      </div>
      {view === 'companies' && <Directory {...props} />}
      {view === 'company' && <CompanyDetail company={merged(company)} {...props} />}
      {view === 'jobs' && <SavedJobs {...props} />}
      {view === 'market' && <Market {...props} />}
      {view === 'toolkit' && <Toolkit {...props} />}
      {view === 'applications' && <Applications {...props} />}
    </>
  )
}

function ModeSwitch({ career, update, skills }) {
  const overall = Math.round(skills.reduce((sum, skill) => sum + skill.weight * skill.value, 0))
  const toApply = () => {
    if (window.confirm(`Switch to Application ready?\n\nYour evidence-based technical readiness is ${overall}%. This only unlocks the application tracker and drafting tools. It never applies or messages anyone. You can switch back at any time.`))
      update((current) => ({ ...current, mode: 'apply' }))
  }
  return (
    <div className={`mode-switch ${career.mode === 'apply' ? 'on' : ''}`}>
      <BriefcaseBusiness size={18} aria-hidden="true" />
      <span>
        <strong>Mode: {MODES[career.mode]}</strong>
        <small>
          {career.mode === 'explore'
            ? 'Default. Research, save openings and prepare. Readiness informs the decision to apply; it never makes it for you.'
            : 'Application tracking is on. Switch back to explore whenever you want to focus on learning.'}
        </small>
      </span>
      {career.mode === 'explore' ? (
        <button className="secondary" onClick={toApply}>
          I am ready to apply
        </button>
      ) : (
        <button className="secondary" onClick={() => update((current) => ({ ...current, mode: 'explore' }))}>
          Back to explore
        </button>
      )}
    </div>
  )
}

function Verified({ status, company }) {
  const result = status?.results?.[company.id]
  if (!result) return <small className="unverified">Link not checked yet (run npm run verify:careers)</small>
  if (result.ok) return <small className="verified">Careers page loaded on {fmt(result.checkedOn)}</small>
  return <small className="unverified">Not verified on {fmt(result.checkedOn)}: {result.note}</small>
}

function Directory({ career, skills, navigate, target, merged, status }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [priority, setPriority] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [location, setLocation] = useState('all')
  const [sort, setSort] = useState('priority')
  const [page, setPage] = useState(0)
  const rows = companies
    .map((company) => {
      const item = merged(company)
      return { item, priority: priorityClass(item, skills, target), ready: interviewReadiness(item, skills).value, comp: compensationFit(item.compensation, target) }
    })
    .filter(({ item, priority: klass }) => {
      if (query && !item.name.toLowerCase().includes(query.toLowerCase())) return false
      if (category !== 'all' && item.category !== category) return false
      if (priority !== 'all' && klass.id !== priority) return false
      if (statusFilter === 'bookmarked' && !item.entry.bookmarked) return false
      if (statusFilter !== 'all' && statusFilter !== 'bookmarked' && item.entry.status !== statusFilter) return false
      if (location !== 'all' && !(item.entry.locations || []).includes(location)) return false
      return true
    })
    .sort((a, b) => (sort === 'name' ? a.item.name.localeCompare(b.item.name) : sort === 'readiness' ? b.ready - a.ready : a.priority.id.localeCompare(b.priority.id) || b.ready - a.ready))
  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const current = Math.min(page, pages - 1)
  const counts = {
    total: companies.length,
    high: companies.filter((company) => ['high-priority', 'preparing', 'ready'].includes(career.companies[company.id]?.status)).length,
    fits: companies.filter((company) => career.companies[company.id]?.experienceFit === 'fits').length,
    pay: companies.filter((company) => compensationFit(career.companies[company.id]?.compensation || [], target).value !== null).length,
    verified: status ? Object.values(status.results).filter((item) => item.ok).length : 0,
  }
  return (
    <>
      <div className="summary-grid">
        <div>
          <small>Companies</small>
          <b>{counts.total}</b>
          <small>{counts.verified ? `${counts.verified} careers pages verified` : 'Careers links not checked yet'}</small>
        </div>
        <div>
          <small>High priority or preparing</small>
          <b>{counts.high}</b>
        </div>
        <div>
          <small>Roles at your experience (your evidence)</small>
          <b>{counts.fits}</b>
        </div>
        <div>
          <small>With sourced pay evidence</small>
          <b>{counts.pay}</b>
        </div>
      </div>
      <div className="search-field">
        <Search size={18} />
        <input aria-label="Search companies" placeholder="Search companies" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0) }} />
      </div>
      <div className="filter-row">
        <select aria-label="Category" value={category} onChange={(event) => { setCategory(event.target.value); setPage(0) }}>
          <option value="all">All categories</option>
          {Object.entries(CATEGORIES).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <select aria-label="Priority" value={priority} onChange={(event) => { setPriority(event.target.value); setPage(0) }}>
          <option value="all">All priorities</option>
          <option value="A">A · Strong target</option>
          <option value="B">B · Build skills and target</option>
          <option value="C">C · Stretch or unverified</option>
        </select>
        <select aria-label="Your status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(0) }}>
          <option value="all">Any status</option>
          <option value="bookmarked">Bookmarked</option>
          {COMPANY_STATUSES.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <select aria-label="Location" value={location} onChange={(event) => { setLocation(event.target.value); setPage(0) }}>
          <option value="all">Any location</option>
          {LOCATIONS.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <select aria-label="Sort" value={sort} onChange={(event) => setSort(event.target.value)}>
          <option value="priority">Sort: priority</option>
          <option value="readiness">Sort: your readiness for their loop</option>
          <option value="name">Sort: name</option>
        </select>
      </div>
      <p className="hint">Priority is evidence-based: A needs sourced pay near your target, roles at your experience and readiness of 60% or more. Until you or a research pass add evidence, most companies stay C. That is honest, not pessimistic.</p>
      <ol className="item-list">
        {rows.slice(current * PAGE, current * PAGE + PAGE).map(({ item, priority: klass, ready, comp }) => (
          <li key={item.id} className="item">
            <button className="item-head" onClick={() => navigate('career', item.id)}>
              <span className={`priority priority-${klass.id}`}>{klass.id}</span>
              <span className="item-title">
                <strong>
                  {item.name} {item.entry.bookmarked && <Bookmark size={13} aria-label="Bookmarked" />}
                </strong>
                <small>
                  {CATEGORIES[item.category]} · readiness for their loop {ready}% · pay {comp.label}
                  {item.entry.status ? ` · ${statusLabel[item.entry.status]}` : ''}
                </small>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <div className="pager">
        <button className="secondary" disabled={current === 0} onClick={() => setPage(current - 1)}>
          Previous
        </button>
        <span>
          Page {current + 1} of {pages} · {rows.length} companies
        </span>
        <button className="secondary" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>
          Next
        </button>
      </div>
      <p className="micro">Directory seeded with {companies.length} product, fintech, GCC and consulting employers. Add facts with sources on each company page.</p>
      {career.mode === 'explore' && <p className="micro">Learning comes first: nothing here schedules applications.</p>}
    </>
  )
}

function CompanyDetail({ company, career, update, skills, date, navigate, target, status }) {
  const entry = company.entry
  const setEntry = (patch) => update((current) => ({ ...current, companies: { ...current.companies, [company.id]: { ...(current.companies[company.id] || {}), ...patch } } }))
  const ready = interviewReadiness(company, skills)
  const fit = profileCompatibility(entry.required || [], skills)
  const comp = compensationFit(company.compensation, target)
  const klass = priorityClass(company, skills, target)
  const reports = (career.reports || []).filter((item) => item.company === company.id)
  const intel = intelFor(company.id, reports)
  const [pay, setPay] = useState({ roleTitle: 'Data Engineer', experienceBand: '2-4 years', minLpa: '', typicalLpa: '', maxLpa: '', sourceUrl: '', pageDate: '', note: '', experienceFit: 'comparable' })
  const [report, setReport] = useState({ prompt: '', topic: 'sql', round: '', url: '', reportedDate: '' })
  const num = (value) => (value === '' ? null : Number(value))
  const payValid = /^https:\/\//.test(pay.sourceUrl) && [pay.minLpa, pay.typicalLpa, pay.maxLpa].some((value) => value !== '' && Number(value) > 0)
  const reportValid = report.prompt.trim().length > 10 && /^https:\/\//.test(report.url) && /^\d{4}-\d{2}(-\d{2})?$/.test(report.reportedDate)
  const byTopic = {}
  for (const item of intel) (byTopic[item.topic] ??= []).push(item)
  return (
    <article className="company">
      <button className="text-button back" onClick={() => navigate('career', 'companies')}>
        <ArrowLeft size={16} aria-hidden="true" /> All companies
      </button>
      <p className="eyebrow">{CATEGORIES[company.category].toUpperCase()}</p>
      <h2>
        {company.name} <span className={`priority priority-${klass.id}`}>{klass.id}</span>
      </h2>
      <p className="hint">
        {klass.label}: {klass.why}
      </p>
      <p>
        <a className="ext" href={status?.results?.[company.id]?.finalUrl || company.careers} target="_blank" rel="noreferrer">
          <ArrowUpRight size={15} aria-hidden="true" /> Official careers page
        </a>{' '}
        <Verified status={status} company={company} />
      </p>
      <div className="form-grid">
        <label>
          Your status
          <select value={entry.status || ''} onChange={(event) => setEntry({ status: event.target.value || undefined })}>
            <option value="">Not set</option>
            {COMPANY_STATUSES.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="checkbox-label">
          <input type="checkbox" checked={Boolean(entry.bookmarked)} onChange={(event) => setEntry({ bookmarked: event.target.checked })} />
          Bookmark
        </label>
      </div>
      <section className="three-signals" aria-label="Three separate signals">
        <div>
          <small>Profile compatibility</small>
          <b>{fit.value === null ? 'Unknown' : `${fit.value}%`}</b>
          <small>{fit.value === null ? 'Tick the skills their job descriptions ask for.' : fit.missing.length ? `Not yet shown: ${fit.missing.map(skillName).join(', ')}` : 'You show evidence for every listed skill.'}</small>
        </div>
        <div>
          <small>Interview readiness</small>
          <b>{ready.value}%</b>
          <small>{ready.gaps.length ? `Gaps: ${ready.gaps.map(skillName).join(', ')}` : 'No skill below 60% for this loop.'}</small>
        </div>
        <div>
          <small>Compensation suitability</small>
          <b>{comp.label}</b>
          <small>{comp.value ? `About ${comp.value} LPA. ${comp.basis}` : comp.basis}</small>
        </div>
      </section>
      <p className="micro">Three separate signals. None of them is a probability of being selected. Loop weights use Stack's default for {CATEGORIES[company.category].toLowerCase()} interviews, an assumption until you find better evidence.</p>

      <h3>Evidence you have gathered</h3>
      <div className="form-grid">
        <label>
          Data Engineer roles for 2–4 years seen?
          <select value={company.experienceFit} onChange={(event) => setEntry({ experienceFit: event.target.value })}>
            <option value="unknown">Unknown</option>
            <option value="fits">Yes, roles fit my experience</option>
            <option value="stretch">Mostly senior roles (stretch)</option>
          </select>
        </label>
      </div>
      <fieldset className="chips-field">
        <legend>Skills their Data Engineer job descriptions ask for</legend>
        {FOCUS_SKILLS.map((skill) => (
          <label key={skill} className="checkbox-label">
            <input
              type="checkbox"
              checked={(entry.required || []).includes(skill)}
              onChange={(event) => setEntry({ required: event.target.checked ? [...(entry.required || []), skill] : (entry.required || []).filter((item) => item !== skill) })}
            />
            {skillName(skill)}
          </label>
        ))}
      </fieldset>
      <fieldset className="chips-field">
        <legend>Locations where you have seen relevant roles</legend>
        {LOCATIONS.map((item) => (
          <label key={item} className="checkbox-label">
            <input
              type="checkbox"
              checked={(entry.locations || []).includes(item)}
              onChange={(event) => setEntry({ locations: event.target.checked ? [...(entry.locations || []), item] : (entry.locations || []).filter((value) => value !== item) })}
            />
            {item}
          </label>
        ))}
      </fieldset>
      <label className="field-label">
        Notes
        <textarea rows={3} value={entry.notes || ''} onChange={(event) => setEntry({ notes: event.target.value.slice(0, 4000) })} />
      </label>

      <h3>Compensation evidence</h3>
      {company.compensation.length ? (
        <ul className="plain-list">
          {company.compensation.map((item, index) => (
            <li key={`${item.sourceUrl}-${index}`}>
              {item.roleTitle} ({item.experienceBand}): {[item.minLpa, item.typicalLpa, item.maxLpa].map((value) => (value ?? '–')).join(' / ')} LPA (min / typical / max) ·{' '}
              <a href={item.sourceUrl} target="_blank" rel="noreferrer">
                source
              </a>{' '}
              {item.pageDate ? `· page date ${fmt(item.pageDate)}` : ''} · Reported (added by you){item.experienceFit === 'senior' ? ' · senior band, not used for your fit' : ''}
              <button className="text-button" onClick={() => setEntry({ compensation: company.compensation.filter((_, i) => i !== index) })}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">Unknown. No sourced figure yet. Add only numbers you can see on a page, with its link and date.</p>
      )}
      <details className="details-block">
        <summary>Add a sourced pay figure</summary>
        <div className="form-grid">
          {[
            ['roleTitle', 'Role title'],
            ['experienceBand', 'Experience band on the page'],
            ['minLpa', 'Min LPA'],
            ['typicalLpa', 'Typical LPA'],
            ['maxLpa', 'Max LPA'],
            ['sourceUrl', 'Source URL (https)'],
            ['pageDate', 'Date shown on the page (YYYY-MM-DD)'],
            ['note', 'Note (sample size, fixed vs variable)'],
          ].map(([key, label]) => (
            <label key={key}>
              {label}
              <input inputMode={key.endsWith('Lpa') ? 'decimal' : undefined} value={pay[key]} onChange={(event) => setPay({ ...pay, [key]: event.target.value })} />
            </label>
          ))}
          <label>
            Experience comparable to yours?
            <select value={pay.experienceFit} onChange={(event) => setPay({ ...pay, experienceFit: event.target.value })}>
              <option value="comparable">Comparable (1–4 years)</option>
              <option value="senior">Senior band</option>
              <option value="unclear">Unclear</option>
            </select>
          </label>
        </div>
        <button
          className="secondary"
          disabled={!payValid}
          onClick={() => {
            setEntry({ compensation: [...company.compensation, { ...pay, minLpa: num(pay.minLpa), typicalLpa: num(pay.typicalLpa), maxLpa: num(pay.maxLpa), pageDate: /^\d{4}-\d{2}-\d{2}$/.test(pay.pageDate) ? pay.pageDate : null }] })
            setPay({ ...pay, minLpa: '', typicalLpa: '', maxLpa: '', sourceUrl: '', pageDate: '', note: '' })
          }}
        >
          Save evidence
        </button>
      </details>

      <h3>Interview preparation track</h3>
      <p className="hint">
        {intel.some((item) => item.evidence !== 'simulation')
          ? 'Sourced reports appear first with their evidence class and freshness.'
          : `No sourced reports for ${company.name} yet. The track below is AI-written practice, labelled as such. Add a report you have read, with its link.`}
      </p>
      {Object.entries(byTopic).map(([topic, items]) => (
        <details key={topic} className="details-block" open={items.some((item) => item.evidence !== 'simulation') || undefined}>
          <summary>
            {TOPICS[topic]} · {items.length}
          </summary>
          <ul className="intel-list">
            {items.slice(0, 12).map((item) => (
              <li key={item.id}>
                <span className={`evidence evidence-${item.evidence}`}>{EVIDENCE[item.evidence].label}</span> <small>{freshness(item, date)}</small>
                <p>{item.prompt}</p>
                {item.sources.map((source) => (
                  <small key={source.url}>
                    <a href={source.url} target="_blank" rel="noreferrer">
                      {source.title || 'Source'}
                    </a>{' '}
                    · reported {source.reportedDate} · accessed {source.accessedOn}
                  </small>
                ))}
                {item.practice && (
                  <button className="text-button" onClick={() => navigate('practice', item.practice)}>
                    Practise it
                  </button>
                )}
                {item.panel && (
                  <button className="text-button" onClick={() => navigate('interview', 'simulator')}>
                    Rehearse in the mock panel
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      ))}
      <details className="details-block">
        <summary>Add a question a candidate reported (with its source)</summary>
        <label className="field-label">
          Question as the source states it
          <textarea rows={2} value={report.prompt} onChange={(event) => setReport({ ...report, prompt: event.target.value })} />
        </label>
        <div className="form-grid">
          <label>
            Topic
            <select value={report.topic} onChange={(event) => setReport({ ...report, topic: event.target.value })}>
              {Object.entries(TOPICS).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Round
            <input value={report.round} onChange={(event) => setReport({ ...report, round: event.target.value })} />
          </label>
          <label>
            Source URL (https)
            <input value={report.url} onChange={(event) => setReport({ ...report, url: event.target.value })} />
          </label>
          <label>
            Date of the report (YYYY-MM or YYYY-MM-DD)
            <input value={report.reportedDate} onChange={(event) => setReport({ ...report, reportedDate: event.target.value })} />
          </label>
        </div>
        <button
          className="secondary"
          disabled={!reportValid}
          onClick={() => {
            update((current) => ({ ...current, reports: [...(current.reports || []), { id: newId('rep'), company: company.id, ...report, prompt: report.prompt.trim(), accessedOn: date }] }))
            setReport({ prompt: '', topic: report.topic, round: '', url: '', reportedDate: '' })
          }}
        >
          Save as candidate-reported
        </button>
      </details>
      <h3>Preparation plan</h3>
      <ol>
        {ready.gaps.slice(0, 3).map((skill) => (
          <li key={skill}>
            Raise {skillName(skill)}:{' '}
            <button className="text-button" onClick={() => navigate(skill === 'sql' || skill === 'python' ? 'practice' : 'skills', skill)}>
              {skill === 'sql' || skill === 'python' ? 'graded practice' : 'topic track'}
            </button>
          </li>
        ))}
        <li>
          Run a{' '}
          <button className="text-button" onClick={() => navigate('interview', 'simulator')}>
            mock panel
          </button>{' '}
          and close one{' '}
          <button className="text-button" onClick={() => navigate('interview', 'incidents')}>
            incident lab
          </button>
          .
        </li>
      </ol>
    </article>
  )
}

const freshnessOf = (job, date) => {
  if (job.closesOn && job.closesOn < date) return 'Closed (closing date passed)'
  if (job.fetchedOn) {
    if (job.updatedOn && daysFrom(job.updatedOn, date) <= 7) return 'Newly posted'
    return daysFrom(job.fetchedOn, date) <= 7 ? 'Recently verified' : 'Active, not independently confirmed'
  }
  return 'Verification required'
}

function SavedJobs({ career, update, skills, date }) {
  const [form, setForm] = useState({ title: '', company: '', url: '', location: '', postedOn: '', closesOn: '', notes: '' })
  const jobs = Object.entries(career.jobs)
  const valid = form.title.trim() && /^https:\/\//.test(form.url)
  return (
    <>
      <p className="hint">Save openings without applying. Always confirm on the official careers site that a posting is still open; Stack cannot see that live.</p>
      {jobs.length ? (
        <ul className="item-list">
          {jobs.map(([key, job]) => {
            const fresh = freshnessOf(job, date)
            const closing = job.closesOn && daysFrom(date, job.closesOn)
            const fit = profileCompatibility(job.skills || [], skills)
            return (
              <li key={key} className="item job">
                <div>
                  <strong>{job.title}</strong> <small>{job.company}</small>
                  <p className="micro">
                    {job.location} · <span className="state-badge">{fresh}</span>
                    {job.fetchedOn ? ` · fetched ${fmt(job.fetchedOn)} from ${job.source}` : ''}
                    {closing !== undefined && closing !== '' && closing >= 0 && closing <= 7 ? ` · closes in ${closing} day(s)` : ''}
                    {fit.value !== null ? ` · profile compatibility ${fit.value}%` : ''}
                  </p>
                  <a className="ext" href={job.url} target="_blank" rel="noreferrer">
                    <ArrowUpRight size={14} aria-hidden="true" /> Official posting
                  </a>
                  <button className="text-button" onClick={() => update((current) => { const next = { ...current.jobs }; delete next[key]; return { ...current, jobs: next } })}>
                    Remove
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="hint">No saved jobs yet. Save from Market, or add one you found.</p>
      )}
      <details className="details-block">
        <summary>Add an opening you found</summary>
        <div className="form-grid">
          {[
            ['title', 'Job title'],
            ['company', 'Company'],
            ['url', 'Official posting URL (https)'],
            ['location', 'Location'],
            ['postedOn', 'Posted on (YYYY-MM-DD)'],
            ['closesOn', 'Closes on (YYYY-MM-DD, if stated)'],
            ['notes', 'Notes'],
          ].map(([key, label]) => (
            <label key={key}>
              {label}
              <input value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
            </label>
          ))}
        </div>
        <button
          className="secondary"
          disabled={!valid}
          onClick={() => {
            const clean = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null)
            update((current) => ({ ...current, jobs: { ...current.jobs, [newId('job')]: { ...form, postedOn: clean(form.postedOn), closesOn: clean(form.closesOn), savedOn: date } } }))
            setForm({ title: '', company: '', url: '', location: '', postedOn: '', closesOn: '', notes: '' })
          }}
        >
          Save opening
        </button>
      </details>
    </>
  )
}

function Market({ market, career, update, date }) {
  if (!market)
    return (
      <div className="callout">
        <p>
          <ShieldAlert size={15} aria-hidden="true" /> No fetched openings yet. Run <code>npm run refresh:jobs</code> on your computer. It reads only public job-board APIs of companies whose boards were confirmed, filters Data Engineer roles in India and records the fetch date. Market insights here come only from those real postings.
        </p>
      </div>
    )
  const top = Object.entries(market.frequency || {})
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
  return (
    <>
      <p className="hint">
        Fetched {fmt(market.fetchedOn)} from {market.sources.filter((item) => item.ok).length} public job board(s). {market.jobs.length} relevant opening(s). These are real postings at fetch time; confirm they are still open before acting.
      </p>
      {top.length > 0 && (
        <section className="panel">
          <p className="eyebrow">SKILLS ASKED IN THESE POSTINGS · MARKET EVIDENCE, NOT ASSUMPTION</p>
          <ul className="split-list">
            {top.map(([skill, count]) => (
              <li key={skill}>
                <span>{skill}</span>
                <small>
                  {count} of {market.jobs.length} postings
                </small>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ul className="item-list">
        {market.jobs.map((job) => (
          <li key={job.key} className="item job">
            <div>
              <strong>{job.title}</strong> <small>{job.company}</small>
              <p className="micro">
                {job.location} · updated {fmt(job.updatedOn) || 'unknown'} · {job.source}
              </p>
              <a className="ext" href={job.url} target="_blank" rel="noreferrer">
                <ArrowUpRight size={14} aria-hidden="true" /> Official posting
              </a>
              <button
                className="text-button"
                disabled={Boolean(career.jobs[job.key])}
                onClick={() => update((current) => ({ ...current, jobs: { ...current.jobs, [job.key]: { title: job.title, company: job.company, url: job.url, location: job.location, postedOn: job.updatedOn, fetchedOn: job.fetchedOn, source: job.source, skills: job.skills, savedOn: date } } }))}
              >
                {career.jobs[job.key] ? 'Saved' : 'Save without applying'}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

function Toolkit({ career, update, state }) {
  const [jd, setJd] = useState('')
  const [resumeId, setResumeId] = useState(career.resumes[0]?.id || '')
  const [kind, setKind] = useState('referral')
  const [who, setWho] = useState({ company: '', role: 'Data Engineer', person: '' })
  const [copied, setCopied] = useState(false)
  const resume = career.resumes.find((item) => item.id === resumeId)
  const gap = keywordGap(jd, resume?.text || '')
  const metrics = labMetrics(state.lab || emptyLab())
  const evidence = [
    metrics.sql.independent ? `solved ${metrics.sql.independent} SQL problems against hidden tests without help` : null,
    metrics.python.independent ? `${metrics.python.independent} Python problems the same way` : null,
  ].filter(Boolean)
  const proof = evidence.length ? `Outside work I have ${evidence.join(' and ')}.` : ''
  const drafts = {
    referral: `Hi ${who.person || '[name]'},\n\nI am a data engineer with about two years of experience (SQL, dbt, Teradata, Python) and I am preparing for ${who.role} roles at ${who.company || '[company]'}. ${proof}\n\nIf you think my profile fits, would you be open to referring me for [job ID / link]? I am happy to share my resume and a short summary of a pipeline I built. No problem at all if not.\n\nThank you,\n[your name]`,
    recruiter: `Hello ${who.person || '[name]'},\n\nI saw the ${who.role} opening at ${who.company || '[company]'} ([link]). I work on [one concrete pipeline: sources, volume, outcome]. ${proof}\n\nCould we have a short call about the role and what the interview loop looks like?\n\nRegards,\n[your name]`,
    followup: `Hi ${who.person || '[name]'},\n\nFollowing up on my application for ${who.role} at ${who.company || '[company]'} submitted on [date]. I remain very interested. Is there anything else I can share?\n\nThank you,\n[your name]`,
  }
  return (
    <>
      <div className="callout warn">
        <p>Never add a skill, number or achievement you cannot defend in an interview. Drafts below use only facts Stack can verify (graded practice counts) and placeholders you fill in honestly.</p>
      </div>
      <section className="panel">
        <h3>Resume versions</h3>
        {career.resumes.map((item) => (
          <details key={item.id} className="details-block">
            <summary>{item.name}</summary>
            <textarea rows={8} aria-label={`Resume ${item.name}`} value={item.text} onChange={(event) => update((current) => ({ ...current, resumes: current.resumes.map((value) => (value.id === item.id ? { ...value, text: event.target.value.slice(0, 20_000) } : value)) }))} />
          </details>
        ))}
        <button
          className="secondary"
          disabled={career.resumes.length >= 20}
          onClick={() => {
            const id = newId('cv')
            update((current) => ({ ...current, resumes: [...current.resumes, { id, name: `Version ${current.resumes.length + 1}`, text: '' }] }))
            setResumeId(id)
          }}
        >
          Add a resume version (paste plain text)
        </button>
      </section>
      <section className="panel">
        <h3>Job description gap check</h3>
        <label className="field-label">
          Paste the job description
          <textarea rows={6} value={jd} onChange={(event) => setJd(event.target.value)} />
        </label>
        <label>
          Compare with
          <select value={resumeId} onChange={(event) => setResumeId(event.target.value)}>
            <option value="">Choose a resume version</option>
            {career.resumes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        {jd.trim() && (
          <p className="hint">
            Asked: {gap.asked.join(', ') || 'none recognised'}. In your resume: {gap.covered.join(', ') || 'none'}. Missing: {gap.missing.join(', ') || 'none'}. Missing skills are study targets first, resume words second.
          </p>
        )}
      </section>
      <section className="panel">
        <h3>Message drafts</h3>
        <div className="segments">
          {[
            ['referral', 'Referral request'],
            ['recruiter', 'Recruiter outreach'],
            ['followup', 'Follow-up'],
          ].map(([id, label]) => (
            <button key={id} className={kind === id ? 'selected' : ''} onClick={() => setKind(id)}>
              {label}
            </button>
          ))}
        </div>
        <div className="form-grid">
          {[
            ['company', 'Company'],
            ['role', 'Role'],
            ['person', 'Their name'],
          ].map(([key, label]) => (
            <label key={key}>
              {label}
              <input value={who[key]} onChange={(event) => setWho({ ...who, [key]: event.target.value })} />
            </label>
          ))}
        </div>
        <pre className="draft">{drafts[kind]}</pre>
        <button
          className="secondary"
          onClick={() =>
            navigator.clipboard?.writeText(drafts[kind]).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            })
          }
        >
          <Copy size={15} /> {copied ? 'Copied' : 'Copy draft'}
        </button>
        <p className="micro">Stack never sends messages. You decide whether and when to send a draft.</p>
      </section>
    </>
  )
}

function Applications({ career, update, date }) {
  const [form, setForm] = useState({ company: '', role: '', jobId: '', url: '', location: '', compensation: '', resume: '', appliedOn: '', referral: 'none', recruiter: '', stage: 'Saved', followUp: '', nextAction: '', notes: '' })
  if (career.mode !== 'apply')
    return (
      <div className="callout">
        <p>Application tracking is off because you are in Explore and prepare mode, which is the default. Switch it on above when you decide to start applying. Stack never switches it on for you.</p>
      </div>
    )
  const list = career.applications
  const applied = list.filter((item) => !['Saved', 'Preparing', 'Ready to apply', 'Referral requested'].includes(item.stage))
  const responded = applied.filter((item) => !['Applied', 'Rejected', 'Withdrawn', 'On hold'].includes(item.stage))
  const setApp = (id, patch) => update((current) => ({ ...current, applications: current.applications.map((item) => (item.id === id ? { ...item, ...patch } : item)) }))
  const clean = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null)
  return (
    <>
      <div className="summary-grid">
        <div>
          <small>Tracked</small>
          <b>{list.length}</b>
        </div>
        <div>
          <small>Applied or beyond</small>
          <b>{applied.length}</b>
        </div>
        <div>
          <small>Got a response</small>
          <b>{responded.length}</b>
          <small>{applied.length ? `${Math.round((responded.length / applied.length) * 100)}% of applications` : ''}</small>
        </div>
        <div>
          <small>Follow-ups due</small>
          <b>{list.filter((item) => item.followUp && item.followUp <= date && !['Offer', 'Rejected', 'Withdrawn'].includes(item.stage)).length}</b>
        </div>
      </div>
      <p className="micro">Analytics use only the applications you recorded. Stack never marks anything as applied by itself.</p>
      <ul className="item-list">
        {list.map((item) => (
          <li key={item.id} className="item job">
            <div>
              <strong>{item.role}</strong> <small>{item.company}</small>
              <div className="form-grid">
                <label>
                  Stage
                  <select value={item.stage} onChange={(event) => setApp(item.id, { stage: event.target.value })}>
                    {APPLICATION_STAGES.map((stage) => (
                      <option key={stage}>{stage}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Follow-up on
                  <input type="date" value={item.followUp || ''} onChange={(event) => setApp(item.id, { followUp: clean(event.target.value) })} />
                </label>
                <label>
                  Next action
                  <input value={item.nextAction || ''} onChange={(event) => setApp(item.id, { nextAction: event.target.value.slice(0, 300) })} />
                </label>
              </div>
              <details className="details-block">
                <summary>Interview rounds and notes</summary>
                {(item.interviews || []).map((round, index) => (
                  <p key={index} className="micro">
                    {round.date} · {round.round}: {round.feedback}
                  </p>
                ))}
                <button className="text-button" onClick={() => setApp(item.id, { interviews: [...(item.interviews || []), { date, round: 'Round', feedback: '' }] })}>
                  Add a round dated today
                </button>
                <textarea rows={3} aria-label="Application notes" value={item.notes || ''} onChange={(event) => setApp(item.id, { notes: event.target.value.slice(0, 4000) })} />
              </details>
            </div>
          </li>
        ))}
      </ul>
      <details className="details-block">
        <summary>Track an application</summary>
        <div className="form-grid">
          {[
            ['company', 'Company'],
            ['role', 'Role'],
            ['jobId', 'Job ID'],
            ['url', 'Application URL'],
            ['location', 'Location'],
            ['compensation', 'Your expectation (LPA)'],
            ['resume', 'Resume version'],
            ['appliedOn', 'Applied on (YYYY-MM-DD)'],
            ['recruiter', 'Recruiter'],
            ['followUp', 'Follow-up on (YYYY-MM-DD)'],
            ['nextAction', 'Next action'],
          ].map(([key, label]) => (
            <label key={key}>
              {label}
              <input value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
            </label>
          ))}
          <label>
            Referral
            <select value={form.referral} onChange={(event) => setForm({ ...form, referral: event.target.value })}>
              <option value="none">None</option>
              <option value="requested">Requested</option>
              <option value="received">Received</option>
            </select>
          </label>
          <label>
            Stage
            <select value={form.stage} onChange={(event) => setForm({ ...form, stage: event.target.value })}>
              {APPLICATION_STAGES.map((stage) => (
                <option key={stage}>{stage}</option>
              ))}
            </select>
          </label>
        </div>
        <button
          className="secondary"
          disabled={!form.company.trim() || !form.role.trim()}
          onClick={() => {
            update((current) => ({ ...current, applications: [...current.applications, { ...form, id: newId('app'), appliedOn: clean(form.appliedOn), followUp: clean(form.followUp), interviews: [] }] }))
            setForm({ ...form, company: '', role: '', jobId: '', url: '', appliedOn: '', followUp: '', nextAction: '', notes: '' })
          }}
        >
          Track it
        </button>
      </details>
    </>
  )
}
