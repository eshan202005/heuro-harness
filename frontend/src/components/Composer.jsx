import { useEffect, useRef } from 'react';
import { ArrowUpRight, CornerDownLeft, Database, Square } from 'lucide-react';

export default function Composer({ value, onChange, onSubmit, running, onStop, snow, compact = false }) {
  const textarea = useRef(null);
  useEffect(() => { if (textarea.current) { textarea.current.style.height = 'auto'; textarea.current.style.height = Math.min(textarea.current.scrollHeight, 180) + 'px'; } }, [value]);
  return <form className={`composer ${compact ? 'composer-compact' : ''}`} data-snow-surface onSubmit={event => { event.preventDefault(); onSubmit(); }}>
    {snow && <svg className="composer-snow" viewBox="0 0 1000 28" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="ridge" x2="0" y2="1"><stop stopColor="#fff"/><stop offset="1" stopColor="#c2d8e6"/></linearGradient></defs><path d="M0 24 Q0 9 10 12 Q16 1 28 8 Q39 3 50 11 Q65 8 79 17 Q91 19 110 20 Q160 19 205 22 Q250 21 290 23 L670 23 Q715 20 758 23 Q785 19 820 22 Q851 16 875 20 Q897 12 916 18 Q942 15 960 20 Q987 17 1000 24 L1000 28 L0 28Z" fill="url(#ridge)"/><path d="M5 19 Q1 29 5 35" stroke="#dbeaf4" strokeWidth="3" strokeLinecap="round"/></svg>}
    <label className="sr-only" htmlFor="task-input">Your message to Heuro</label>
    <textarea ref={textarea} id="task-input" value={value} onChange={event => onChange(event.target.value)} placeholder="Describe the task you want to move forward…" rows={compact ? 1 : 2} maxLength={6000} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (!running) onSubmit(); } }} />
    <div className="composer-toolbar flex items-center justify-between gap-3">
      <div className="context-label flex items-center gap-2"><Database size={13}/><span>Heuro sample records</span><span className="context-dot" /></div>
      <div className="flex items-center gap-4"><span className="enter-hint">Enter to send <CornerDownLeft size={12}/></span>{running ? <button className="send-button stop-button" type="button" onClick={onStop} aria-label="Stop response"><Square size={16} fill="currentColor"/></button> : <button className="send-button" type="submit" disabled={!value.trim()} aria-label="Send message"><ArrowUpRight size={23}/></button>}</div>
    </div>
  </form>;
}
