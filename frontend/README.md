# Heuro frontend

React, Tailwind CSS, and Vite display the Heuro chat and interactive winter scene. The chat uses the live FastAPI backend with the supplied sample dataset.

## Run locally

Start the API on port 8000 using the [backend setup guide](../backend/README.md). From this folder, run:

```powershell
npm install
npm run dev
```

Open the URL that Vite prints. Vite forwards `/api` to the local API. No model key is needed in the frontend. Keep credentials in the project root `.env`.

## How a chat works

- `src/App.jsx` handles loading, sending, reviewing, and starting a new session.
- `src/services/api.js` calls the three FastAPI endpoints using the same thread ID.
- `src/hooks/useSession.js` keeps the thread ID in React memory while the page is open. Opening or refreshing the app starts a fresh chat on the welcome screen. Follow-ups and reviews on the active page use the same thread ID; PostgreSQL still saves their checkpoints.
- `src/components/Message.jsx` displays user messages and assistant Markdown, including tables.
- `src/components/ReviewCard.jsx` displays the proposed change and sends an approval or rejection through the API. A resolved card stays visible in the current page session. A successful update adds a Download updated sales pipeline button under the finished answer.
- `src/components/Composer.jsx` handles the input. Enter sends and Shift+Enter adds a line break.
- The snow switch remembers your preference. You can brush snow with the pointer or clear the pile using the Brush snow button.

The API returns the reply after the graph finishes or pauses for a review. The chat shows a loading state while it waits. To try review without changing a record, ask for an update to L-02 and choose Reject.
