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
- `heuro_graph/nodes.py`: clearly unimplemented connection points for the future supervisor and specialists. These raise `NotImplementedError`; no live agents or model calls exist yet.
- `tests/test_main_graph.py`: wiring tests replacing connection points with explicit fake workers.

The nodes use normal `def` functions for now. LangGraph can execute independent synchronous nodes concurrently. Async functions will become useful during FastAPI/model streaming integration; we do not need to convert everything before building the prototype. The asynchronous functions in tests exercise parallel execution; they are not the application implementation.

The supervisor will return `next_agents`, for example `["feedback"]` or `["feedback", "sales"]`. Each agent writes its own answer field. The final collection node will later be replaced/extended with a finalizer LLM. This version does not schedule dependent tasks yet.

There is no reset node. Prior answers remain in checkpointed state when a checkpointer is used. The result collector uses only `next_agents` from the current supervisor decision; unselected older answers are not returned as current results. A future finalizer can use relevant conversation messages for follow-ups while keeping fresh results separate from history. Checkpointing stores state; it does not automatically inject all stored information into an LLM prompt. The compiled graph currently has no persistent checkpointer. We'll connect SQLite/Postgres at the compile line later; the tests use in-memory checkpoints only.

## Configuration

The project-root `.env` is local-only configuration and may contain credentials. `.env.example` is the shareable template. No model has been selected and no model calls are implemented in this scaffold. The root `.gitignore` excludes `.env`. The real supervisor implementation will load this configuration when added. No backend secrets belong in frontend code.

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

Next: build the supervisor LLM, then Feedback tools and its subgraph. Add Sales and Marketing one at a time, then review controls, dependency planning, evidence checks, disk persistence, and the backend connection.

Configuration update: `main_graph.py` explicitly loads the project-root `.env`. Model names will be defined in agent/graph files. `.env.example` uses current LangSmith agent/environment addressing, which requires LangSmith >=0.14.9; the previously installed SDK was 0.11.2. The dependency is declared for the project environment, but no global upgrade was performed. Actual `.env` keys were preserved. Register the external agent before enabling tracing, and do not combine agent addressing with `LANGSMITH_PROJECT`.

Conversation input follows Ryujin: there is no separate `request` field. Supply new user messages through `messages`; the supervisor reads that conversation, and the finalizer will append the final assistant message. Example input: `{"messages": [{"role": "user", "content": "Analyze feedback"}]}`.
