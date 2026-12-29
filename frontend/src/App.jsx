import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, LoaderCircle, Mail, Megaphone, MessageSquareText, Plus, Snowflake } from 'lucide-react';
import Brand from './components/Brand';
import Composer from './components/Composer';
import Message from './components/Message';
import ReviewCard from './components/ReviewCard';
import Snowbank from './components/Snowbank';
import Snowfall from './components/Snowfall';
import { freshSession, useSession } from './hooks/useSession';
import { loadThread, sendMessage, setDemoKey, submitReview } from './services/api';

const suggestions = [
  { label: 'Analyze feedback', prompt: 'Analyze the feedback and usage. Suggest a priority and a measurable experiment.' },
  { label: 'Draft a follow-up', prompt: 'Prepare a synthetic-data demo follow-up for L-02 and propose the next action.' },
  { label: 'Write marketing copy', prompt: 'Draft a landing-page headline and three claims supported by our current company facts.' },
];

const taskIcons = [MessageSquareText, Mail, Megaphone];
const today = new Date();
const newYear = today.getFullYear() + (today.getMonth() >= 10 ? 1 : 0);

export default function App() {
  const [session, setSession, storageError] = useSession();
  const [input, setInput] = useState('');
  const [snow, setSnow] = useState(() => { try { return localStorage.getItem('heuro.snow') !== 'off'; } catch { return true; } });
  const [thread, setThread] = useState({ messages: [], pending_reviews: [] });
  const [finishedReviews, setFinishedReviews] = useState([]);
  const [downloads, setDownloads] = useState({});
  const [activity, setActivity] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [error, setError] = useState('');
  const [needsAccess, setNeedsAccess] = useState(false);
  const [accessKey, setAccessKey] = useState('');
  const [showStarted, setShowStarted] = useState(false);
  const submitting = useRef(false);
  const bottom = useRef(null);

  const hasMessages = thread.messages.length > 0;
  const needsReview = thread.pending_reviews.length > 0;
  const busy = loading || !!activity;
  const canSend = !busy && !needsReview && !error;

  // The browser remembers the thread ID. The server restores its chat and approvals.
  useEffect(() => {
    const request = new AbortController();
    setLoading(true);
    setError('');
    loadThread(session.id, request.signal)
      .then(saved => {
        if (!request.signal.aborted) {
          setThread(saved);
          setNeedsAccess(false);
        }
      })
      .catch(error => {
        if (!request.signal.aborted) {
          setNeedsAccess(error.status === 401);
          setError(error.message);
        }
      })
      .finally(() => {
        if (!request.signal.aborted) setLoading(false);
      });
    return () => request.abort();
  }, [session.id, loadAttempt]);

  useEffect(() => {
    if (!hasMessages) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [hasMessages]);

  useEffect(() => {
    bottom.current?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      block: 'end',
    });
  }, [thread.messages.length, thread.pending_reviews.length, activity]);

  useEffect(() => {
    if (!showStarted) return;
    const timer = setTimeout(() => setShowStarted(false), 2500);
    return () => clearTimeout(timer);
  }, [showStarted, session.id]);

  function toggleSnow() {
    setSnow(previous => {
      try { localStorage.setItem('heuro.snow', previous ? 'off' : 'on'); } catch { /* Optional preference. */ }
      return !previous;
    });
  }

  function newSession() {
    if (busy || submitting.current) return;
    setLoading(true);
    setThread({ messages: [], pending_reviews: [] });
    setFinishedReviews([]);
    setDownloads({});
    setSession(freshSession());
    setInput('');
    setShowStarted(true);
  }

  async function submit(text = input) {
    const message = text.trim();
    if (!message || !canSend || submitting.current) return;

    submitting.current = true;
    setShowStarted(false);
    setInput('');
    setActivity('Working on your request…');
    // Show the user’s own message while waiting for the graph’s saved response.
    setThread({ ...thread, messages: [...thread.messages, { role: 'user', content: message }] });
    try {
      setThread(await sendMessage(session.id, message));
    } catch (error) {
      setThread(thread);
      setInput(current => current || message);
      setNeedsAccess(error.status === 401);
      setError(error.message);
    } finally {
      submitting.current = false;
      setActivity('');
    }
  }

  async function reviewChange(review, approved) {
    if (busy || error || submitting.current) return;

    submitting.current = true;
    setActivity('Finishing your request…');
    try {
      const updated = await submitReview(session.id, review.interrupt_id, approved);
      setThread(updated);
      if (updated.attachments?.length) {
        // Keep the CSV beside this reply while the current chat is open.
        setDownloads(previous => ({ ...previous, [updated.messages.length - 1]: updated.attachments }));
      }
      setFinishedReviews(previous => [
        ...previous,
        { ...review, approved, afterMessage: thread.messages.length - 1 },
      ]);
    } catch (error) {
      setNeedsAccess(error.status === 401);
      setError(error.message);
    } finally {
      submitting.current = false;
      setActivity('');
    }
  }

  return <div className={`app ${hasMessages ? 'app-chat' : 'app-welcome'} ${snow ? 'snow-on' : ''}`}>
    <Snowfall enabled={snow}/>
    {snow && !hasMessages && <div className="winter-moon" aria-hidden="true"><i/><i/><i/></div>}
    <header className="app-header flex items-center justify-between">
      <Brand/>
      <div className="header-actions flex items-center">
        <span className="workspace-badge"><i/>{import.meta.env.VITE_HEURO_API_URL ? 'Demo workspace' : 'Local workspace'}</span>
        <button className="new-session flex items-center" disabled={busy} onClick={newSession}>
          <Plus size={16}/><span>New session</span>
        </button>
        <button className="snow-toggle flex items-center" role="switch" aria-checked={snow}
          aria-label="Snowfall animation" title={snow ? 'Turn snow off' : 'Turn snow on'} onClick={toggleSnow}>
          <Snowflake size={18}/><span className="switch-track"><span/></span>
        </button>
      </div>
    </header>
    <main className="main-workspace">
      {error && <div className="storage-warning flex flex-wrap items-center gap-3" role="alert">
        <span>{error}</span>
        {needsAccess ? <form className="flex flex-wrap items-center gap-2" onSubmit={event => {
          event.preventDefault();
          if (!accessKey.trim()) return;
          setDemoKey(accessKey);
          setAccessKey('');
          setLoadAttempt(previous => previous + 1);
        }}>
          <input className="demo-key-input" type="password" autoComplete="off" aria-label="Demo access key"
            value={accessKey} onChange={event => setAccessKey(event.target.value)}/>
          <button className="review-approve" type="submit" disabled={busy || !accessKey.trim()}>Unlock</button>
        </form> : <button className="review-reject"
          onClick={() => setLoadAttempt(previous => previous + 1)}>Reload conversation</button>}
      </div>}
      {!hasMessages ? <section className="welcome-content">
        <div className="year-mark" aria-hidden="true">
          {String(newYear).slice(0, 2)}
          <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            {[0, 60, 120, 180, 240, 300].map(angle => (
              <path key={angle} transform={`rotate(${angle} 24 24)`} d="M24 24V2m-5 4 5 5 5-5M17 11l7 7 7-7M24 15l4.5 7"/>
            ))}
          </svg>
          {String(newYear).slice(2)}
        </div>
        <h1>New year. <span>Clearer possibilities.</span></h1>
        <p className="welcome-description">What would you like to work on today?</p>
        <Composer value={input} onChange={setInput} onSubmit={() => submit()} running={busy}
          disabled={!canSend} snow={snow} showStarted={showStarted}/>
        <div className="suggestions" role="group" aria-label="Example tasks">
          {suggestions.map((suggestion, index) => {
            const Icon = taskIcons[index];
            return <button key={suggestion.label} disabled={!canSend} onClick={() => submit(suggestion.prompt)}>
              <Icon size={16} aria-hidden="true"/><span>{suggestion.label}</span>
              <ArrowUpRight size={14} aria-hidden="true"/>
            </button>;
          })}
        </div>
      </section> : <>
        <div className="chat-intro flex flex-wrap items-center justify-between gap-2"><span className="eyebrow"><span/>YOUR WORKSPACE</span><span>Fictional records · Live agents</span></div>
        <section className="conversation" aria-label="Conversation" aria-busy={busy}>
          {thread.messages.map((message, index) => <div key={index}>
            <Message message={message} attachments={downloads[index]}/>
            {finishedReviews.filter(review => review.afterMessage === index).map(review =>
              <ReviewCard key={review.interrupt_id} review={review}/>)}
          </div>)}
          {thread.pending_reviews.map(review => <ReviewCard key={review.interrupt_id} review={review}
            disabled={busy || !!error} onDecision={approved => reviewChange(review, approved)}/>)}
          {activity && <div className="activity-block flex items-center gap-2" role="status">
            <LoaderCircle size={15} className="animate-spin"/>{activity}
          </div>}
          <div ref={bottom}/>
        </section>
        <div className="chat-composer-wrap">
          <Composer compact value={input} onChange={setInput} onSubmit={() => submit()}
            running={busy} disabled={!canSend} snow={snow}/>
          <div className="composer-caption">
            <span>{needsReview ? 'Review the proposed change to continue' : 'Heuro sample records'}</span>
            <span className="saved-indicator"><Check size={11}/>Conversation saved on the server</span>
          </div>
        </div>
      </>}
      {storageError && <p role="alert" className="storage-warning">Browser storage is unavailable. This session may not survive a refresh.</p>}
    </main>
    {snow && !hasMessages && <Snowbank/>}
  </div>;
}
