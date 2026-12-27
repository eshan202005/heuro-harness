export default function Brand({ compact = false }) {
  return <div className={`brand flex items-center ${compact ? 'brand-compact' : ''}`}>
    <svg viewBox="0 0 72 44" fill="none" aria-hidden="true"><path d="M3 36 21 14l11 13L44 4l24 32M15 36 34 7l14 19 9-11" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="miter" /></svg>
    {!compact && <><span className="brand-name">HEURO</span><span className="brand-divider" /><span className="brand-description">Operations assistant</span></>}
  </div>;
}
