import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowUpRight, Bookmark, BriefcaseBusiness, Copy, MessagesSquare, Search, ShieldAlert } from 'lucide-react'
import { companies, companyById, CATEGORIES, DEFAULT_FOCUS } from '../data/career/companies.mjs'
import { packById } from '../data/behaviouralPacks.mjs'
import { marketRoles } from '../data/career/roles.mjs'
import { MODES, COMPANY_STATUSES, APPLICATION_STAGES, LOCATIONS, FOCUS_SKILLS, emptyCareer, interviewReadiness, profileCompatibility, compensationFit, priorityClass, twoYearFit } from '../career/career.mjs'
import { keywordGap } from '../career/keywords.mjs'
import { EVIDENCE, TOPICS, intelFor, freshness } from '../data/intel/intel.mjs'
import { labMetrics, emptyLab } from '../lab/mastery.mjs'
import { readiness } from './engine.mjs'
import { validDate, reportDate, sourceUrl } from '../validation.mjs'
import { skillName } from './describe.mjs'

const VIEWS = [
  ['companies', 'Target companies'],
  ['jobs', 'Saved jobs'],
  ['market', 'Market'],
  ['toolkit', 'Resume and outreach'],
  ['applications', 'Applications'],
]
const PAGE = 15
const roleGroups = {
  direct: 'Data engineering · includes 2 years',
  related: 'Related roles · includes 2 years',
  outside: 'Outside the 2-year range',
  unknown: 'Experience not reviewed',
}
const skillLabels = {
  etl: 'ETL', modeling: 'Data modelling', warehousing: 'Data warehousing', quality: 'Data quality',
  azure: 'Azure', linux: 'Linux', jenkins: 'Jenkins', gcp: 'GCP', docker: 'Docker', kafka: 'Kafka',
  java: 'Java', javascript: 'JavaScript', bpm: 'BPM', scala: 'Scala', flink: 'Flink', iceberg: 'Iceberg', delta: 'Delta Lake', terraform: 'Terraform',
}
const jobSkills = (job) => (job.skills || []).map((id) => Object.hasOwn(skillLabels, id) ? skillLabels[id] : skillName(id)).join(', ')
const experienceBand = (job) => job.minYears == null ? '' : `${job.minYears}${job.maxYears == null ? '+' : `–${job.maxYears}`} years`
const jobRoute = (view, key) => `${view}:${encodeURIComponent(key)}`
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
  const stored = { ...emptyCareer(), ...(state.career || {}) }
  const skills = useMemo(() => readiness(state.os, state.mocks, date, state.lab).skills, [state.os, state.mocks, date, state.lab])
  const status = useJson('career-status.json')
  const market = useJson('intel/jobs.json')
  const roles = useMemo(() => marketRoles(market), [market])
  const jobs = useMemo(() => {
    const latest = new Map(roles.map((role) => [role.key, role]))
    return Object.fromEntries(Object.entries(stored.jobs).map(([key, saved]) => {
      const role = latest.get(key)
      return [key, role?.url === saved.url && role ? { ...saved, ...role } : saved]
    }))
  }, [roles, stored.jobs])
  const career = { ...stored, jobs }
  const update = (fn) => setState((previous) => ({ ...previous, career: fn({ ...emptyCareer(), ...(previous.career || {}) }) }))
  const target = { min: career.prefs.targetMin, max: career.prefs.targetMax }
  const merged = (company) => {
    const entry = career.companies[company.id] || {}
    return { ...company, ...entry, experienceFit: entry.experienceFit || 'unknown', compensation: entry.compensation || [], focus: DEFAULT_FOCUS[company.category], entry, roles: roles.filter((job) => job.companyId === company.id) }
  }
  const company = Object.hasOwn(companyById, sub) && companyById[sub]
  const [section, jobId] = (sub || '').split(':')
  const jobKey = jobId && Object.keys(career.jobs).find((key) => encodeURIComponent(key) === jobId)
  const view = company ? 'company' : VIEWS.some(([id]) => id === section) ? section : 'companies'
  const props = { career, update, skills, date, navigate, target, merged, status, market, roles, state, jobKey, job: jobKey ? career.jobs[jobKey] : null }
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">DISCOVER EARLY · LEARN DEEPLY · APPLY WHEN READY</p>
          <h1>
            Career<span className="mint">.</span>
          </h1>
          <p className="page-subtitle">Compare requirements with your own practice. Missing information stays unknown. Nothing is sent on your behalf.</p>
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
      {view === 'company' && <CompanyDetail key={company.id} company={merged(company)} {...props} />}
      {view === 'jobs' && <SavedJobs {...props} />}
      {view === 'market' && <Market {...props} />}
      {view === 'toolkit' && <Toolkit key={sub} {...props} />}
      {view === 'applications' && <Applications key={sub} {...props} />}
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
            ? 'Research and save openings. Turn on tracking only when it helps.'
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
  if (!result) return <small className="unverified">Link not checked yet</small>
  if (result.ok) return <small className="verified">Careers page loaded on {fmt(result.checkedOn)}</small>
  return <small className="unverified">Not verified on {fmt(result.checkedOn)}: {result.note}</small>
}

function Directory({ career, skills, navigate, target, merged, status, roles }) {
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
      <section className="panel">
        <h3>India · 2 years of experience · {target.min}+ LPA target</h3>
        <p className="hint">
          {roles.filter((job) => twoYearFit(job) === 'direct').length} data engineering and {roles.filter((job) => twoYearFit(job) === 'related').length} related roles listed a range that includes 2 years. These are dated examples, not hiring odds. Pay is unknown until you add a source.
        </p>
        <button className="secondary" onClick={() => navigate('career', 'market')}>Compare roles and skills</button>
      </section>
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
          <small>Companies you marked as a fit</small>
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
      <p className="hint">A–C is your personal priority, not a hiring score. It uses your own experience and pay evidence, separately from the reviewed postings.</p>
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
                  {CATEGORIES[item.category]} · {ready ? `Practice estimate ${ready}%` : 'Not assessed yet'} · pay {comp.label}
                  {item.entry.status ? ` · ${statusLabel[item.entry.status]}` : ''}
                </small>
                {item.roles.length > 0 && <small>{item.roles.some((job) => twoYearFit(job) === 'direct') ? 'Data engineering · includes 2 years' : item.roles.some((job) => twoYearFit(job) === 'related') ? 'Related role · includes 2 years' : 'See experience requirements'}</small>}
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

function CompanyDetail({ company, career, update, skills, date, navigate, target, status, market }) {
  const entry = company.entry
  const setEntry = (patch) => update((current) => ({ ...current, companies: { ...current.companies, [company.id]: { ...(current.companies[company.id] || {}), ...patch } } }))
  const ready = interviewReadiness(company, skills)
  const fit = profileCompatibility(entry.required || [], skills)
  const comp = compensationFit(company.compensation, target)
  const klass = priorityClass(company, skills, target)
  const reports = (career.reports || []).filter((item) => item.company === company.id)
  const intel = intelFor(company.id, reports)
  const [pay, setPay] = useState({ roleTitle: 'Data Engineer', experienceBand: '', minLpa: '', typicalLpa: '', maxLpa: '', sourceUrl: '', pageDate: '', note: '', experienceFit: 'comparable' })
  const [report, setReport] = useState({ prompt: '', topic: 'sql', round: '', url: '', reportedDate: '' })
  const [expanded, setExpanded] = useState([])
  const num = (value) => (value.trim() === '' ? null : Number(value))
  const figures = [pay.minLpa, pay.typicalLpa, pay.maxLpa].map(num).filter((value) => value !== null)
  const payValid = sourceUrl(pay.sourceUrl) && validDate(pay.pageDate) && pay.pageDate <= date &&
    figures.length > 0 && figures.every((n, i) => n > 0 && n <= 500 && (!i || n >= figures[i - 1]))
  const reportValid = report.prompt.trim().length > 10 && sourceUrl(report.url) && reportDate(report.reportedDate) && report.reportedDate <= date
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
        <a className="ext" href={status?.results?.[company.id]?.ok ? status.results[company.id].finalUrl : company.careers} target="_blank" rel="noreferrer">
          <ArrowUpRight size={15} aria-hidden="true" /> Official careers page
        </a>{' '}
        <Verified status={status} company={company} />
      </p>
      <p>
        <button className="secondary" onClick={() => navigate('interview', `behavioural:${company.id}`)}>
          <MessagesSquare size={16} aria-hidden="true" /> Prepare behavioural round
        </button>{' '}
        <small className="hint">{packById[company.id] ? `${packById[company.id].framework} from ${company.name}’s official pages` : 'Universal framework (no verified values pack yet)'}</small>
      </p>
      {company.roles.length > 0 && (
        <RoleList roles={company.roles} {...{ career, update, date, navigate, market, target }} />
      )}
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
          <b>{ready.value ? `${ready.value}%` : 'Not assessed yet'}</b>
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
          Have you found roles matching your experience?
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

      <h3>Compensation evidence · {target.min}+ LPA target</h3>
      {company.compensation.length ? (
        <ul className="plain-list">
          {company.compensation.map((item, index) => (
            <li key={`${item.sourceUrl}-${index}`}>
              {item.roleTitle} ({item.experienceBand}): {[item.minLpa, item.typicalLpa, item.maxLpa].map((value) => (value ?? '–')).join(' / ')} LPA (min / typical / max) ·{' '}
              <a href={item.sourceUrl} target="_blank" rel="noreferrer">
                source
              </a>{' '}
              · page date {fmt(item.pageDate) || 'Unknown'} · Reported (added by you){['senior', 'unclear'].includes(item.experienceFit) ? ' · not comparable, excluded from fit' : ''}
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
        {company.roles.length > 0 && (
          <label className="field-label">
            Posting that states the pay (optional)
            <select value={company.roles.some((role) => role.url === pay.sourceUrl) ? pay.sourceUrl : ''} onChange={(event) => {
              const role = company.roles.find((item) => item.url === event.target.value)
              setPay({ ...pay, sourceUrl: role?.url || '', roleTitle: role?.title || '', experienceBand: role ? experienceBand(role) : '',
                experienceFit: !role || twoYearFit(role) === 'unknown' ? 'unclear' : twoYearFit(role) === 'outside' ? 'senior' : 'comparable',
                pageDate: role?.postedOn || '', minLpa: '', typicalLpa: '', maxLpa: '', note: '' })
            }}>
              <option value="">Other source</option>
              {company.roles.map((role) => <option key={role.key} value={role.url}>{role.title} · {role.location} · {role.key.split(':').at(-1)}</option>)}
            </select>
          </label>
        )}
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
              <input inputMode={key.endsWith('Lpa') ? 'decimal' : undefined} maxLength={({ roleTitle: 200, experienceBand: 100, note: 1000 })[key]} value={pay[key]} onChange={(event) => setPay({ ...pay, [key]: event.target.value })} />
            </label>
          ))}
          <label>
            Experience comparable to yours?
            <select value={pay.experienceFit} onChange={(event) => setPay({ ...pay, experienceFit: event.target.value })}>
              <option value="comparable">Comparable (includes 2 years)</option>
              <option value="senior">Senior band</option>
              <option value="unclear">Unclear</option>
            </select>
          </label>
        </div>
        <p className="hint" role="status">{company.compensation.length >= 30 ? '30 entries saved. Export before removing an entry.' :
          'Use an HTTPS source, a real page date up to today and at least one positive amount up to 500 LPA. Keep min, typical and max in order.'}</p>
        <button
          className="secondary"
          disabled={!payValid || company.compensation.length >= 30}
          onClick={() => {
            setEntry({ compensation: [...company.compensation, { ...pay, minLpa: num(pay.minLpa), typicalLpa: num(pay.typicalLpa), maxLpa: num(pay.maxLpa) }] })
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
            {(expanded.includes(topic) ? items : items.slice(0, 12)).map((item) => (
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
                  <button className="text-button" onClick={() => navigate('interview', `simulator:${item.panel}`)}>
                    Rehearse in the mock panel
                  </button>
                )}
              </li>
            ))}
          </ul>
          {items.length > 12 && !expanded.includes(topic) && (
            <button className="text-button" onClick={() => setExpanded([...expanded, topic])}>Show all {items.length} questions</button>
          )}
        </details>
      ))}
      <details className="details-block">
        <summary>Add a question a candidate reported (with its source)</summary>
        <label className="field-label">
          Question as the source states it
          <textarea rows={2} maxLength={2000} value={report.prompt} onChange={(event) => setReport({ ...report, prompt: event.target.value })} />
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
        <p className="hint" role="status">{career.reports.length >= 500 ? 'Report limit reached. Export your history.' : 'Enter the question, an HTTPS source and a valid report month or day up to today.'}</p>
        <button
          className="secondary"
          disabled={!reportValid || career.reports.length >= 500}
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
  return 'Status unknown · verify on the official site'
}

function RoleEvidence({ job, date, career, target }) {
  const evidence = career.companies[job.companyId]?.compensation || []
  const pay = compensationFit(evidence.filter((entry) => entry.sourceUrl === job.url), target)
  return (
    <>
      <p className="micro">
        {job.track && `${job.track} · ${experienceBand(job)} · `}
        {job.checkedOn && `Reviewed ${fmt(job.checkedOn)}`}
        {job.checkedOn && daysFrom(job.checkedOn, date) > 30 && ' · Older than 30 days; recheck requirements'}
        {job.postedOn && ` · posted ${fmt(job.postedOn)}`}
        {job.updatedOn && ` · board date ${fmt(job.updatedOn)}`}
        {(job.postedOn || job.updatedOn) && daysFrom(job.postedOn || job.updatedOn, date) > 90 && ' · Older listing; confirm it is still open'}
        {job.fetchedOn && ` · fetched ${fmt(job.fetchedOn)} from ${job.source}`}
      </p>
      {job.skills?.length > 0 && <small>Skills mentioned: {jobSkills(job)}</small>}
      <small>Posting pay: {pay.label} · your target: {target.min}+ LPA</small>
    </>
  )
}

function RoleList({ roles, career, update, date, navigate, market, target }) {
  return (
    <>
      <p className="hint">Experience ranges only. Related roles are not core data engineering. Check the official posting for availability and all requirements.</p>
      {Object.entries(roleGroups).map(([group, label]) => {
        const matches = roles.filter((job) => twoYearFit(job) === group)
        if (!matches.length) return null
        return (
          <section key={group}>
            <h3>{label} ({matches.length})</h3>
            <ul className="item-list">
              {matches.map((job) => {
                const saved = career.jobs[job.key] || Object.values(career.jobs).some((item) => item.url === job.url)
                const board = market?.sources.find((source) => source.companyId === job.companyId && source.ok)
                const missing = board && job.checkedOn && market.fetchedOn >= job.checkedOn && !market.jobs.some((item) => item.key === job.key)
                return (
                  <li key={job.key} className="item job">
                    <div>
                      <strong>{job.title}</strong>
                      <small>{job.company} · {job.location}</small>
                      <RoleEvidence job={job} date={date} career={career} target={target} />
                      {missing && <small className="unverified">Not found in the latest board snapshot.</small>}
                      <a className="ext" href={job.url} target="_blank" rel="noreferrer">
                        <ArrowUpRight size={14} aria-hidden="true" /> Official posting
                      </a>
                      {saved ? (
                        <button className="text-button" onClick={() => navigate('career', 'jobs')}>View saved jobs</button>
                      ) : (
                        <button className="text-button" onClick={() => update((current) => ({
                          ...current, jobs: { ...current.jobs, [job.key]: { ...job, savedOn: date } },
                        }))}>Save without applying</button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </>
  )
}

function TrackingLink({ job, jobKey, career, navigate }) {
  const tracked = career.applications.some((entry) => entry.url && entry.url === job.url)
  return (
    <button className="text-button" onClick={() => navigate('career', jobRoute('applications', jobKey))}>
      {tracked ? 'View tracked application' : 'Prepare tracker entry'}
    </button>
  )
}

function SavedJobs({ career, update, skills, date, navigate, target }) {
  const [form, setForm] = useState({ title: '', company: '', url: '', location: '', postedOn: '', closesOn: '', notes: '' })
  const jobs = Object.entries(career.jobs)
  const valid = form.title.trim() && sourceUrl(form.url) && (!form.postedOn || validDate(form.postedOn)) &&
    (!form.closesOn || (validDate(form.closesOn) && form.closesOn >= form.postedOn))
  return (
    <>
      <p className="hint">Save openings without applying. Always confirm on the official careers site that a posting is still open; Stack cannot see that live.</p>
      {jobs.length ? (
        <ul className="item-list">
          {jobs.map(([key, job]) => {
            const fresh = freshnessOf(job, date)
            const closing = job.closesOn && daysFrom(date, job.closesOn)
            const fit = profileCompatibility((job.skills || []).filter((id) => skills.some((skill) => skill.id === id)), skills)
            return (
              <li key={key} className="item job">
                <div>
                  <strong>{job.title}</strong> <small>{job.company}</small>
                  <p className="micro">
                    {job.location} · <span className="state-badge">{fresh}</span>
                    {closing !== undefined && closing !== '' && closing >= 0 && closing <= 7 ? ` · closes in ${closing} day(s)` : ''}
                    {fit.value !== null ? ` · practice coverage ${fit.value}% of assessed skills` : ''}
                  </p>
                  <RoleEvidence job={job} date={date} career={career} target={target} />
                  {job.notes && <p className="micro">{job.notes}</p>}
                  {sourceUrl(job.url) && <a className="ext" href={job.url} target="_blank" rel="noreferrer">
                    <ArrowUpRight size={14} aria-hidden="true" /> Official posting
                  </a>}
                  <button className="text-button" onClick={() => navigate('career', jobRoute('toolkit', key))}>Prepare resume and outreach</button>
                  <TrackingLink job={job} jobKey={key} career={career} navigate={navigate} />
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
              <input maxLength={({ title: 300, company: 200, url: 1000, location: 300, notes: 4000 })[key]} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
            </label>
          ))}
        </div>
        <p className="hint">Provide a title and HTTPS posting URL. Use real dates in order, or leave unknown dates empty.</p>
        <button
          className="secondary"
          disabled={!valid}
          onClick={() => {
            update((current) => ({ ...current, jobs: { ...current.jobs, [newId('job')]: { ...form, postedOn: form.postedOn || null, closesOn: form.closesOn || null, savedOn: date } } }))
            setForm({ title: '', company: '', url: '', location: '', postedOn: '', closesOn: '', notes: '' })
          }}
        >
          Save opening
        </button>
      </details>
    </>
  )
}

function Market({ market, career, update, date, navigate, target, roles }) {
  const top = Object.entries(market?.frequency || {})
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
  return (
    <>
      <h2>India · 2-year role matches</h2>
      <RoleList {...{ roles, career, update, date, navigate, market, target }} />
      <h3>Job board snapshot</h3>
      {market ? (
        <p className="hint">
          Fetched {fmt(market.fetchedOn)} from {market.sources.filter((item) => item.ok).length} public job board(s). {market.jobs.length} board postings in the list above. Skill counts cover the board snapshot only.
        </p>
      ) : (
        <p className="hint"><ShieldAlert size={15} aria-hidden="true" /> Board snapshot unavailable. The reviewed examples above are separate.</p>
      )}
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
    </>
  )
}

function Toolkit({ career, update, state, job, jobKey, navigate, target }) {
  const [jd, setJd] = useState(job ? jobSkills(job) : '')
  const [generalResume, setGeneralResume] = useState(career.resumes[0]?.id || '')
  const resumeId = job ? job.resumeId || '' : generalResume
  const selectResume = (id) => {
    if (!job) return setGeneralResume(id)
    update((current) => ({ ...current, jobs: { ...current.jobs, [jobKey]: { ...current.jobs[jobKey], resumeId: id } } }))
  }
  const [kind, setKind] = useState('referral')
  const [who, setWho] = useState({ company: job?.company || '', role: job?.title || 'Data Engineer', person: '' })
  const link = sourceUrl(job?.url) && who.company === job.company && who.role === job.title ? job.url : ''
  const [copied, setCopied] = useState(false)
  const resume = career.resumes.find((item) => item.id === resumeId)
  const gap = keywordGap(jd, resume?.text || '')
  const metrics = labMetrics(state.lab || emptyLab())
  const evidence = [
    metrics.sql.independent ? `solved ${metrics.sql.independent} SQL problems against hidden tests without help` : null,
    metrics.python.independent ? `solved ${metrics.python.independent} Python problems against hidden tests without help` : null,
  ].filter(Boolean)
  const proof = evidence.length ? `In practice I have ${evidence.join(' and ')}.` : ''
  const drafts = {
    budget: `Hi ${who.person || '[name]'},\n\nI am interested in the ${who.role} role at ${who.company || '[company]'} (${link || '[link]'}). I have two years of experience. Would that meet your requirements, and does the budget accommodate ${target.min}+ LPA? I would appreciate a breakdown of fixed and variable pay.\n\nThank you,\n[your name]`,
    referral: `Hi ${who.person || '[name]'},\n\nI am interested in the ${who.role} role at ${who.company || '[company]'}. My relevant experience is [specific example you can demonstrate]. ${proof}\n\nIf you think my profile fits, would you be open to referring me for ${link || '[job ID / link]'}? I am happy to share my resume and a short project summary. No problem at all if not.\n\nThank you,\n[your name]`,
    recruiter: `Hello ${who.person || '[name]'},\n\nI saw the ${who.role} opening at ${who.company || '[company]'} (${link || '[link]'}). I work on [one concrete pipeline: sources, volume, outcome]. ${proof}\n\nCould we have a short call about the role and what the interview loop looks like?\n\nRegards,\n[your name]`,
    followup: `Hi ${who.person || '[name]'},\n\nFollowing up on my application for ${who.role} at ${who.company || '[company]'} submitted on [date]. I remain very interested. Is there anything else I can share?\n\nThank you,\n[your name]`,
  }
  return (
    <>
      {job && (
        <section className="panel">
          <h3>{job.title} · {job.company}</h3>
          <p className="hint">The selected resume version stays linked to this saved job. Choosing one does not submit it.</p>
          <TrackingLink {...{ job, jobKey, career, navigate }} />
        </section>
      )}
      <div className="callout warn">
        <p>Use only skills and results you can explain. Review the two-year experience and {target.min}+ LPA target before sharing a draft. Practice counts come from graded work.</p>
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
            selectResume(id)
          }}
        >
          Add a resume version (paste plain text)
        </button>
      </section>
      <section className="panel">
        <h3>Job description gap check</h3>
        {job?.skills?.length > 0 && <p className="hint">Started with skills mentioned in the posting, including possible alternatives. Replace them with the full description for a closer comparison.</p>}
        <label className="field-label">
          Paste the job description
          <textarea rows={6} value={jd} onChange={(event) => setJd(event.target.value)} />
        </label>
        <label>
          Compare with
          <select value={resumeId} onChange={(event) => selectResume(event.target.value)}>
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
            ['budget', 'Confirm experience and pay'],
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

const blankApplication = { company: '', role: '', jobId: '', url: '', location: '', compensation: '', resume: '', appliedOn: '', referral: 'none', recruiter: '', stage: 'Saved', followUp: '', nextAction: '', notes: '' }

function Applications({ career, update, date, job, jobKey, navigate, target }) {
  const tracked = job?.url && career.applications.find((entry) => entry.url === job.url)
  const [form, setForm] = useState(() => job && !tracked ? {
    ...blankApplication, company: job.company || '', role: job.title || '', url: job.url || '', location: job.location || '',
    resume: career.resumes.find((item) => item.id === job.resumeId)?.name || '', stage: 'Preparing', compensation: `${target.min}+`,
  } : { ...blankApplication, compensation: `${target.min}+` })
  if (career.mode !== 'apply')
    return (
      <div className="callout">
        <p>Application tracking is off because you are in Explore and prepare mode, which is the default. Switch it on above when you decide to start applying. Stack never switches it on for you.</p>
      </div>
    )
  const list = tracked ? [tracked, ...career.applications.filter((entry) => entry !== tracked)] : career.applications
  const applied = list.filter((item) => !['Saved', 'Preparing', 'Ready to apply', 'Referral requested'].includes(item.stage))
  const responded = applied.filter((item) => !['Applied', 'Rejected', 'Withdrawn', 'On hold'].includes(item.stage))
  const setApp = (id, patch) => update((current) => ({ ...current, applications: current.applications.map((item) => (item.id === id ? { ...item, ...patch } : item)) }))
  const validDates = [form.appliedOn, form.followUp].every((value) => !value || validDate(value))
  const duplicate = form.url.trim() && list.some((entry) => entry.url === form.url.trim())
  const preparing = job && !tracked
  return (
    <>
      {job && <p className="hint">{job.title} · {job.company} — {tracked ? 'Already tracked. Your entry is first below.' : 'Review the details and choose Track it to save. This does not apply for you.'}</p>}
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
      {preparing && <button className="text-button" onClick={() => navigate('career', jobRoute('toolkit', jobKey))}>Review resume selection</button>}
      {!preparing && <ul className="item-list">
        {list.map((item) => (
          <li key={item.id} className="item job">
            <div>
              <strong>{item.role}</strong> <small>{item.company}</small>
              {item.resume && <small>Resume: {item.resume}</small>}
              {item.compensation && <small>Your expectation: {item.compensation} LPA</small>}
              {sourceUrl(item.url) && <a className="ext" href={item.url} target="_blank" rel="noreferrer">Official posting</a>}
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
                  <input type="date" value={item.followUp || ''} onChange={(event) => setApp(item.id, { followUp: event.target.value || null })} />
                </label>
                <label>
                  Next action
                  <input value={item.nextAction || ''} onChange={(event) => setApp(item.id, { nextAction: event.target.value.slice(0, 300) })} />
                </label>
              </div>
              <details className="details-block">
                <summary>Interview rounds and notes</summary>
                {(item.interviews || []).map((round, index) => {
                  const edit = (patch) => setApp(item.id, { interviews: item.interviews.map((entry, i) => i === index ? { ...entry, ...patch } : entry) })
                  return (
                    <fieldset key={index}>
                      <legend>Interview {index + 1}</legend>
                      <label>Round name<input maxLength={200} value={round.round || ''} onChange={(event) => edit({ round: event.target.value })} /></label>
                      <label>Interview date<input type="date" value={round.date || ''} onChange={(event) => edit({ date: event.target.value || null })} /></label>
                      <label>Round feedback<textarea rows={2} maxLength={4000} value={round.feedback || ''} onChange={(event) => edit({ feedback: event.target.value })} /></label>
                    </fieldset>
                  )
                })}
                <button className="text-button" onClick={() => setApp(item.id, { interviews: [...(item.interviews || []), { date, round: 'Round', feedback: '' }] })}>
                  Add a round dated today
                </button>
                <textarea rows={3} aria-label="Application notes" value={item.notes || ''} onChange={(event) => setApp(item.id, { notes: event.target.value.slice(0, 4000) })} />
              </details>
            </div>
          </li>
        ))}
      </ul>}
      <details className="details-block" open={preparing || undefined}>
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
              <input maxLength={({ company: 200, role: 300, url: 1000, nextAction: 300, compensation: 4000, resume: 4000 })[key]} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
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
        {!validDates && <p role="alert">Use calendar dates in YYYY-MM-DD format, or leave dates empty.</p>}
        {duplicate && <p role="alert">This posting is already tracked. Update its existing entry instead.</p>}
        {list.length >= 500 && <p role="alert">Application history is full. Export your records.</p>}
        <button
          className="secondary"
          disabled={!form.company.trim() || !form.role.trim() || !validDates || Boolean(duplicate) || list.length >= 500}
          onClick={() => {
            const entry = { ...form, url: form.url.trim(), id: newId('app'), appliedOn: form.appliedOn || null, followUp: form.followUp || null, interviews: [] }
            update((current) => ({ ...current, applications: [...current.applications, entry] }))
            setForm({ ...blankApplication, compensation: `${target.min}+` })
            if (preparing && entry.url !== job.url) navigate('career', 'applications')
          }}
        >
          Track it
        </button>
      </details>
    </>
  )
}
