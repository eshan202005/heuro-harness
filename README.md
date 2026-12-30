# Heuro Operations Harness

A prototype for the **Heuro Track 2 candidate challenge**, with Marketing as the chosen specialty. It helps the founder and internal team analyze customer feedback, prepare sales follow-ups, and draft marketing copy from company records. When a request would change a sales record or publish to LinkedIn, the app shows the proposed action and asks for approval.

[Open the live demo](https://heuro-harness.vercel.app/) · [API health endpoint](https://heuro-harness.onrender.com/health)

The challenge records are fictional. The hosted demo has a shared workspace. Use the read-only examples for a first look. Review cards can be rejected to show how the workflow resumes without approving a write or a real post.

## Try the demo

| Goal | Example request |
| --- | --- |
| Analyze feedback | “Compare W1 and W4 usage, explain the main feedback themes, and suggest one measurable experiment.” |
| Prepare a sales follow-up | “Draft a follow-up for L-02 about a demo using synthetic data.” |
| Draft marketing copy | “Write a landing-page headline and one claim supported by the company facts. Include the source and its limits.” |
| See the agents work together | “Analyze usage, draft a follow-up for L-02, and write a marketing headline backed by company facts.” |
| Inspect an approval | “Propose a new next action for L-02 and keep the stage unchanged.” Choose **Reject** to skip the update. |
| Preview a LinkedIn post | “Draft a short LinkedIn post about this fictional prototype and show it for approval before publishing.” Choose **Reject** to skip publication. |

For a short walkthrough, run the cross-agent request, open an approval card and choose **Reject**, then inspect a run in LangSmith. The report-exports example below is an easy trace to follow.

> Compare W1 and W4 report exports using the usage records. Give me both counts and the percentage change, and cite the source.

Expected result: 3 exports in W1, 1 in W4, a 66.7% decrease, and a `usage.csv` citation.

## How a request works

1. React sends the request and a thread ID to FastAPI.
2. The LangGraph supervisor selects Feedback, Sales, Marketing, or a combination. Independent specialists can run in parallel.
3. Each selected specialist makes a short plan. Its worker calls tools, reads the results, and drafts its answer. A finalizer stores that answer.
4. If a tool requests approval, LangGraph pauses and PostgreSQL saves the pending state. FastAPI returns a review card and later resumes the same thread with the user's decision.
5. The combining node writes one reply from the specialist results. FastAPI returns that reply to React, along with a CSV download when a sales update succeeds.

```text
React (Vercel) ↔ FastAPI (Render) ↔ LangGraph
                                        ├─ OpenAI for model calls
                                        ├─ Python tools for fixture records
                                        ├─ Neon PostgreSQL for saved state
                                        ├─ Buffer for approved LinkedIn posts
                                        └─ LangSmith for tracing
```

| Specialist | Tools and outputs |
| --- | --- |
| **Feedback** | Reads feedback, weekly usage, and company facts. Python calculates usage changes. The agent recommends a product priority and an experiment. |
| **Sales** | Reads the pipeline, linked requests, and relevant feedback or company facts. It drafts follow-ups and previews changes to the pipeline. |
| **Marketing** | Reads company facts, feedback, and linked requests. It drafts copy, checks the configured LinkedIn destination, and can submit an approved post through Buffer. |

Agents read the fixture files directly. The prompts ask them to cite evidence and distinguish demonstrations, proposed features, and unverified claims.

## Data and persistence

| Files in `files/` | Contents |
| --- | --- |
| `feedback.csv` | Customer observations, source records, themes, and evidence status. |
| `usage.csv` | Weekly counts for invited sessions, shortlist uploads, parcel reviews, evidence opens, and exports. |
| `sales_pipeline.csv` | Prospects, pipeline stages, next actions, and approval requirements. |
| `agent_requests.json` | Sample internal tasks and the record IDs they refer to. |
| `company_facts.md` | Dated product evidence, company information, and claims with known gaps. |
| `funding_pipeline.csv`, `grant_notice_G-01.md`, `grant_form_template.json`, `investor_update_template.json` | Grant and investor material supplied with the challenge. Those workflows are outside this prototype's scope. |

PostgreSQL saves conversation checkpoints, pending approvals, approved sales changes, and LinkedIn publication receipts. The checkpoint connection pool checks connections when LangGraph borrows them and replaces dropped ones. Sales reads apply approved changes over the original fixture. Opening or refreshing the app starts a fresh chat. The active chat keeps its context as you send follow-up messages, and approved sales changes remain visible in new chats.

## FastAPI endpoints

| Endpoint | Purpose |
| --- | --- |
| `POST /threads/{thread_id}/messages` | Accepts `{"message": "..."}` and returns a reply or a pending approval. |
| `GET /threads/{thread_id}` | Loads saved messages and pending approvals for a known thread. |
| `POST /threads/{thread_id}/reviews` | Accepts `{"interrupt_id": "...", "approved": true}` or a false decision and resumes the paused workflow. |
| `GET /health` | Checks basic HTTP availability. |

The graph and tools are in [langgraph/heuro_graph](langgraph/heuro_graph). The HTTP endpoints are in [backend/main.py](backend/main.py), and the chat interface is in [frontend/src](frontend/src).

## Run locally

Use Python 3.11+, Node.js 22.12+, PostgreSQL, and an OpenAI key with access to the configured model (`gpt-6-luna`). Copy [`.env.example`](.env.example) to `.env` at the repository root. Set `OPENAI_API_KEY` and `CHECKPOINT_DATABASE_URL`. FastAPI creates the checkpoint and application tables on startup.

From the repository root, start the backend in one terminal.

```powershell
cd backend
python -m pip install -r requirements.txt
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

From the repository root, start the frontend in a second terminal.

```powershell
cd frontend
npm ci
npm run dev
```

Open the URL Vite prints. Leave `VITE_HEURO_API_URL` unset locally to use the Vite proxy.

## Deploy and connect optional services

| Service | Setup |
| --- | --- |
| **Neon** | Use a direct PostgreSQL connection string for `CHECKPOINT_DATABASE_URL`. |
| **Render** | Use the repository root. Build with `cd backend && python -m pip install -r requirements.txt`. Start with `cd backend && python -m uvicorn main:app --host 0.0.0.0 --port "$PORT" --workers 1`. Use `/health` as the health check. Set `HEURO_FRONTEND_ORIGIN` to the exact Vercel origin and add backend secrets to Render's environment. |
| **Vercel** | Use `frontend/` as the root, the Vite build, and `dist` as the output directory. Set `VITE_HEURO_API_URL` to the Render service's public HTTPS origin. |
| **Buffer** | Connect a LinkedIn profile or page in Buffer. Get the API key, organization ID, and LinkedIn channel ID. Set `BUFFER_API_KEY`, `BUFFER_ORGANIZATION_ID`, and `BUFFER_LINKEDIN_CHANNEL_ID` in the backend environment. The [Buffer API Explorer](https://developers.buffer.com/explorer.html) can list organizations and their channels. |
| **LangSmith** | Register the agent and set `LANGSMITH_TRACING=true`, `LANGSMITH_API_KEY`, `LANGSMITH_AGENT_ID`, and `LANGSMITH_AGENT_ENVIRONMENT` on the backend. |

The LinkedIn approval card shows the complete post and destination. The tool reports the difference between a submission accepted by Buffer and a confirmed publication. Check Buffer before retrying an unconfirmed outcome.

## Verification and scope

A user-approved LinkedIn post was published in live testing. Production traces showed all three specialist workflows, their tools, and the LinkedIn approval and resume steps. The hosted report-exports example returned the expected counts, percentage change, and source after the checkpoint pool was deployed. A local check also verified that FastAPI could load a thread after an idle database connection was closed.

The hosted demo uses an open API and one shared publishing destination. A review card records a decision for a pending action. Per-user accounts and permissions are outside this challenge prototype. For a standalone review with publishing disabled, leave the Buffer variables empty. Finish any pending approvals before refreshing the page.
