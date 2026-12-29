import { Check, X } from 'lucide-react';

export default function ReviewCard({ review, onDecision, disabled = false }) {
  const { proposal, approved } = review;
  const fields = [['next_action', 'Next action'], ['stage', 'Stage']].filter(([field]) =>
    proposal.before?.[field] !== proposal.after?.[field]);
  const resolved = typeof approved === 'boolean';

  return <section className="review-block" aria-label={`Sales review for ${proposal.lead_id}`}>
    <span className="message-label">SALES RECORD CHANGE · {proposal.lead_id}</span>
    {proposal.reason && <p className="review-reason">{proposal.reason}</p>}
    {fields.map(([field, label]) => <div className="change-comparison" key={field}>
      <div><span>Before · {label}</span><p>{proposal.before?.[field] || '—'}</p></div>
      <div><span>After · {label}</span><p>{proposal.after?.[field] || '—'}</p></div>
    </div>)}
    {resolved
      ? <div className={`review-result ${approved ? '' : 'rejected'}`} role="status">
          {approved ? <Check size={14}/> : <X size={14}/>}
          {approved ? 'Approval submitted' : 'Rejected · Change skipped'}
        </div>
      : <div className="flex flex-wrap items-center gap-3">
          <button className="review-approve" disabled={disabled} onClick={() => onDecision(true)}>
            <Check size={14}/>Approve change
          </button>
          <button className="review-reject" disabled={disabled} onClick={() => onDecision(false)}>Reject</button>
          <span className="review-note">{proposal.required_approval}</span>
        </div>}
  </section>;
}
