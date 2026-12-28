# Heuro frontend

React + Tailwind CSS + Vite. A single-chat operations workspace with a New Year midnight/champagne theme and interactive winter background. This is a **frontend preview**. Responses are clearly labeled local samples, not output from a model or a running LangGraph workflow.

## Run

Prerequisite: Node.js 22.12+ (22.23.5 was available during development).

```powershell
cd 'C:\old laptop data\projects\heuro_harness\frontend'
npm install
npm run dev
```

Open the local URL printed by Vite (normally http://127.0.0.1:5173).

```powershell
npm run build
npm run preview
```

## Where to find things (beginner guide)

| File | Purpose |
|---|---|
| `src/App.jsx` | Main screen, header, welcome screen, conversation, sending/stopping, New session |
| `src/components/Message.jsx` | **How assistant results appear:** text, Markdown tables, source excerpts, chart, editable draft, and review controls |
| `src/services/demo.js` | **The sample answer content.** Later replace the demo request logic with a FastAPI client; never treat these examples as live agent execution. |
| `src/components/Composer.jsx` | Message input, send/stop buttons, Enter/Shift+Enter behavior, interactive snow component |
| `src/components/Snowfall.jsx` | Wind-driven snowfall with six-point flakes, soft glows, and landing events |
| `src/components/SnowPile.jsx` | Snow accumulation on the input, pointer/touch brushing, scattered snow particles, and the keyboard-accessible clear button |
| `src/components/Snowbank.jsx` | Textured ground drifts, glowing-eyed snowman, snow-covered pines, cabin, and footprints |
| `src/components/snowTerrain.js` | Shared snow texture and ridge shading |
| `src/styles.css` | Theme, layout, responsive styles, New Year colors, typography, responsive styles, and snow controls |
| `src/hooks/useSession.js` | Saves the current preview chat in browser localStorage |
| `src/components/Brand.jsx` | Original mountain-line logo and wordmark |
| `src/main.jsx` | Starts React and loads local fonts/styles |

`.jsx` means JavaScript containing React UI markup. React turns the components into the page. Tailwind utility classes handle common layout; the custom CSS defines this design's visual identity and effects. Fonts are bundled locally, not loaded from a remote font service.

## Preview behaviors

- Click an example prompt to run a simulated response. The demo recognizes feedback, sales, and marketing keywords, including combined requests.
- Type a request and press Enter or Send. Shift+Enter adds a line break. Stop cancels a pending sample response.
- Responses can include Markdown tables, a usage chart, editable follow-up, evidence, and proposed change review.
- Review approval changes the browser demo's review state only. It does **not** mutate an actual sales record.
- Reload restores this browser's current chat, edits, and review state. New session starts a fresh local thread.
- The snow switch turns decoration on/off and remembers that choice. Reduced-motion preferences pause falling particles and decorative animations.
- Drag across the snow on the top edge of the input to brush away a trail. Pointer events support mouse dragging and touch swipes. The **Brush snow** button clears the whole input pile and is keyboard accessible.
- Cleared areas gradually accumulate snow again while motion is enabled. Falling flakes settle on the input; the pile has an uneven surface, cool shadows, and fine grain. Brushing scatters small snow particles.
- The snow canvas sits above the input, so it does not cover the textarea or send/stop controls. New Year copy and the year emblem use the current/upcoming year.
- No login, conversation sidebar, upload flow, external sending/publishing, API credentials, or backend dependency is required.
- localStorage is a temporary frontend convenience, **not LangGraph checkpoints**. Server persistence, graph execution, real streaming, exact data lookup, and real pipeline writes belong to the next backend stage.

## Future result contract

`Message.jsx` currently accepts a message object with optional `content` (Markdown), `sources`, `chart`, `draft`, `change`, `review`, and `agents`. A future FastAPI service can provide these fields or we can adapt the renderer to the final API schema. Generated text is rendered without enabling raw HTML. Backend permissions must independently validate any later action.

The interface is informed by the fictional Heuro fixture. Fixed example numbers and claims are illustrative; they do not turn a free-form query into a real data analysis. A future backend must retrieve and evaluate the actual requested records.

The New Year update passed a production build and Chrome checks for desktop/narrow-screen layouts, mouse brushing, the clear button, snow toggling, typing/sending, and starting a fresh session. Touch input is implemented with pointer events; physical mobile-device testing remains separate.
