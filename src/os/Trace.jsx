import { useState } from 'react'
import { ArrowRight, RotateCcw } from 'lucide-react'
import { traces } from './traces.mjs'

export default function Trace({ unit, navigate }) {
  const preferred = traces.filter((item) => item.units.includes(unit))
  const [id, setId] = useState(preferred[0]?.id || traces[0].id)
  const [variant, setVariant] = useState(false)
  const [step, setStep] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const trace = traces.find((item) => item.id === id)
  const frames = trace.run(variant)
  const current = frames[step]
  function move(index) {
    setStep(index)
    setRevealed(false)
  }
  return (
    <section className="trace" aria-label="Visual walkthrough">
      <p className="eyebrow">Step {step + 1} of {frames.length} · Simulation, not graded</p>
      <div className="form-grid">
        <label>Walkthrough
          <select value={id} onChange={(event) => { setId(event.target.value); setVariant(false); move(0) }}>
            {traces.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </label>
        <label>Example input
          <select value={Number(variant)} onChange={(event) => { setVariant(event.target.value === '1'); move(0) }}>
            {trace.modes.map((label, index) => <option key={label} value={index}>{label}</option>)}
          </select>
        </label>
      </div>
      <div aria-live="polite">
        <h3>{current.operation}</h3>
        <div className="trace-flow">
          <div><small>Input</small>{current.input.map((value) => <code key={value}>{value}</code>)}</div>
          <ArrowRight aria-hidden="true" />
          <div><small>State after this step</small>
            {revealed ? current.output.map((value) => <code key={value}>{value}</code>) : <span>Predict the result first.</span>}
          </div>
        </div>
        {revealed && <p>{current.why}</p>}
      </div>
      <div className="button-row">
        <button className="secondary" onClick={() => move(step - 1)} disabled={!step}>Back a step</button>
        {!revealed ? <button className="primary" onClick={() => setRevealed(true)}>Reveal this step</button> :
          step + 1 < frames.length ? <button className="primary" onClick={() => move(step + 1)}>Next step</button> :
            <button className="primary" onClick={() => navigate('practice', trace.lab)}>Apply in Practice</button>}
        <button className="text-button" onClick={() => move(0)}><RotateCcw size={15} /> Reset</button>
      </div>
    </section>
  )
}
