// FRONTEND DEMO ONLY. Replace the request implementation with FastAPI later.
// This module is where sample answer CONTENT lives; Message.jsx renders it.
// No claims of live LLM reasoning, genuine parallel agents, or backend persistence.
export const suggestions = [
  { label: 'Find a feedback signal', prompt: 'Analyze the feedback and usage. Suggest a priority and a measurable experiment.' },
  { label: 'Prepare a follow-up', prompt: 'Prepare a synthetic-data demo follow-up for L-02 and propose the next action.' },
  { label: 'Draft marketing copy', prompt: 'Draft a landing-page headline and three claims supported by our current company facts.' },
];

const sources = {
  feedback: [
    { id: 'FB-001', file: 'feedback.csv', text: 'The ownership record needs a source date before I can rely on it.' },
    { id: 'FB-006', file: 'feedback.csv', text: 'Can I tell which source supports each ownership fact?' },
    { id: 'FB-005', file: 'feedback.csv', text: 'Unknown data should not look like a clean pass.' },
    { id: 'W1–W4', file: 'usage.csv', text: 'Report exports: 3, 4, 2, 1. Invited sessions: 10, 12, 15, 15. Weekly counts do not explain why activity changed.' },
  ],
  sales: [
    { id: 'L-02', file: 'sales_pipeline.csv', text: 'Acquisition Group Maple. Stage: demo requested. Asked to see missing-evidence handling. Next action: prepare synthetic demo only. Founder approval required.' },
    { id: 'FB-002', file: 'feedback.csv', text: 'I need to understand why a parcel is excluded from the search results.' },
    { id: 'FB-005', file: 'feedback.csv', text: 'Unknown data should not look like a clean pass.' },
  ],
  company: { id: 'Company facts', file: 'company_facts.md', text: 'Shortlist upload demonstrated Nov 20; parcel map demonstrated on synthetic data Dec 04; report export layout changed Dec 11. Evidence-source view was not delivered. No paying customers, signed pilots, or revenue. All records are fictional.' },
};

export function planDemo(query) {
  const text = query.toLowerCase();
  const feedback = /feedback|insight|usage|signal|experiment|exports|improv|analy/.test(text);
  const sales = /sales|follow.?up|prospect|l-0|pilot|buyer/.test(text);
  const marketing = /market|landing|headline|campaign|claim/.test(text);
  const unsupported = /grant|investor|g-01|g-02|i-01/.test(text);
  return { feedback, sales, marketing, unsupported, agents: [feedback && 'Feedback', sales && 'Sales', marketing && 'Marketing'].filter(Boolean) };
}

export function createDemoResponse(query, plan) {
  const sections = [], references = [], result = {};
  if (plan.unsupported) sections.push('This frontend preview covers **feedback, sales, and marketing**. Grant and investor workflows are outside the selected specialty.');
  if (/send|publish|submit/.test(query.toLowerCase())) sections.push('**Action boundary:** this exercise supports internal drafts only. Sending, publishing, and external submission are unavailable.');
  if (plan.feedback) {
    sections.push(`### Feedback & insights\n\nTwo useful signals stand out in the supplied sample:\n\n1. **Ownership evidence needs to be inspectable.** FB-001 asks for source dates; FB-006 asks which source supports each fact.\n2. **Missing information must stay visible.** FB-005 says unknown data should not appear as a clean pass.\n\n**Usage pattern:** report exports fell from 4 in W2 to 1 in W4, while invited sessions rose from 12 to 15. These counts do not establish why exports fell or measure unique-user conversion.\n\n**Proposed priority:** prototype clearer evidence and missing-data presentation. This is a recommendation, not a delivered feature.\n\n**Experiment hypothesis:** in five supervised reviews, ask reviewers to identify unsupported facts. Record correct identifications and time taken with the current screen and the proposed prototype. Set the success threshold before testing.\n\n**Caveat:** FB-002 and imported FB-007 have identical wording; don't assume they are independent confirmations.`);
    references.push(...sources.feedback); result.chart = [3,4,2,1];
  }
  if (plan.sales) {
    sections.push(`### Sales preparation\n\n**L-02 · Acquisition Group Maple** requested a demo of missing-evidence handling. This is demo interest, not a pilot commitment.\n\n| Planning item | Hypothesis to validate |\n| --- | --- |\n| Target buyer | A land-acquisition lead at a solar development team |\n| Pilot offer | A scoped, supervised shortlist review; terms still to agree |\n| Acquisition route | Founder referrals followed by synthetic-data discovery demos |\n\nThe follow-up below stays an internal draft. Founder review is required. Only L-02 is supported by this sample response; the backend will later look up whichever prospect you select.`);
    result.draft = 'Hi, thanks for asking to see how missing evidence is handled. Would a synthetic-data demo focused on unknown ownership information and parcel exclusions be useful for your team? We can use it to understand your review process and discuss what you would need from a supervised pilot.';
    result.change = { before: 'Prepare synthetic demo only', after: 'Founder to review follow-up draft and synthetic demo agenda; no outreach sent.' };
    references.push(...sources.sales);
  }
  if (plan.marketing) {
    sections.push(`### Marketing draft\n\n**Headline**\nHelp shape a clearer land-review workflow.\n\n| Draft claim | Supporting evidence | Limitation |\n| --- | --- | --- |\n| Shortlist upload has been demonstrated. | Company facts · Nov 20 | Founder demonstration; not proof of customer adoption. |\n| A parcel map has been demonstrated with synthetic data. | Company facts · Dec 04 | Does not establish readiness for real land records. |\n| Report export is part of the invited-user workflow. | Company facts · Dec 11; usage.csv | Export activity does not prove usefulness or accuracy. |\n\nThe evidence-source view is recorded as **not delivered**. We cannot advertise it as available. This draft remains unpublished.`);
  }
  if (!plan.agents.length && !plan.unsupported) sections.push('You’re in the **frontend preview**. I can show sample feedback analysis, an L-02 follow-up, or evidence-backed marketing copy. Try one of the example tasks.\n\nFree-form reasoning and real agent execution will become available when we connect FastAPI and LangGraph.');
  if (plan.agents.length) references.push(sources.company);
  return { ...result, content: sections.join('\n\n---\n\n'), sources: [...new Map(references.map(source => [source.id, source])).values()], agents: plan.agents };
}

export function waitForDemo(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException('Stopped', 'AbortError'));
    const abort = () => { clearTimeout(timer); reject(new DOMException('Stopped', 'AbortError')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
    signal.addEventListener('abort', abort, { once: true });
  });
}
