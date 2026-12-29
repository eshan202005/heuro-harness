# Heuro graph

The graph uses direct module-level models and `StateGraph` construction, following Ryujin's style. There is no graph factory, review LLM, or extra error-handling layer.

## Main flow

```text
START -> supervisor -> selected specialists in parallel -> combine_results -> END
```

`supervisor.py` uses GPT-6 Luna structured output to return `next_agents`, a list of `feedback`, `sales`, and/or `marketing`. Follow-ups are interpreted from `messages`. It selects specialists rather than writing separate per-agent task instructions. Independent selections run in parallel; dependency-aware scheduling is not implemented.

`main_graph.py` imports all three compiled subgraphs: Feedback, Sales, and Marketing. `combine_results` uses GPT-6 Luna to turn the selected specialists' current results into one chat reply with Markdown tables and evidence where relevant. It appends the reply to `messages` and keeps the individual results in `response`. With no selection, it replies with Heuro's supported topics without calling the combining model.

## Agent flow

All three agents use:

```text
START -> planner -> worker -> finalizer -> END
                      |  ^
                      v  |
                     tools
```

- A small Pydantic plan class supplies `steps`.
- Planner and worker use `gpt-6-luna`, Responses API, reasoning effort `none`.
- The worker binds the required tools using `bind_tools`.
- The worker appends AI responses to its own history; ToolNode appends tool replies.
- The router checks the latest AI message's `tool_calls`.
- The Python finalizer saves completed worker text as `{"answer": ...}` without another model call.

Feedback uses `feedback_plan`, `feedback_history`, and `feedback_answer`. Sales uses `sales_plan`, `sales_history`, and `sales_answer`. Marketing uses `marketing_plan`, `marketing_history`, and `marketing_answer`. All three histories use `add_messages`. `FeedbackOutput`, `SalesOutput`, and `MarketingOutput` keep each subgraph's returned fields separate from other parent fields during parallel execution. Conversation input remains `messages`; there is no separate request field or reset node.

All agents produce text, Markdown tables, and evidence references. The Sales prompt covers follow-up drafts, next actions, buyer/pilot/acquisition hypotheses, and update status. Marketing binds the existing request, feedback, and company-facts readers. Its prompt covers headlines, draft copy, and claims with evidence/limitations; a full package requests three claims, while AG-02 alone requests one. Marketing also binds `read_linkedin_destination` and `publish_linkedin_post` for explicit, human-approved text-only LinkedIn publication through Buffer. Draft-only requests stay unpublished. There is no image generation, chart output, or sales-message sending. See [LinkedIn setup](../LINKEDIN_SETUP.md). The frontend calls the live graph through FastAPI.

## One file for all tools

Every tool is in `heuro_graph/tools.py`. Each graph imports its own subset; no separate tool modules or tool folder remain.

| Tool | Used for |
|---|---|
| `read_feedback` | Feedback rows with original IDs/status; shared by Feedback and Sales |
| `read_usage` | Weekly usage rows |
| `read_company_facts` | Product facts and unverified claims; shared by Feedback and Sales |
| `calculate_usage_trends` | First-to-last CSV row changes, including percentages |
| `read_sales_pipeline` | Prospects, applying approved PostgreSQL changes when configured |
| `read_agent_requests` | Saved task descriptions and linked IDs |
| `update_sales_record` | Reviewed next-action and optional stage changes |

Source data is in root `files/`. Approved changes are saved in `heuro_sales_updates` when PostgreSQL is configured. Standalone runs without a database use the ignored working CSV.

## Human approval in one tool

Only `update_sales_record` calls `interrupt`. It presents before/after records, reason, and required approval, then waits. The other tools do not pause.

The subgraphs inherit the parent checkpointer. Use `open_postgres_graph()` from `heuro_graph.main_graph` for durable storage. Pass `config={"configurable": {"thread_id": "your-session"}}` to every main-graph call. A paused result exposes `__interrupt__`. The API returns the saved interrupt ID and proposal as a pending review. After actual human review, resume the same graph/thread using `Command(resume=True)` to approve or `False` to reject. Rejection writes nothing.

No extra approval node or approval LLM is needed. The local API handles same-thread review and resume. The frontend uses the local API. Reviewer identity checks are pending for deployment.

## PostgreSQL checkpoints

Set `CHECKPOINT_DATABASE_URL` in the root `.env` to a direct connection URI for a PostgreSQL database. On entry, `open_postgres_graph()` runs checkpoint table setup and opens the compiled graph. Keep that context open for the backend process lifespan and reuse your thread ID across requests and restarts.

```python
from heuro_graph.main_graph import open_postgres_graph

config = {"configurable": {"thread_id": "your-session"}}
with open_postgres_graph() as graph:
    state = graph.get_state(config)
```

The exported `main_graph` uses in-memory checkpoints for local tests and examples. Without a database URL, standalone Sales changes use a working CSV.

## Configuration and tests

From the `langgraph/` directory:

```powershell
python -m pip install -e .
python -B -m unittest discover -s tests -v
```

Live model calls need `OPENAI_API_KEY` in the root `.env`, loaded by dotenv. Model names are set directly in Python. `.env.example` is the public template; never commit credentials. The LangSmith agent/environment configuration requires the declared SDK version and external-agent registration. Do not mix agent addressing with legacy project variables.

All 29 tests passed using mocked LLMs, real local reading tools, and temporary files for updates. They cover supervisor/main routing, Feedback tool exchanges, parallel state separation, Sales draft-only flow, approval/resume through the actual main graph with parallel Feedback, rejection, unchanged original data, Marketing tool exchanges, same-thread Marketing follow-ups, and all-three-agent result collection. No API credits were spent. A live Feedback reply and Sales rejection were checked manually. A broader quality evaluation is pending.

The outer `langgraph/` folder must not have an `__init__.py`; our package is `heuro_graph`. See the [root README](../README.md) for the full project status and usage example.

Eleven publishing tests mock Buffer and the LLM and cover exact-text approval, rejection, changed previews, duplicate protection, missing settings, provider failures, submitted versus published status, and FastAPI review/resume. No real posts are made by these tests.
