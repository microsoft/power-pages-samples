import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { errorMessage, useSupport } from '../SupportContext'
import { caseTypeLabels, type Article, type CaseType, type SearchResult, type SupportCase } from '../data'
import Dialog from './Dialog'
import Field from './Field'
import { caseDetailsLimit } from '../services/supportApi'

const steps = ['Details', 'Impact', 'Review']
const commonWords = new Set('about after again also been could customer from have help just more need only please problem really service something support that their there these they this what when where which with would your issue question does working work'.split(' '))

function relatedResults(query: string, cases: SupportCase[], articles: Article[]): SearchResult[] {
  const words = (value: string) => value.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
  const tokens = [...new Set(words(query).filter(word => word.length >= 4 && !commonWords.has(word)))]
  if (!tokens.length) return []
  const records = [
    ...cases.map(item => ({ id: item.id, title: item.title, kind: 'Case' as const, meta: item.statusLabel ?? item.status, path: `/cases/${item.id}`, text: `${item.title} ${item.summary} ${item.original}` })),
    ...articles.map(item => ({ id: item.id, title: item.title, kind: 'Article' as const, meta: item.label, path: `/articles/${item.id}`, text: `${item.title} ${item.description} ${item.keywords}` })),
  ]
  return records.map(({ text, ...item }) => {
    const recordWords = new Set(words(text)), titleWords = new Set(words(item.title))
    const score = tokens.filter(token => recordWords.has(token)).length
    const titleMatch = tokens.some(token => token.length >= 6 && titleWords.has(token))
    return { ...item, score, titleMatch }
  }).filter(item => item.score >= 2 || (tokens.length === 1 && item.titleMatch))
    .sort((a, b) => b.score - a.score || Number(b.titleMatch) - Number(a.titleMatch) || a.title.localeCompare(b.title))
    .slice(0, 3)
}

export default function IssueDialog() {
  const { issueOpen, setIssueOpen, cases, articles, products, isDemo, phase, submitCase } = useSupport()
  const [description, setDescription] = useState('')
  const [impact, setImpact] = useState('')
  const [product, setProduct] = useState('')
  const [caseType, setCaseType] = useState<CaseType | undefined>()
  const [serial, setSerial] = useState('')
  const [productDetailsOpen, setProductDetailsOpen] = useState(false)
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const stepHeading = useRef<HTMLHeadingElement>(null)
  const savingRef = useRef(false)
  const navigate = useNavigate()
  const results = relatedResults(description, cases, articles)
  const descriptionLimit = caseDetailsLimit - '\n\nBusiness impact: '.length - impact.length
  const descriptionTooLong = !isDemo && description.length > descriptionLimit
  const serialInvalid = serial.length > 100 || /[\u0000-\u001f\u007f]/.test(serial)
  useEffect(() => { if (issueOpen) stepHeading.current?.focus() }, [step, issueOpen])
  function next(event: FormEvent) {
    event.preventDefault()
    if (step < 2) setStep(step + 1)
  }
  async function save() {
    if (savingRef.current) return
    savingRef.current = true
    setSaving(true); setError('')
    try {
      const id = await submitCase(description.trim(), impact, product || undefined, { caseType, productSerialNumber: serial.trim() || undefined })
      setIssueOpen(false); setDescription(''); setImpact(''); setProduct(''); setCaseType(undefined); setSerial(''); setProductDetailsOpen(false); setStep(0)
      navigate(`/cases/${id}`)
    } catch (error) { setError(errorMessage(error)) }
    finally { savingRef.current = false; setSaving(false) }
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
        <h3 ref={stepHeading} tabIndex={-1}>{['Tell us what happened', 'How are you affected?', 'Review your report'][step]}</h3>
      </div>
      {step === 0 && <>
        <Field id="issue-description" label="What do you need help with?" value={description} required multiline placeholder="Describe the product, task and what happened"
          maxLength={isDemo ? undefined : descriptionLimit}
          hint={isDemo ? undefined : `The case description and selected impact must fit within 1,898 characters.${descriptionTooLong ? ' Shorten the description before continuing.' : ''}`}
          onChange={setDescription} />
        {results.length > 0 && <section className="issue-guidance" aria-label="Possible matches">
          <h3>These might help</h3>
          <p>Check a related case or article, or continue with your report. Links open in a new tab.</p>
          {results.map(result => <Link className="text-link" to={result.path} target="_blank" rel="noopener noreferrer" key={`${result.kind}-${result.id}`}><span>{result.kind}: <bdi>{result.title}</bdi> (opens in a new tab)</span></Link>)}
        </section>}
      </>}
      {step === 1 && <div className="stack">
        <div className="field"><label htmlFor="issue-impact">How is this affecting you?</label><select id="issue-impact" required value={impact} onChange={event => setImpact(event.target.value)}>
        <option value="">Choose an impact</option><option>Work is blocked</option><option>Service is impaired</option><option>I have a question</option>
        </select></div>
        <div className="field"><label htmlFor="issue-case-type">Case type (optional)</label><select id="issue-case-type" value={caseType ?? ''} onChange={event => setCaseType(event.target.value === '1' ? 1 : event.target.value === '2' ? 2 : event.target.value === '3' ? 3 : undefined)}>
          <option value="">Not selected</option><option value="1">Question</option><option value="2">Problem</option><option value="3">Request</option>
        </select></div>
        <details className="issue-product-details" open={productDetailsOpen} onToggle={event => setProductDetailsOpen(event.currentTarget.open)}>
          <summary>Product or device details (optional)</summary>
          <div className="stack">
            {!isDemo && products.length > 0 && <div className="field"><label htmlFor="issue-product">Product (optional)</label><select id="issue-product" value={product} onChange={event => setProduct(event.target.value)}><option value="">No product selected</option>{products.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>}
            <Field id="issue-serial" label="Product serial number (optional)" value={serial} onChange={setSerial} maxLength={100} hint="Up to 100 characters. Only include a serial number if it is relevant." />
            {serialInvalid && <p className="error" role="alert">Enter a serial number without control characters, up to 100 characters.</p>}
          </div>
        </details>
        {descriptionTooLong && <p className="error" role="alert">The description and selected impact exceed 1,898 characters. Go back and shorten the description.</p>}
      </div>}
      {step === 2 && <div className="stack">
        <div className="issue-review">
          <div><span>Details</span><p dir="auto">{description}</p><button className="text-link" type="button" disabled={saving} onClick={() => setStep(0)}>Change details</button></div>
          <div><span>Impact</span><strong>{impact}</strong><button className="text-link" type="button" disabled={saving} onClick={() => setStep(1)}>Change impact</button></div>
          {caseType !== undefined && <div><span>Case type</span><strong>{caseTypeLabels[caseType]}</strong><button className="text-link" type="button" disabled={saving} onClick={() => setStep(1)}>Change case type</button></div>}
          {serial.trim() && <div><span>Product serial number</span><strong><bdi>{serial.trim()}</bdi></strong><button className="text-link" type="button" disabled={saving} onClick={() => setStep(1)}>Change product details</button></div>}
          {!isDemo && products.length > 0 && <div><span>Product</span><strong><bdi>{productName || 'Not selected'}</bdi></strong><button className="text-link" type="button" disabled={saving} onClick={() => setStep(1)}>Change product</button></div>}
        </div>
        <p className="muted">{isDemo ? 'Saving creates a local draft only. Nothing is sent to support.' : 'Submitting sends this report to support as a new case.'}</p>
        <p className="error" role="alert">{error}</p>
      </div>}
      <div className="actions">
        {step > 0 && <button className="button secondary" type="button" disabled={saving} onClick={() => setStep(step - 1)}>Back</button>}
        {step < 2
          ? <button className="button" type="submit" disabled={step === 0 ? !description.trim() || descriptionTooLong : !impact || descriptionTooLong || serialInvalid}>Continue</button>
          : <button className="button" type="button" disabled={saving || phase !== 'ready'} onClick={() => void save()}>{saving ? 'Saving…' : isDemo ? 'Save local issue draft' : 'Submit case'}</button>}
        <button className="button secondary" type="button" disabled={saving} onClick={() => setIssueOpen(false)}>Cancel</button>
      </div>
    </form>
  </Dialog>
}
