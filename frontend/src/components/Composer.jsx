import { useEffect, useRef } from 'react';
import { ArrowUpRight, CornerDownLeft, Database, Square } from 'lucide-react';
import SnowPile from './SnowPile';

export default function Composer({ value, onChange, onSubmit, running, onStop, snow, compact = false }) {
  const textarea = useRef(null);
  useEffect(() => { if (textarea.current) { textarea.current.style.height = 'auto'; textarea.current.style.height = Math.min(textarea.current.scrollHeight, 180) + 'px'; } }, [value]);
  return <form className={`composer ${compact ? 'composer-compact' : ''}`} data-snow-surface onSubmit={event => { event.preventDefault(); onSubmit(); }}>
    {snow && <SnowPile/>}
    <label className="sr-only" htmlFor="task-input">Your message to Heuro</label>
    <textarea ref={textarea} id="task-input" value={value} onChange={event => onChange(event.target.value)} placeholder="Describe the task you want to move forward…" rows={compact ? 1 : 2} maxLength={6000} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (!running) onSubmit(); } }} />
    <div className="composer-toolbar flex items-center justify-between gap-3">
      <div className="context-label flex items-center gap-2"><Database size={13}/><span>Heuro sample records</span><span className="context-dot" /></div>
      <div className="flex items-center gap-4"><span className="enter-hint">Enter to send <CornerDownLeft size={12}/></span>{running ? <button className="send-button stop-button" type="button" onClick={onStop} aria-label="Stop response"><Square size={16} fill="currentColor"/></button> : <button className="send-button" type="submit" disabled={!value.trim()} aria-label="Send message"><ArrowUpRight size={23}/></button>}</div>
    </div>
  </form>;
}
