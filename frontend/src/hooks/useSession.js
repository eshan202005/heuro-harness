import { useEffect, useState } from 'react';

const KEY = 'heuro.frontend.session.v1';
export const freshSession = () => ({ id: crypto.randomUUID(), messages: [] });

// Browser-only persistence for the UI preview. Real graph checkpoints will live
// in the Python service later. Reload keeps this chat; New session starts fresh.
export function useSession() {
  const [storageError, setStorageError] = useState(false);
  const [session, setSession] = useState(() => {
    try { const stored = JSON.parse(localStorage.getItem(KEY)); if (stored?.id && Array.isArray(stored.messages)) return stored; } catch { /* A corrupt/old browser cache must not prevent startup. */ }
    return freshSession();
  });
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(session)); setStorageError(false); } catch { setStorageError(true); } }, [session]);
  return [session, setSession, storageError];
}
