import { useId, useLayoutEffect, useRef } from 'react'
import { ArrowDown, ArrowUpRight, X } from 'lucide-react'
import { resources } from './data/curriculum.mjs'

export function IconButton({ icon: Icon, label, className = '', ...props }) {
  return (
    <button
      type="button"
      className={`icon-button ${className}`}
      title={label}
      aria-label={label}
      {...props}
    >
      <Icon size={19} aria-hidden="true" />
    </button>
  )
}
export function Tag({ children, tone = '' }) {
  return <span className={`tag ${tone}`}>{children}</span>
}
export function SectionTitle({ eyebrow, title, aside }) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h2>{title}</h2>
      </div>
      {aside}
    </div>
  )
}
export function Empty({ title, children, action }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p>{children}</p>
      {action}
    </div>
  )
}
export function Progress({ value, label }) {
  return (
    <div
      className="progress"
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  )
}
export function Resource({ id, manifest }) {
  const resource = resources[id]
  if (!resource) return null
  const checked = manifest?.results?.find((item) => item.id === id)
  return (
    <a className="resource" href={resource.url} target="_blank" rel="noreferrer">
      <div>
        <strong>{resource.title}</strong>
        <small>
          {resource.kind} ·{' '}
          {checked?.verified
            ? `Checked ${checked.checkedAt.slice(0, 10)}`
            : 'Link not verified on this network'}
        </small>
      </div>
      <ArrowUpRight size={18} />
    </a>
  )
}
// closable={false} is for decisions that must be made here: no close button, Escape and the backdrop do nothing,
// and the dialog reopens if the browser force-closes it.
export function Dialog({ title, children, onClose, wide = false, className = '', describedBy, onKeyDown, closable = true }) {
  const ref = useRef(null)
  const titleId = useId()
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    // showModal focuses the first control; a dialog can name its main action instead.
    dialog.querySelector('[data-autofocus]')?.focus()
    const reopen = () => !closable && dialog.isConnected && dialog.showModal()
    dialog.addEventListener('close', reopen)
    return () => {
      dialog.removeEventListener('close', reopen)
      dialog.close()
    }
  }, [closable])
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      className={wide ? 'wide-dialog' : className}
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        if (closable) onClose()
        else event.preventDefault()
      }}
      onClick={(event) => {
        if (closable && event.target === ref.current) onClose()
      }}
    >
      <div className="dialog-header">
        <h2 id={titleId}>{title}</h2>
        {closable && <IconButton icon={X} label="Close dialog" onClick={onClose} />}
      </div>
      <div className="dialog-body">{children}</div>
    </dialog>
  )
}
export function Architecture({ steps }) {
  return (
    <figure className="architecture" aria-label="Data flow architecture">
      {steps.map((step, index) => (
        <div key={index}>
          <div className="flow-step">
            <span className="mono">
              {Array.isArray(step) ? step[0] : String(index + 1).padStart(2, '0')}
            </span>
            <div>
              <strong>{Array.isArray(step) ? step[1] : step}</strong>
              {Array.isArray(step) && <small>{step[2]}</small>}
            </div>
          </div>
          {index < steps.length - 1 && (
            <ArrowDown size={18} className="flow-arrow" aria-hidden="true" />
          )}
        </div>
      ))}
    </figure>
  )
}
