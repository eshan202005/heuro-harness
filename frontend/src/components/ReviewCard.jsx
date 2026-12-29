import { Check, X } from 'lucide-react';

export default function ReviewCard({ review, onDecision, disabled = false }) {
  const { proposal, approved } = review;
  const publishing = proposal.action === 'publish_linkedin_post';
  const fields = [['next_action', 'Next action'], ['stage', 'Stage']].filter(([field]) =>
    proposal.before?.[field] !== proposal.after?.[field]);
  const resolved = typeof approved === 'boolean';

  return <section className="review-block" aria-label={publishing ? 'LinkedIn publication review' : `Sales review for ${proposal.lead_id}`}>
    <span className="message-label">{publishing ? 'LINKEDIN POST · REVIEW BEFORE PUBLISHING' : `SALES RECORD CHANGE · ${proposal.lead_id}`}</span>
    {proposal.reason && <p className="review-reason">{proposal.reason}</p>}
    {publishing ? <>
      <p className="review-reason">Destination: <strong>{proposal.destination?.name}</strong> · LinkedIn</p>
      {proposal.destination?.profile_url && <p className="review-note">{proposal.destination.profile_url}</p>}
      <p className="review-note">Channel ID: {proposal.destination?.channel_id}</p>
      <div className="linkedin-post-preview" aria-label="Exact post text">{proposal.text}</div>
      <p className="review-reason">Approving requests immediate public publication of this exact text through Buffer. Reject to keep it unpublished; you can then ask for edits.</p>
    </> : fields.map(([field, label]) => <div className="change-comparison" key={field}>
      <div><span>Before · {label}</span><p>{proposal.before?.[field] || '—'}</p></div>
      <div><span>After · {label}</span><p>{proposal.after?.[field] || '—'}</p></div>
    </div>)}
    {resolved
      ? <div className={`review-result ${approved ? '' : 'rejected'}`} role="status">
          {approved ? <Check size={14}/> : <X size={14}/>}
          {approved ? 'Approval submitted' : publishing ? 'Rejected · Post not submitted' : 'Rejected · Change skipped'}
        </div>
      : <div className="flex flex-wrap items-center gap-3">
          <button className="review-approve" disabled={disabled} onClick={() => onDecision(true)}>
            <Check size={14}/>{publishing ? 'Approve & publish' : 'Approve change'}
          </button>
          <button className="review-reject" disabled={disabled} onClick={() => onDecision(false)}>Reject</button>
          <span className="review-note">{proposal.required_approval}</span>
        </div>}
  </section>;
}
