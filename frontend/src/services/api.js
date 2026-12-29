// Use the Vite proxy locally and the Render API for hosted builds.
const apiBase = (import.meta.env.VITE_HEURO_API_URL || '/api').replace(/\/$/, '');

async function requestThread(threadId, route = '', body, signal) {
  let response;
  try {
    response = await fetch(`${apiBase}/threads/${encodeURIComponent(threadId)}${route}`, {
      method: body ? 'POST' : 'GET',
      ...(body && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
      signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Could not reach the Heuro backend. Check that it is running, then reload the conversation.');
  }

  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(typeof data?.detail === 'string'
      ? data.detail
      : 'Heuro could not finish the request. Reload the conversation to check its saved state.');
  }
  return data;
}

export const loadThread = (threadId, signal) => requestThread(threadId, '', undefined, signal);
export const sendMessage = (threadId, message) => requestThread(threadId, '/messages', { message });
export const submitReview = (threadId, interruptId, approved) =>
  requestThread(threadId, '/reviews', { interrupt_id: interruptId, approved });
