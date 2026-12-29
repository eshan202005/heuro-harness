// Use the Vite proxy locally and the Render API for hosted builds.
const apiBase = (import.meta.env.VITE_HEURO_API_URL || '/api').replace(/\/$/, '');
const demoKeyName = 'heuro.demo-key';
let demoKey = '';
try { demoKey = sessionStorage.getItem(demoKeyName) || ''; } catch { /* Optional storage. */ }

export function setDemoKey(key) {
  demoKey = key.trim();
  try { sessionStorage.setItem(demoKeyName, demoKey); } catch { /* Keep it in memory. */ }
}
async function requestThread(threadId, route = '', body, signal) {
  let response;
  try {
    response = await fetch(`${apiBase}/threads/${encodeURIComponent(threadId)}${route}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(demoKey && { 'X-Heuro-Demo-Key': demoKey }),
      },
      ...(body && { body: JSON.stringify(body) }),
      signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Could not reach the Heuro backend. Check that it is running, then reload the conversation.');
  }

  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const error = new Error(typeof data?.detail === 'string'
      ? data.detail
      : 'Heuro could not finish the request. Reload the conversation to check its saved state.');
    error.status = response.status;
    throw error;
  }
  return data;
}

export const loadThread = (threadId, signal) => requestThread(threadId, '', undefined, signal);
export const sendMessage = (threadId, message) => requestThread(threadId, '/messages', { message });
export const submitReview = (threadId, interruptId, approved) =>
  requestThread(threadId, '/reviews', { interrupt_id: interruptId, approved });
