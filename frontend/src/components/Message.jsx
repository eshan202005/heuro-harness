import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, ChevronDown, Copy, FileText, Pencil, X } from 'lucide-react';
import Brand from './Brand';

// THIS COMPONENT DISPLAYS ASSISTANT OUTPUT: text, Markdown tables, charts,
// editable drafts, source excerpts, and review buttons. It doesn't call an LLM.
export default function Message({ message, onDraftChange, onReview }) {
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  async function copy() { try { await navigator.clipboard.writeText([message.content, message.draft].filter(Boolean).join('\n\n')); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { setCopied(false); } }
  if (message.role === 'user') return <div className="user-message"><span className="message-label">YOU</span><p>{message.content}</p></div>;
  return <article className={`assistant-message ${message.error ? 'message-error' : ''}`}>
    <div className="assistant-heading flex items-center justify-between"><div className="flex items-center gap-2"><Brand compact/><span className="message-label">HEURO</span><span className="response-tag">{message.stopped ? 'STOPPED' : 'UI DEMO'}</span></div>{!message.stopped && <button className="icon-button" onClick={copy} aria-label="Copy response">{copied ? <Check size={15}/> : <Copy size={15}/>}</button>}</div>
    <div className="prose-output"><ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown></div>
    {message.chart && <UsageChart values={message.chart}/>}
    {message.draft && <section className="draft-block"><div className="draft-heading flex items-center justify-between"><span className="message-label">FOLLOW-UP DRAFT · L-02</span><button className="text-button flex items-center gap-1.5" onClick={() => setEditing(!editing)}><Pencil size={12}/>{editing ? 'Done editing' : 'Edit draft'}</button></div>{editing ? <textarea className="draft-editor" aria-label="Edit follow-up draft" value={message.draft} onChange={event => onDraftChange(message.id, event.target.value)}/> : <p className="draft-text">{message.draft}</p>}<span className="draft-status">Internal draft · not sent</span></section>}
    {message.change && <section className="review-block"><span className="message-label">PROPOSED LOCAL CHANGE</span><div className="change-comparison"><div><span>Before</span><p>{message.change.before}</p></div><div><span>After</span><p>{message.change.after}</p></div></div>{message.review ? <div className={`review-result ${message.review === 'rejected' ? 'rejected' : ''}`}>{message.review === 'approved' ? <Check size={14}/> : <X size={14}/>} {message.review === 'approved' ? 'Approved in browser demo — no backend record changed' : 'Rejected — no change applied'}</div> : <div className="flex flex-wrap items-center gap-3"><button className="review-approve" onClick={() => onReview(message.id, 'approved')}><Check size={14}/>Approve demo change</button><button className="review-reject" onClick={() => onReview(message.id, 'rejected')}>Reject</button><span className="review-note">Simulated review</span></div>}</section>}
    {!!message.sources?.length && <details className="evidence"><summary><span className="flex items-center gap-2"><FileText size={14}/>Evidence · {message.sources.length} records</span><ChevronDown size={14}/></summary><div className="source-list">{message.sources.map(source => <div className="source-record" key={source.id}><div className="flex flex-wrap items-center gap-2"><span className="source-id">{source.id}</span><span className="source-file">{source.file}</span></div><p>{source.text}</p></div>)}</div></details>}
    {message.agents && <details className="run-details"><summary>View demo activity <ChevronDown size={12}/></summary><ul><li>Supervisor selected: {message.agents.join(', ')}.</li><li>Sample response loaded from local demo data.</li><li>No model calls, messages sent, or publication performed.</li></ul></details>}
  </article>;
}

function UsageChart({ values }) {
  const points = values.map((value, index) => `${38 + index * 98},${133 - value * 24}`).join(' ');
  return <figure className="usage-chart"><figcaption>Weekly report exports <span>usage.csv · counts, not unique users</span></figcaption><svg viewBox="0 0 380 170" role="img" aria-label="Report exports: week 1, 3; week 2, 4; week 3, 2; week 4, 1"><defs><linearGradient id="chart-fill" x2="0" y2="1"><stop stopColor="#7cd9ed" stopOpacity=".16"/><stop offset="1" stopColor="#7cd9ed" stopOpacity="0"/></linearGradient></defs>{[0,1,2,3,4].map(n => <g key={n}><line x1="38" y1={133-n*24} x2="332" y2={133-n*24} stroke="#ffffff0d"/><text x="15" y={137-n*24} fill="#8497a9" fontSize="10">{n}</text></g>)}<polygon points={`38,133 ${points} 332,133`} fill="url(#chart-fill)"/><polyline points={points} stroke="#82d8ec" strokeWidth="2" fill="none"/>{values.map((value,index) => <g key={index}><circle cx={38+index*98} cy={133-value*24} r="3.5" fill="#82d8ec"/><text x={38+index*98} y="157" fill="#8497a9" fontSize="10" textAnchor="middle">W{index+1}</text></g>)}</svg></figure>;
}
