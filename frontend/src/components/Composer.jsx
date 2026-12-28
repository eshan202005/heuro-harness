import { useLayoutEffect, useRef } from 'react';
import { ArrowUp, Check, CornerDownLeft, Database, LoaderCircle, Wind } from 'lucide-react';
import SnowPile from './SnowPile';

export default function Composer({ value, onChange, onSubmit, running, disabled, snow, compact = false, showStarted = false }) {
  const textarea = useRef(null);
  const clearSnow = useRef(null);

  useLayoutEffect(() => {
    const field = textarea.current;
    field.style.height = 'auto';
    field.style.height = field.scrollHeight + 'px';
  }, [value]);

  function handleKey(event) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (!disabled) onSubmit();
    }
  }

  return <form className={`composer ${compact ? 'composer-compact' : ''}`} data-snow-surface
    onSubmit={event => { event.preventDefault(); onSubmit(); }}>
    {snow && <SnowPile clearRef={clearSnow}/>}
    <label className="sr-only" htmlFor="task-input">Your message to Heuro</label>
    <textarea ref={textarea} id="task-input" value={value} onChange={event => onChange(event.target.value)}
      placeholder={compact ? 'Ask a follow-up…' : 'Ask about feedback, sales, or marketing…'}
      rows={compact ? 1 : 2} maxLength={6000} onKeyDown={handleKey}/>
    <div className="composer-toolbar flex items-center justify-between">
      <div className="toolbar-tools flex items-center">
        <span className="context-label" role="status">
          {showStarted ? <><Check size={15}/>New session started</> : <><Database size={15}/>Heuro sample records</>}
        </span>
        {snow && <button className="snow-brush-control" type="button" onClick={() => clearSnow.current?.()}
          aria-label="Clear snow from input" title="Brush away all snow, or drag across the pile">
          <Wind size={16}/><span>Brush snow</span>
        </button>}
      </div>
      <div className="send-controls flex items-center">
        <span className="enter-hint">Enter to send <CornerDownLeft size={13}/></span>
        <button className="send-button" type="submit" disabled={disabled || !value.trim()} aria-label="Send message">
          {running ? <LoaderCircle size={17} className="animate-spin"/> : <ArrowUp size={21} strokeWidth={2.3}/>}
        </button>
      </div>
    </div>
  </form>;
}
