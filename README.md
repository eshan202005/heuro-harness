# Heuro Operations Harness

A work-in-progress business-operations assistant for the **Heuro Track 2 candidate challenge**, with **Marketing** as the selected specialty.

The goal is to help a reviewer analyze feedback and usage, prepare sales follow-ups and reviewed pipeline changes, and draft marketing claims with supporting evidence. The exercise uses fictional records. External sending, publication, filing, and financial commitments are outside scope.

> **Current milestone:** a working React frontend preview, a simple LangGraph scaffold, and a GPT-6 Luna routing supervisor. The frontend uses labeled sample responses. The Feedback graph and its local data tools are implemented. Sales/Marketing, FastAPI endpoints, and persistent graph checkpoints are not connected yet.

## Implemented so far

### Frontend

- React, Tailwind CSS, and Vite.
- Single-chat interface with no sidebar.
- Original midnight-navy and ice-blue design, bundled fonts, animated snowfall, and decorative snow accumulation on the composer and bottom edge.
- Snow toggle, reduced-motion support, and responsive layouts.
- Message input, example requests, cancellation, and New session.
- Sample Markdown responses and tables, a usage chart, editable follow-up drafts, source excerpts, and simulated review controls.
- Browser-local persistence of the current preview chat, draft edits, and review state.
- Clear distinction between UI demonstration and actual agent execution. Demo approval does not update a backend record.

### Graph scaffold

- Direct `StateGraph` construction, following a simple supervisor-to-specialists pattern.
- `messages` as the conversation input, with `add_messages`.
- Separate dictionary fields for `feedback_answer`, `sales_answer`, and `marketing_answer`.
- Conditional routing to one or more specialist nodes. Independent selected nodes run in parallel.
- A result collector that exposes only the currently selected agents' outputs; older answers can remain in checkpointed state without being returned as fresh results.
- Project-root `.env` loading using `python-dotenv`.
- A separate GPT-6 Luna supervisor using structured output to choose valid specialist names from conversation history.
- Mocked supervisor checks for conversation forwarding, empty selections, and rejecting unknown agents.
- Three wiring tests using fake workers: single-agent routing, actual parallel fan-out/join, and excluding old outputs from a later turn.

The Feedback graph uses a Luna planner and tool-bound worker, four local data tools, and a Python finalizer. `feedback_plan` and `feedback_history` preserve its plan and tool exchanges in state. Sales and Marketing still raise `NotImplementedError`. The result collector is ordinary Python; a finalizer LLM is planned.

## Repository layout

```text
heuro_harness/
├── frontend/                  # Working React UI preview
│   └── src/
│       ├── App.jsx            # Main screen and chat interactions
│       ├── components/
│       │   ├── Message.jsx    # Rendering of results, tables, evidence, drafts
│       │   ├── Composer.jsx   # Message input and send/stop buttons
│       │   └── Snowfall.jsx   # Winter effects
│       ├── services/demo.js   # Sample response content, not a real backend
│       └── styles.css         # Theme and responsive styling
├── backend/                   # Reserved for FastAPI; not implemented
├── langgraph/
│   ├── heuro_graph/
│   │   ├── main_graph.py      # Nodes, routing, and edges
│   │   ├── state.py           # Shared conversation and agent-answer fields
│   │   ├── supervisor.py      # GPT-6 Luna routing node and model configuration
│   │   ├── feedback_graph.py  # Planner -> worker <-> tools -> finalizer
│   │   ├── tools/feedback_tools.py # Read feedback, usage, facts; calculate changes
│   │   ├── sales_graph.py     # Sales subgraph placeholder
│   │   └── marketing_graph.py # Marketing subgraph placeholder
│   ├── tests/test_main_graph.py
│   └── pyproject.toml
├── .env.example               # Public template, no keys
└── .gitignore
```

The outer `langgraph/` directory contains the project's `heuro_graph` package. Do not add an `__init__.py` to the outer directory, which would shadow the installed LangGraph library.

## Run the frontend

Use Node.js 22.12 or later.

```bash
cd frontend
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`. No API keys or backend are needed for this preview.

```bash
npm run build
npm run preview
```

See [frontend/README.md](frontend/README.md) for the beginner-oriented source-code guide. To change **how output looks**, start with `Message.jsx`; to change **sample output content**, start with `services/demo.js`.

## Python configuration and wiring checks

Use Python 3.11 or later. A virtual environment is recommended.

Copy `.env.example` to `.env` in the project root and fill keys locally when needed. Do not commit `.env`. Model names will be defined in the relevant graph/agent files.

```bash
cd langgraph
python -m pip install -e .
python -B -m unittest discover -s tests -v
```

The tests use fake workers and an in-memory checkpointer; they do not call an LLM. Disable tracing when running these local wiring checks if you do not want test runs recorded. The real supervisor reads `OPENAI_API_KEY` and calls `gpt-6-luna` through the Responses API. The model name is defined directly in `supervisor.py`. Feedback-only requests can execute through the graph; requests selecting Sales or Marketing still stop at their unimplemented nodes. Live model quality has not yet been evaluated. An empty agent selection currently produces an empty response until the finalizer is added. Tests verify wiring and the mocked supervisor contract, not live model accuracy.

The graph was tested with LangGraph 1.2.11, Pydantic 2.13.5, and python-dotenv 1.2.3. The supplied environment template describes current LangSmith agent/environment addressing, which requires LangSmith 0.14.9 or later. The earlier local SDK was 0.11.2; a dependency requirement is declared rather than silently upgrading global packages. Register the external agent in the appropriate LangSmith workspace before enabling tracing, and do not mix agent addressing with legacy project variables.

## Current flow

```text
messages → supervisor → selected specialists in parallel → result collector → END
```

This first graph does **not** implement dependency-aware scheduling. For example, marketing waiting for feedback is planned but not built yet.

Browser chat persistence is also **not** server persistence. A disk-backed checkpointer, storing actual user/assistant messages, resume handling, and FastAPI session/thread integration remain to be implemented.

## Next steps

1. Evaluate the Luna supervisor on representative requests once specialists are available.
2. Evaluate Feedback findings and citations against the original records in `files/`.
3. Implement Sales, then Marketing tools and subgraphs one at a time.
4. Add the finalizer LLM, evidence validation, and reviewed local updates.
5. Add dependency-aware task planning and persistent SQLite/Postgres checkpoints.
6. Connect FastAPI to the frontend and replace sample responses with real runs.
7. Add end-to-end task checks and the challenge's submission notes.

A vector database/RAG pipeline is not part of the current baseline: the fixture is small enough for direct record access. Semantic retrieval can be added later if it serves a demonstrated need.

## Data and credentials

- No `.env`, API keys, database files, generated builds, or installed dependencies belong in the repository.
- The original fictional fixture is extracted in `files/`; the challenge PDF and ZIP archive are not bundled.
- All current demonstration output is fictional and internally reviewed only; nothing is sent or published.
- AI assistance was used for frontend implementation, graph scaffolding, documentation, and wiring checks. The developer should inspect and understand the implementation before submission.
