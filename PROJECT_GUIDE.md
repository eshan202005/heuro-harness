# Heuro Project Guide

## 1. What the harness does

The harness sits between a chat request and the model calls. It decides which specialist should work on the request, gives each specialist access to the relevant tools, saves progress, handles human approval, and combines results into one reply.

```text
React chat → FastAPI → Supervisor → Feedback / Sales / Marketing
                                            ↓
                                       Tools and results
                                            ↓
React displays the reply ← FastAPI ← Main combining node

PostgreSQL saves the conversation and any pending approval.
```

## 2. Where to read the code

| File or folder | What it does |
|---|---|
| [frontend/src/App.jsx](frontend/src/App.jsx) | Shows messages, loading, and review cards. |
| [frontend/src/services/api.js](frontend/src/services/api.js) | Sends chat, reload, and review requests to FastAPI. |
| [frontend/src/hooks/useSession.js](frontend/src/hooks/useSession.js) | Keeps the current thread ID in React memory. Opening, refreshing, or choosing **New session** starts a fresh chat. |
| [backend/main.py](backend/main.py) | Opens the graph and exposes the three API endpoints. |
| [langgraph/heuro_graph/main_graph.py](langgraph/heuro_graph/main_graph.py) | Routes to the specialists and combines their answers. |
| [langgraph/heuro_graph/supervisor.py](langgraph/heuro_graph/supervisor.py) | Chooses the specialists for the current request. |
| [langgraph/heuro_graph/state.py](langgraph/heuro_graph/state.py) | Defines shared chat history and the separate plan, tool history, and result fields for each specialist. |
| [langgraph/heuro_graph](langgraph/heuro_graph) | Contains the Feedback, Sales, and Marketing graphs, shared tools, and checkpoint connection. |
| [files](files) | Holds the original fictional challenge data and its interpretation notes. |

Each specialist follows the same loop. The **planner** makes a short plan. The **worker** either asks to use a tool or writes its answer. The **tool node** runs the requested tool and returns its result to the worker. When the worker finishes, that specialist passes its answer back to the main graph.

The tools read the local CSV, Markdown, and JSON fixtures directly. Feedback uses customer observations and usage counts. Sales reads the pipeline and related records. Marketing checks claims against company facts and supporting feedback.

## 3. How chat and approval work

| Endpoint | What React sends | What FastAPI returns |
|---|---|---|
| `POST /threads/{thread_id}/messages` | `{"message":"Draft a follow-up for L-02"}` | Updated messages and any pending review. |
| `GET /threads/{thread_id}` | The thread ID in the URL. | Saved messages and pending reviews. The graph does no new model work. |
| `POST /threads/{thread_id}/reviews` | `{"interrupt_id":"the-proposal-id","approved":false}` | The chat after the graph continues, plus any new pending review. |

The page keeps one **thread ID** per active chat in React memory. Opening or refreshing the app creates a new ID and shows the welcome screen; saved chats are not automatically reopened. PostgreSQL checkpoints still preserve context and pending reviews for the active thread. The **interrupt ID** identifies a specific proposal within that chat.

1. A request to update a Sales record sends the worker to `update_sales_record` in [tools.py](langgraph/heuro_graph/tools.py).
2. The tool prepares the before and after values and pauses. PostgreSQL saves the run’s progress. FastAPI returns the proposal, and React shows **Approve** and **Reject**.
3. A second request returns the decision to the same paused run. **Approve** saves the update in PostgreSQL and returns a downloadable CSV when the run finishes. **Reject** skips the write and returns `not_approved` to the worker.
4. Sales can finish independent work, such as a draft. The main graph combines the completed specialist results into the final answer. Drafts stay in the chat.

PostgreSQL stores checkpoints and approved Sales changes in separate tables. The Sales tool reads the original fixture and applies the saved changes on top. The original fixtures stay unchanged.

## 4. Verify the prototype

| Try this | Expected behavior |
|---|---|
| “Analyze the feedback and usage. Suggest a priority and a measurable experiment.” | A Feedback answer with evidence references, usage changes, and a testable proposal. |
| “For AG-02, draft the requested landing-page copy and show the evidence for the claim.” | A Marketing draft grounded in the company facts and linked evidence. |
| “Use the Sales update tool to change L-02’s next action to ‘Founder to review the synthetic demo outline.’ Keep its stage unchanged.” | A pending review card. Rejecting it keeps the record unchanged. |
| Open or refresh the app. | A fresh chat opens on the welcome screen. Existing server checkpoints are retained, but the UI does not restore them. Finish pending reviews before refreshing. |
| “Summarize the product feedback and draft a synthetic-demo follow-up for L-02.” | The main graph combines Feedback and Sales results into one reply. |

Run the automated graph checks from `langgraph/`:

```powershell
python -B -m unittest discover -s tests -v
```

The 29 automated tests use mocked model responses and real fixture tools. The local prototype has also been checked against PostgreSQL for history and approval recovery, and manually through the browser for a live Feedback reply and a rejected Sales update. Those checks cover the workflow. A broader set of live cases is still needed to measure model quality.

## 5. What remains

1. **Demo deployment.** Host React and FastAPI and connect hosted PostgreSQL. Use the fictional dataset for the open demo. Add access controls before using real records. Keep approved Sales updates in the hosted database.
2. **Tracing.** Enable LangSmith for the demo environment and check a normal request and an approval/resume request. Use the trace to inspect routing, tool calls, timing, and the final reply.
3. **Evaluations.** First build a small dataset of known prompts and expected behaviors. Check routing, evidence accuracy, and approval handling before sharing the demo. Use online evaluators to review selected traces from actual demo traffic once those runs exist. See [LangSmith evaluation types](https://docs.langchain.com/langsmith/evaluation-types).

The project is ready for local demonstration. Streaming remains optional based on how the deployed demo feels.

## LinkedIn publishing

Marketing now binds `read_linkedin_destination` and `publish_linkedin_post` alongside its evidence readers. The publishing tool pauses with the complete post and verified destination; FastAPI resumes it using the saved proposal after the user clicks Approve or Reject. PostgreSQL stores publication receipts to avoid automatically resending the same post in the same thread. Buffer may confirm acceptance before delivery, so the reply preserves submitted versus published status.

See [LINKEDIN_SETUP.md](LINKEDIN_SETUP.md) for credentials, the account/channel queries, result statuses, and live testing. Eleven additional mocked tests cover the publishing flow and FastAPI resume. They do not establish live Buffer connectivity or LLM claim quality.
