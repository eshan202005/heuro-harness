# Heuro graph — simple first step

`heuro_graph/main_graph.py` now builds the graph directly, like Ryujin:

```python
builder = StateGraph(HeuroState)
# Add nodes and edges...
main_graph = builder.compile()
```

There is no `build_main_graph()` factory function.

```text
START -> supervisor
                            |
                select one or more agents
                   /        |        \
              feedback    sales    marketing
                   \        |        /
                       combine_results -> END
```

## Files

- `heuro_graph/main_graph.py`: direct graph wiring, routing, and result collection.
- `heuro_graph/state.py`: separate `feedback_answer`, `sales_answer`, `marketing_answer` dictionaries, messages, and routing fields.
- `heuro_graph/supervisor.py`: GPT-6 Luna configuration, routing prompt, structured decision, and the supervisor node.
- `heuro_graph/feedback_graph.py`: Luna planner, tool-bound worker, ToolNode, and a Python finalizer.
- `heuro_graph/tools/feedback_tools.py`: four read-only tools using the original dataset in `files/`.
- `heuro_graph/sales_graph.py` and `marketing_graph.py`: placeholders for the next specialists.
- `tests/test_feedback_graph.py`: mocked LLMs with real local tools, tool-result history, and parallel parent checks.
- `tests/test_supervisor.py`: mocked routing-contract checks; no API calls.
- `tests/test_main_graph.py`: wiring tests replacing connection points with explicit fake workers.

The nodes use normal `def` functions for now. LangGraph can execute independent synchronous nodes concurrently. Async functions will become useful during FastAPI/model streaming integration; we do not need to convert everything before building the prototype. The asynchronous functions in tests exercise parallel execution; they are not the application implementation.

The supervisor returns `next_agents`, for example `["feedback"]` or `["feedback", "sales"]`. Each agent writes its own answer field. The final collection node will later be replaced/extended with a finalizer LLM. This version does not schedule dependent tasks yet.

There is no reset node. Prior answers remain in checkpointed state when a checkpointer is used. The result collector uses only `next_agents` from the current supervisor decision; unselected older answers are not returned as current results. A future finalizer can use relevant conversation messages for follow-ups while keeping fresh results separate from history. Checkpointing stores state; it does not automatically inject all stored information into an LLM prompt. The compiled graph currently has no persistent checkpointer. We'll connect SQLite/Postgres at the compile line later; the tests use in-memory checkpoints only.

## Configuration

The project-root `.env` is local-only configuration and may contain credentials. `.env.example` is the shareable template. The supervisor uses `gpt-6-luna`, defined directly in `supervisor.py`, with the Responses API and no reasoning effort. It reads `OPENAI_API_KEY` from the environment or root `.env`. Importing the real graph requires an API key, while tests supply a dummy key and mock execution. No model name is needed in `.env`. The root `.gitignore` excludes `.env`. The supervisor loads this configuration directly, too, so it can be imported independently. No backend secrets belong in frontend code.

The outer folder is named `langgraph`, but our package is `heuro_graph` to avoid shadowing the installed library. Do not add `__init__.py` to the outer folder.

## Check wiring

From this directory:

```powershell
python -B -m unittest discover -s tests -v
```

Install into a chosen environment if dependencies are missing:

```powershell
python -m pip install -e .
```

Next: evaluate Feedback on live requests, then build the Sales tools and subgraph. Add Sales and Marketing one at a time, then review controls, dependency planning, evidence checks, disk persistence, and the backend connection.

Configuration update: `main_graph.py` explicitly loads the project-root `.env`. Model names will be defined in agent/graph files. `.env.example` uses current LangSmith agent/environment addressing, which requires LangSmith >=0.14.9; the previously installed SDK was 0.11.2. The dependency is declared for the project environment, but no global upgrade was performed. Actual `.env` keys were preserved. Register the external agent before enabling tracing, and do not combine agent addressing with `LANGSMITH_PROJECT`.

Conversation input follows Ryujin: there is no separate `request` field. Supply new user messages through `messages`; the supervisor reads that conversation, and the finalizer will append the final assistant message. Example input: `{"messages": [{"role": "user", "content": "Analyze feedback"}]}`.

## Supervisor examples

```python
from langchain_core.messages import HumanMessage
from heuro_graph.supervisor import supervisor

# A real API call when run with your key:
decision = supervisor({"messages": [HumanMessage(content=
    "Analyze feedback and prepare a follow-up for prospect L02.")]})
print(decision)  # Expected shape: {"next_agents": ["feedback", "sales"]}
```

The model chooses the names; the existing main-graph router executes those nodes.
The supervisor receives conversation history to understand follow-ups and does not
append an assistant message or write specialist answers. The main-graph router removes duplicate names before running agents.
Greetings/out-of-scope requests return an empty selection; the current collector then
returns an empty response, until the finalizer is implemented. Sales and Marketing remain unimplemented. Feedback can execute through the main graph with a valid API key, but the frontend is still a separate demo.
The mocked tests verify the routing contract and graph wiring, not live model quality.

The supervisor follows Ryujin: `llm`, `SupervisorDecision`, `supervisor_llm`, and `supervisor(state)`. Custom validation, timeout/retry settings, and extra error handling are deferred. `AGENTS.md` records the user's preference to keep the prototype simple.

## Feedback agent

```text
START -> planner -> worker -> finalizer -> END
                      |  ^
                      v  |
                     tools
```

Both planner and worker use `gpt-6-luna` with no reasoning effort to conserve the prototype budget. The planner writes `feedback_plan`; the worker and ToolNode append AI/tool messages to `feedback_history` using `add_messages`. The Python finalizer copies completed worker text into `feedback_answer = {"answer": ...}` without another LLM call. It does not append a user-facing message to the main conversation; that remains the future main finalizer's job.

`FeedbackOutput` limits the subgraph's returned fields to Feedback data. This prevents it from writing another parallel specialist's fields or the supervisor's routing selection back into the parent graph. There is no extra runtime node for this.

History is retained when supplied from previous state; no reset node or persistent checkpointer has been added. Local tests mock the models while running actual tools; they do not establish live Luna answer quality. No new retries, review loops, or error-handling layer have been added.
