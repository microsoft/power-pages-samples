import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { errorMessage, useSupport } from '../SupportContext'
import { searchSupport } from '../data'
import Dialog from './Dialog'
import Field from './Field'
import { caseDetailsLimit } from '../services/supportApi'

const steps = ['Product', 'Impact', 'Details', 'Review']

export default function IssueDialog() {
  const { issueOpen, setIssueOpen, cases, articles, products, isDemo, phase, submitCase } = useSupport()
  const [description, setDescription] = useState('')
  const [impact, setImpact] = useState('')
  const [product, setProduct] = useState('')
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const stepHeading = useRef<HTMLHeadingElement>(null)
  const navigate = useNavigate()
  const results = searchSupport(description, cases, articles).slice(0, 3)
  const descriptionLimit = caseDetailsLimit - '\n\nBusiness impact: '.length - impact.length
  const descriptionTooLong = !isDemo && description.length > descriptionLimit
  useEffect(() => { if (issueOpen && step > 0) stepHeading.current?.focus() }, [step, issueOpen])
  function next(event: FormEvent) {
    event.preventDefault()
    if (step < 3) setStep(step + 1)
  }
  async function save() {
    if (saving) return
    setSaving(true); setError('')
    try {
      const id = await submitCase(description.trim(), impact, product || undefined)
      setIssueOpen(false); setDescription(''); setImpact(''); setProduct(''); setStep(0)
      navigate(`/cases/${id}`)
    } catch (error) { setError(errorMessage(error)) }
    finally { setSaving(false) }
  }
  const productName = products.find(item => item.id === product)?.name
  return <Dialog id="issue-dialog" open={issueOpen} onClose={() => setIssueOpen(false)} title="Report an issue">
    <p className="notice">{isDemo ? 'Demo only. You can prepare a local draft, but no case is submitted to support. Do not include sensitive information.' : 'Submitting creates a case for your signed-in contact. Do not include passwords, payment-card details or sensitive identity information.'}</p>
    <ol className="issue-steps" aria-label="Report progress">
      {steps.map((label, index) => <li key={label} aria-current={index === step ? 'step' : undefined}>
        <span aria-hidden="true">{index + 1}</span><strong>{label}</strong>
      </li>)}
    </ol>
    <form className="stack issue-form" onSubmit={next}>
      <div className="issue-step-heading">
        <p>Step {step + 1} of {steps.length}</p>
        <h3 ref={stepHeading} tabIndex={-1}>{['What is this about?', 'How are you affected?', 'Tell us what happened', 'Review your report'][step]}</h3>
      </div>
      {step === 0 && <div className="stack">
        <p className="muted">Choose a product if it helps describe your issue. You can continue without one.</p>
        {!isDemo && products.length > 0
          ? <div className="field"><label htmlFor="issue-product">Product (optional)</label><select id="issue-product" value={product} onChange={event => setProduct(event.target.value)}><option value="">No product selected</option>{products.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
          : <p className="issue-empty">No product selection is available.</p>}
      </div>}
      {step === 1 && <div className="field"><label htmlFor="issue-impact">How is this affecting you?</label><select id="issue-impact" required value={impact} onChange={event => setImpact(event.target.value)}>
        <option value="">Choose an impact</option><option>Work is blocked</option><option>Service is impaired</option><option>I have a question</option>
      </select></div>}
      {step === 2 && <Field id="issue-description" label="What do you need help with?" value={description} required multiline placeholder="Describe the product, task and what happened"
        maxLength={isDemo ? undefined : descriptionLimit}
        hint={isDemo ? undefined : `The case description and selected impact must fit within 1,898 characters.${descriptionTooLong ? ' Shorten the description before continuing.' : ''}`}
        onChange={setDescription} />}
      {step === 3 && <div className="stack">
        <div className="issue-review">
          <div><span>Product</span><strong><bdi>{productName || 'Not selected'}</bdi></strong><button className="text-link" type="button" onClick={() => setStep(0)}>Change product</button></div>
          <div><span>Impact</span><strong>{impact}</strong><button className="text-link" type="button" onClick={() => setStep(1)}>Change impact</button></div>
          <div><span>Details</span><p dir="auto">{description}</p><button className="text-link" type="button" onClick={() => setStep(2)}>Change details</button></div>
        </div>
        <section className="issue-guidance" aria-label="Related guidance">
          <h3>Related guidance</h3>
          <p>These may help before you {isDemo ? 'save your draft' : 'submit your case'}.</p>
          {results.length ? results.map(result => <Link className="text-link" to={result.path} key={result.id} onClick={() => setIssueOpen(false)}><bdi>{result.title}</bdi></Link>) : <p>No related cases or articles were found.</p>}
        </section>
        <p className="error" role="alert">{error}</p>
      </div>}
      <div className="actions">
        {step > 0 && <button className="button secondary" type="button" disabled={saving} onClick={() => setStep(step - 1)}>Back</button>}
        {step < 3
          ? <button className="button" type="submit" disabled={(step === 1 && !impact) || (step === 2 && (!description.trim() || descriptionTooLong))}>{step === 2 ? 'Check for matches' : 'Continue'}</button>
          : <button className="button" type="button" disabled={saving || phase !== 'ready'} onClick={() => void save()}>{saving ? 'Saving…' : isDemo ? 'Save local issue draft' : 'Submit case'}</button>}
        <button className="button secondary" type="button" disabled={saving} onClick={() => setIssueOpen(false)}>Cancel</button>
      </div>
    </form>
  </Dialog>
}
