import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy, Download } from 'lucide-react';
import Brand from './Brand';

function downloadCsv(attachment) {
  const file = new Blob([attachment.content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = attachment.filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Message({ message, attachments = [] }) {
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
    {attachments.map(attachment => <button key={attachment.filename}
      type="button" className="review-approve mt-3" onClick={() => downloadCsv(attachment)}>
      <Download size={14}/>Download updated sales pipeline (CSV)
    </button>)}
  </article>;
}
