# Heuro Operations Harness

A business-operations assistant prototype for the **Heuro Track 2 candidate challenge**, with **Marketing** as the selected specialty. It uses the supplied fictional dataset to analyze feedback and usage, prepare sales follow-ups and proposed pipeline updates, and draft evidence-backed marketing claims.

## Current progress

| Part | Status |
|---|---|
| React frontend | Working preview with sample responses |
| Dataset | All 10 original fixture files extracted into `files/` |
| Supervisor | GPT-6 Luna structured routing to one or multiple specialists |
| Main graph | Supervisor, parallel specialist routing, and a Luna combining node |
| Feedback tools | Four implemented and checked against local files |
| Feedback graph | Planner, tool-bound worker, ToolNode, and Python finalizer implemented |
| Sales | Planner, tool-bound worker, ToolNode, and Python finalizer implemented; record updates pause for approval |
| Marketing | Planner, tool-bound worker, ToolNode, and Python finalizer implemented; read-only drafting |
| Verification | 18 automated tests passed using mocked LLMs; real local tools exercised |
| Live model evaluation | Pending; answer accuracy with real Luna has not been evaluated |
| FastAPI and frontend integration | Pending; chat still uses sample responses |
| Graph checkpoints | In-memory parent checkpointer connected for thread state and approval/resume; disk persistence pending |

The Feedback graph is connected to the main graph. A separate integration check exercised supervisor routing, the compiled Feedback graph, a real local tool, and result collection with mocked LLM responses. No API credits were spent on these checks. Sales is also connected and tested through the main graph, including pause/resume alongside Feedback. Marketing is connected too. Tests exercised its actual reading tools, same-thread follow-up history, and all three compiled specialist graphs returning separate results together.

## Frontend

The single-chat UI uses React, Tailwind CSS, and Vite. Its New Year midnight-blue and champagne-gold design includes locally bundled fonts, a year emblem, layered snowfall, a textured interactive snow pile on the input, and decorative bottom snowbanks.

Implemented interactions include message entry, example questions, cancellation, New session, a snow toggle, reduced-motion support, and responsive layouts. Drag or swipe over the input snow to brush away a trail, or use the keyboard-accessible Brush snow button. Landing flakes and slow accumulation refill cleared areas while animation is enabled. Sample responses demonstrate Markdown, tables, a usage chart, evidence excerpts, editable drafts, and simulated review controls.

The current preview chat, draft edits, and review state are stored in browser local storage. New session starts a fresh local chat. This is not a server-side checkpoint, and approving a demo draft does not update any dataset record.

For frontend code:

- `frontend/src/App.jsx`: main screen and chat interactions.
- `frontend/src/components/Message.jsx`: how answers, tables, evidence, and drafts look.
- `frontend/src/services/demo.js`: sample answer content; not agent output.
- `frontend/src/components/Composer.jsx`: input and send/stop controls.
- `frontend/src/components/Snowfall.jsx`: wind-driven snowfall and bottom snowbanks.
- `frontend/src/components/SnowPile.jsx`: interactive input snow, brushing, scatter particles, and clearing.
- `frontend/src/styles.css`: theme and layout.

See [frontend/README.md](frontend/README.md) for the beginner-oriented code guide.

## Dataset

Original contents are preserved in `files/`. All 10 extracted files were verified against the provided ZIP. The challenge PDF and ZIP archive itself are not bundled.

| File | Contents |
|---|---|
| `README.md` | Fixture description and interpretation notes |
| `feedback.csv` | Eight feedback records with source IDs and evidence status |
| `usage.csv` | Four weeks of usage counts |
| `company_facts.md` | Delivered features, limitations, and unverified company claims |
| `sales_pipeline.csv` | Five prospect records, next actions, and approval requirements |
| `agent_requests.json` | Example internal requests, including AG-01 and AG-02 |
| `funding_pipeline.csv` | Fictional grant and investor records |
| `grant_notice_G-01.md` | Example grant requirements |
| `grant_form_template.json` | Grant form template |
| `investor_update_template.json` | Investor-update headings |

A vector database/RAG pipeline is not needed for this small fixture. The implemented tools read the original files directly.

## Supervisor and main graph

```text
messages -> supervisor -> selected specialists in parallel -> combine_results -> END
```

The supervisor uses `gpt-6-luna` and a small structured-output class. `next_agents` is a list of allowed names: `feedback`, `sales`, and `marketing`. It can select multiple agents, uses conversation history for follow-ups, and is prompted to select only the specialties needed.

The supervisor selects specialists; it does not yet produce separate per-agent task instructions. Each specialist reads the conversation and handles its own scope. Routing does not schedule dependencies: one parallel agent cannot consume another agent's new output during the same run.

`combine_results` uses GPT-6 Luna to write one chat reply from the current specialist results. It appends the reply to `messages` and preserves the separate specialist answers in `response`. When no specialists are selected, it returns a brief description of what Heuro can help with.

## Feedback agent

```text
START -> Planner -> Worker -> Finalizer -> END
                      |  ^
                      v  |
                    ToolNode
```

- **Planner:** uses Luna to create short steps in `feedback_plan`.
- **Worker:** uses Luna with the four tools bound through `bind_tools`. It reads the question, plan, and tool history, and appends each AI response to `feedback_history`.
- **ToolNode:** reads the worker's tool calls, executes only the requested tools, and appends tool replies to `feedback_history`. Its `messages_key` is `feedback_history`.
- **Finalizer:** a Python function that copies the completed worker text into `feedback_answer = {"answer": ...}`. It makes no additional LLM call.

The worker's prompt requires source references, distinguishes evidence from assumptions, flags possible duplicates and unverified observations, and avoids treating usage counts as proof of causation. For a full analysis, it requests two feedback/product signals, one usage pattern, a priority, and a measurable experiment. These are prompt instructions; live compliance still needs evaluation.

### Feedback tools

All four tools are in `langgraph/heuro_graph/tools.py` and use LangChain's `@tool` decorator.

| Tool | Behavior |
|---|---|
| `read_feedback` | Returns every row of `feedback.csv` as a dictionary, preserving IDs and evidence status |
| `read_usage` | Returns every weekly row of `usage.csv`; CSV values remain strings |
| `read_company_facts` | Returns the complete text of `company_facts.md` |
| `calculate_usage_trends` | Reuses `read_usage` and calculates first-to-last-row changes for all five numeric metrics |

The trend tool returns the source, comparison weeks, starting/ending counts, absolute change, and percentage change. A percentage is `None` if the starting count is zero. For this fixture it compares W1 with W4; it does not calculate every week-to-week change. Verified examples include sessions up 50% and exports down 66.67%. The tool calculates changes, not their causes.

### State

| Field | Purpose |
|---|---|
| `messages` | Main conversation, accumulated with `add_messages` |
| `next_agents` | Supervisor's selected specialists |
| `feedback_plan` | Current Feedback plan |
| `feedback_history` | Feedback AI messages, tool calls, and tool results, accumulated with `add_messages` |
| `feedback_answer` | Finished Feedback answer dictionary |
| `sales_plan` | Current Sales plan |
| `sales_history` | Sales AI/tool exchanges, accumulated with `add_messages` |
| `sales_answer` | Finished Sales answer dictionary |
| `marketing_plan` | Current Marketing plan |
| `marketing_history` | Marketing AI/tool exchanges, accumulated with `add_messages` |
| `marketing_answer` | Finished Marketing answer dictionary |
| `response` | Main graph's collected results |

`FeedbackOutput`, `SalesOutput`, and `MarketingOutput` limit each subgraph's returned fields to its own plan, history, and answer. This avoids writing unrelated parent fields when other agents run in parallel. There is no extra node for this.

There is no reset node. Supplied history is retained, and checkpoints can preserve state when configured. The main graph now uses `InMemorySaver` to retain state and paused approvals while the Python process stays running. This is not disk persistence; state is lost when the process restarts. Supply a stable `configurable.thread_id` for every main-graph invocation and reuse it when resuming. Checkpointing will not automatically add missing assistant messages or inject state into model prompts.

## Sales agent and tools

Sales follows the same four-node pattern as Feedback:

```text
START -> planner -> worker -> finalizer -> END
                      |  ^
                      v  |
                     tools
```

The planner creates `sales_plan`; the worker uses tools and appends AI messages to `sales_history`. ToolNode uses `messages_key="sales_history"` to add tool replies. The Python finalizer copies the completed text into `sales_answer = {"answer": ...}` without another model call. `SalesOutput` returns only Sales fields to the parent. Both model nodes use GPT-6 Luna.

The output is text and Markdown tables: prospect summaries, follow-up drafts, proposed next actions, evidence references, buyer/pilot/acquisition hypotheses when requested, and accurate update/review status. No image or chart output is added. The frontend remains a separate demo.

These five tools are bound to the Sales worker:

| Tool | Purpose |
|---|---|
| `read_sales_pipeline` | Read all prospects, using the working copy after approved updates |
| `read_agent_requests` | Read saved task descriptions, linked IDs, and the notice that no real outreach is authorized |
| `read_feedback` | Reuse the existing feedback reader for linked customer concerns |
| `read_company_facts` | Reuse the existing facts reader to avoid unsupported promises |
| `update_sales_record` | Propose a next-action change and optional stage change, pause for human approval, then write a local working copy |

All seven implemented tools are defined once in `heuro_graph/tools.py`. Each agent graph imports only its required tools from that module; there are no separate Feedback, Sales, or shared tool files. The LLM will write drafts; no separate email-writing tool is needed.

`update_sales_record` uses LangGraph `interrupt` to show the current record, proposed record, reason, and required approval. It cannot obtain approval through a model-supplied argument. The future trusted backend must resume the paused graph with `Command(resume=True)` after human review, or `False` to reject. The main graph provides an in-memory checkpointer; callers must provide a stable thread ID. The Sales subgraph inherits that parent checkpointer. Only this update tool pauses: normal reading tools execute immediately. Tool tests use an in-memory checkpointer and temporary files.

Approved updates go to ignored `runtime/sales_pipeline.csv`. The original `files/sales_pipeline.csv` stays unchanged. Only the requested prospect's next action and optional stage are changed; evidence, owner, and approval requirements are preserved. No sending or publishing tool exists. The review UI and approver identity checks remain future integration work.

## Marketing agent

Marketing uses the same `planner -> worker <-> ToolNode -> finalizer` structure. The planner writes `marketing_plan`; worker AI messages and tool replies accumulate in `marketing_history`. Its Python finalizer returns `marketing_answer = {"answer": ...}` without an extra model call. The existing main graph already imports this compiled subgraph.

Its worker binds three existing tools from the single `tools.py`: `read_agent_requests`, `read_feedback`, and `read_company_facts`. No new tools, publishing capability, or approval pause have been added to Marketing because it only reads and drafts.

Outputs are text and Markdown tables: positioning, audience messaging, headlines, landing-page copy, and claim-support tables. A full landing-page package asks for one headline and three supported claims with evidence and limitations. AG-02 alone asks for one claim, so the prompt preserves that narrower scope. If evidence cannot support the requested number of claims, it must flag the gap rather than invent promises.

The prompt distinguishes customer needs from proof that features are delivered, synthetic demonstrations from real-data coverage, and proposed work from confirmed capabilities. Copy remains a draft for human review; nothing is published. These are model instructions, not guarantees: live model quality has not yet been tested.

## Repository layout

```text
heuro_harness/
├── frontend/                       # React UI preview
├── backend/                        # Reserved for FastAPI
├── files/                          # Ten original fictional fixture files
├── langgraph/
│   ├── heuro_graph/
│   │   ├── main_graph.py            # Supervisor routing and result collection
│   │   ├── supervisor.py            # Luna routing model, prompt, and node
│   │   ├── state.py                 # Shared state and Feedback output fields
│   │   ├── feedback_graph.py        # Implemented four-node Feedback graph
│   │   ├── sales_graph.py           # Planner -> worker <-> tools -> finalizer
│   │   ├── marketing_graph.py       # Read-only marketing drafting graph
│   │   └── tools.py                 # All seven tools, shared by the graphs
│   ├── tests/
│   │   ├── test_main_graph.py
│   │   ├── test_supervisor.py
│   │   ├── test_feedback_graph.py
│   │   ├── test_sales_tools.py
│   │   ├── test_sales_graph.py
│   │   └── test_marketing_graph.py
│   └── pyproject.toml
├── AGENTS.md                        # Keep implementation simple like Ryujin
├── .env.example                     # Shareable configuration template
└── .gitignore
```

The outer `langgraph/` directory is not a Python package. Do not add an `__init__.py` there: it would shadow the installed LangGraph library. Our package is `heuro_graph`.

## Run locally

### Frontend preview

Use Node.js 22.12 or later:

```bash
cd frontend
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`. This preview needs no backend or API keys. The New Year update passed `npm run build` plus Chrome checks for desktop/narrow layouts, drag-to-brush, clearing/toggling snow, and chat input/send behavior.

### Python graph and checks

Use Python 3.11 or later, preferably in a virtual environment. Copy `.env.example` to project-root `.env` and fill credentials locally for live model calls. Model names are defined directly in the Python files. `load_dotenv` loads local settings; no credentials belong in frontend code.

```bash
cd langgraph
python -m pip install -e .
python -B -m unittest discover -s tests -v
```

The supervisor, combining node, and agent planners/workers use `gpt-6-luna` through the Responses API with reasoning effort set to `none` for the prototype budget. Live execution requires `OPENAI_API_KEY` and incurs API usage. The tests instead use a dummy key, disable tracing, and mock model calls.

The latest full test run passed **18 tests**: four main-graph wiring checks, three supervisor contract checks, two Feedback integration checks, three Sales tool checks, three Sales/main-graph integration checks, and three Marketing integration checks. Marketing checks cover AG-02 with real local tools, all-three-agent result collection, and follow-up history. Sales integration checks cover draft-only requests, approval/resume while Feedback runs in parallel, and rejected updates. The Sales checks exercise saved task links, approval/resume, rejecting updates, and preserving the original fixture. They cover routing, parallel execution, excluding old unselected answers, conversation forwarding, valid agent names, the worker/tool loop with actual local data, and preserving separate parallel-agent state. They do not measure live model quality.

The environment template uses LangSmith agent/environment addressing and declares `langsmith>=0.14.9`. The earlier installed local SDK was 0.11.2; no global upgrade was performed. Install project requirements before using that tracing configuration, register the external agent, and do not mix agent addressing with legacy project variables. See [langgraph/README.md](langgraph/README.md) for graph details.

## Next steps

1. Connect the backend/UI human-review controls to the existing approval pause and same-thread resume.
2. Review representative outputs from all three agents against the challenge requirements.
3. Evaluate live Luna routing, tool use, findings, and source references.
4. Verify the combined replies and reviewed record updates end to end.
5. Connect persistent checkpoints and session/thread handling.
6. Build FastAPI endpoints and connect the frontend to actual graph runs.
7. Add dependency-aware scheduling if needed, end-to-end checks, and submission notes.

The first Sales tool, `read_sales_pipeline`, reads all prospect rows, including lead ID, fictional account, source, stage, evidence, owner, next action, and approval requirement. It provides data for review and drafting; it does not edit records or send messages.

## Data, credentials, and AI assistance

The fixture is fictional. External sending, publication, filing, and financial commitments are outside the implemented prototype. The record-update tool pauses for review; the parent in-memory checkpoint connection is implemented, while backend/UI review controls and approver identity checks are still pending.

The repository excludes `.env`, secret keys, installed dependencies, generated builds, and checkpoint/database files. AI assistance has been used for the frontend, graph code, tools, tests, and documentation. The developer should inspect and understand the implementation before submitting the challenge.

## Calling and resuming the main graph

These examples make live API calls when used outside tests. Use the same thread ID for a conversation and its approval response:

```python
from langgraph.types import Command
from heuro_graph.main_graph import main_graph

config = {"configurable": {"thread_id": "example-session"}}
result = main_graph.invoke({"messages": [{"role": "user", "content":
    "Read L-02 and propose updating its next action for founder review."}]}, config=config)

# If result contains __interrupt__, show its before/after/reason to the human.
# Only after the required human reviewer approves:
result = main_graph.invoke(Command(resume=True), config=config)
# To reject instead, resume the pending graph with Command(resume=False).
```

Do not resume automatically or take approval from an LLM-generated field. The tool pauses before writing; the backend must pass the actual reviewer's decision. In-memory checkpoints do not survive restarting Python. No original dataset records were changed while implementing or testing this flow.
