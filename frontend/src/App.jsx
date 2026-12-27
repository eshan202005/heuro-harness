import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, LoaderCircle, Plus, Snowflake } from 'lucide-react';
import Brand from './components/Brand';
import Composer from './components/Composer';
import Message from './components/Message';
import Snowfall from './components/Snowfall';
import { freshSession, useSession } from './hooks/useSession';
import { createDemoResponse, planDemo, suggestions, waitForDemo } from './services/demo';

export default function App() {
  const [session, setSession, storageError] = useSession();
  const [input, setInput] = useState('');
  const [snow, setSnow] = useState(() => { try { return localStorage.getItem('heuro.snow') !== 'off'; } catch { return true; } });
  const [activity, setActivity] = useState(null);
  const [notice, setNotice] = useState('');
  const controller = useRef(null);
  const bottom = useRef(null);
  const hasMessages = session.messages.length > 0;
  const running = !!activity;
  useEffect(() => { if (!hasMessages) window.scrollTo({ top: 0, behavior: 'instant' }); }, [hasMessages]);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'end' }); }, [session.messages.length, activity?.phase]);
  useEffect(() => () => controller.current?.abort(), []);
  function toggleSnow() { setSnow(previous => { try { localStorage.setItem('heuro.snow', previous ? 'off' : 'on'); } catch { /* Decoration preference is optional. */ } return !previous; }); }
  function newSession() { controller.current?.abort(); controller.current = null; setActivity(null); setSession(freshSession()); setInput(''); setNotice('Fresh session started. The Heuro sample data is still available.'); }
  async function submit(text = input) {
    const query = text.trim(); if (!query || controller.current) return;
    const request = new AbortController(); controller.current = request;
    setNotice(''); setInput('');
    setSession(previous => ({ ...previous, messages: [...previous.messages, { id: crypto.randomUUID(), role: 'user', content: query }] }));
    const plan = planDemo(query);
    setActivity({ phase: 'Planning sample workflow', agents: plan.agents, done: false });
    try {
      await waitForDemo(650, request.signal);
      setActivity({ phase: plan.agents.length ? 'Preparing sample results' : 'Preparing response', agents: plan.agents, done: false });
      await waitForDemo(1050, request.signal);
      if (controller.current !== request) return;
      const response = createDemoResponse(query, plan);
      setSession(previous => ({ ...previous, messages: [...previous.messages, { id: crypto.randomUUID(), role: 'assistant', ...response }] }));
    } catch (error) {
      if (controller.current !== request) return;
      setSession(previous => ({ ...previous, messages: [...previous.messages, { id: crypto.randomUUID(), role: 'assistant', content: error.name === 'AbortError' ? 'Response stopped. No changes were applied. You can send another request.' : 'The preview could not prepare a response. Please try again.', stopped: error.name === 'AbortError', error: error.name !== 'AbortError' }] }));
    } finally { if (controller.current === request) { controller.current = null; setActivity(null); } }
  }
  function updateMessage(id, changes) { setSession(previous => ({ ...previous, messages: previous.messages.map(message => message.id === id ? { ...message, ...changes } : message) })); }

  return <div className={`app ${hasMessages ? 'app-chat' : 'app-welcome'} ${snow ? 'snow-on' : ''}`}>
    <Snowfall enabled={snow}/>
    <header className="app-header flex items-center justify-between gap-4"><Brand/><div className="header-actions flex items-center gap-5"><span className="workspace-badge"><i/>DEMO WORKSPACE</span><button className="new-session flex items-center gap-2" onClick={newSession}><Plus size={14}/><span>New session</span></button><button className="snow-toggle flex items-center gap-2" role="switch" aria-checked={snow} aria-label="Snowfall animation" onClick={toggleSnow}><Snowflake size={17}/><span className="switch-track"><span/></span></button></div></header>
    <main className="main-workspace">
      {!hasMessages ? <section className="welcome-content">
        <div className="eyebrow flex items-center gap-3"><span/>OPERATIONS / WORKSPACE 01</div>
        <h1>Clear context.<br/><span>Confident next steps.</span></h1>
        <p className="welcome-description">Ask about feedback, prospects, or your next campaign.</p>
        <div className="suggestions flex" aria-label="Example tasks">{suggestions.map((suggestion, index) => <button key={suggestion.label} onClick={() => submit(suggestion.prompt)}><span className="suggestion-number">0{index + 1}</span><span>{suggestion.label}</span><ArrowUpRight size={14}/></button>)}</div>
        <Composer value={input} onChange={setInput} onSubmit={() => submit()} running={running} onStop={() => controller.current?.abort()} snow={snow}/>
        <div className="composer-caption flex flex-wrap items-center justify-between gap-2"><span>Sources attached to answers <b>·</b> Changes require review</span><span className="preview-label">FRONTEND PREVIEW</span></div>
        {notice && <p className="notice" role="status">{notice}</p>}
      </section> : <>
        <div className="chat-intro flex flex-wrap items-center justify-between gap-2"><span className="eyebrow"><span/>YOUR WORKSPACE</span><span>Fictional records · Sample responses · Browser-saved chat</span></div>
        <section className="conversation" aria-label="Conversation" aria-busy={running}>
          {session.messages.map(message => <Message key={message.id} message={message} onDraftChange={(id, draft) => updateMessage(id, { draft })} onReview={(id, review) => updateMessage(id, { review })}/>)}
          {activity && <div className="activity-block" role="status"><div className="flex items-center gap-2"><LoaderCircle size={15} className="animate-spin"/><span>{activity.phase}</span><span className="response-tag">SIMULATION</span></div><div className="activity-agents flex flex-wrap gap-2">{activity.agents.map(agent => <span key={agent}>{agent}</span>)}</div></div>}
          <div ref={bottom}/>
        </section>
        <div className="chat-composer-wrap"><Composer compact value={input} onChange={setInput} onSubmit={() => submit()} running={running} onStop={() => controller.current?.abort()} snow={snow}/><div className="composer-caption"><span>Frontend preview · Sample responses, not live agents</span><span className="saved-indicator">{storageError ? 'Not saved — storage unavailable' : <><Check size={11}/>Saved in this browser</>}</span></div></div>
      </>}
      {storageError && <p role="alert" className="storage-warning">Browser storage is unavailable. This session may not survive a refresh.</p>}
    </main>
    {!hasMessages && <footer className="welcome-footer flex justify-between"><span>BUILT FOR CLARITY. GROUNDED IN EVIDENCE.</span><span>HEURO / 01</span></footer>}
  </div>;
}
