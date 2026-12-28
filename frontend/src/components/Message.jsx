import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy } from 'lucide-react';
import Brand from './Brand';

export default function Message({ message }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  if (message.role === 'user') {
    return <div className="user-message"><span className="message-label">YOU</span><p>{message.content}</p></div>;
  }

  return <article className="assistant-message">
    <div className="assistant-heading flex items-center justify-between">
      <div className="flex items-center gap-2"><Brand compact/><span className="message-label">HEURO</span></div>
      <button className="icon-button" onClick={copy} aria-label="Copy response">
        {copied ? <Check size={15}/> : <Copy size={15}/>}
      </button>
    </div>
    <div className="prose-output"><ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown></div>
  </article>;
}
