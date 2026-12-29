import { useState } from 'react';

export const freshSession = () => ({ id: crypto.randomUUID() });

export function useSession() {
  // Opening or refreshing the app starts fresh. Keep this ID only while the page is open.
  const [session, setSession] = useState(freshSession);
  return [session, setSession];
}
