import { useEffect, useState } from 'react';

// Keep the previous demo session under its original key.
const KEY = 'heuro.frontend.live-thread.v1';
export const freshSession = () => ({ id: crypto.randomUUID() });

export function useSession() {
  const [storageError, setStorageError] = useState(false);
  const [session, setSession] = useState(() => {
    try {
      const id = localStorage.getItem(KEY);
      if (id && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) return { id };
    } catch { /* The app can still start a fresh session. */ }
    return freshSession();
  });

  useEffect(() => {
    try {
      localStorage.setItem(KEY, session.id);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [session.id]);

  return [session, setSession, storageError];
}
