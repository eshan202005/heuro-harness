# Heuro Operations Harness

Heuro is a business-operations assistant prototype for the **Heuro Track 2 candidate challenge**, with **Marketing** as the selected specialty. It also analyzes customer feedback and usage, drafts sales follow-ups, and proposes Sales record updates for human review. It works with the supplied fictional dataset.

## What works locally

- **Feedback** identifies product signals, calculates usage trends, and suggests measurable experiments.
- **Sales** reviews prospects and drafts follow-ups. A human must approve a proposed record change before it is saved.
- **Marketing** drafts copy and backs up claims with available evidence. Optional Buffer integration submits text-only LinkedIn posts after approval of the exact text and destination. See [LinkedIn setup](LINKEDIN_SETUP.md).
- **Chat** supports follow-up questions and checkpointed approvals. Opening or refreshing the app starts a fresh chat; the active chat keeps its context in PostgreSQL.

React displays the chat. FastAPI passes requests to LangGraph, which selects the relevant specialists, runs them in parallel when needed, and combines their results into one reply.

## Run locally

You need Python 3.11+, Node.js 22.12+, a PostgreSQL database, and an OpenAI key with access to the model configured in the graph. Copy `.env.example` to `.env` and set `OPENAI_API_KEY` and `CHECKPOINT_DATABASE_URL`. FastAPI creates the checkpoint tables on startup.

Start the API from the repository root:

```powershell
cd backend
python -m pip install -r requirements.txt
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

In a second terminal, from the repository root:

```powershell
cd frontend
npm ci
npm run dev
```

Open the URL Vite prints. API documentation is available at [localhost:8000/docs](http://127.0.0.1:8000/docs).

Try **“Analyze the feedback and usage. Suggest a priority and a measurable experiment.”** For the approval flow, ask Heuro to update L-02’s next action using the Sales update tool, then choose **Reject** to keep the record unchanged.

## Deploy online

See [DEPLOYMENT.md](DEPLOYMENT.md) for the Render and Vercel setup and how checkpointing works.

## Project guide

[PROJECT_GUIDE.md](PROJECT_GUIDE.md) explains the code, the request and approval flow, and how to verify the prototype. For component-specific setup, see [Frontend](frontend/README.md), [API](backend/README.md), and [LangGraph](langgraph/README.md).

**Status:** The local prototype works. The next milestone is an online demo with hosted PostgreSQL for checkpoints and approved Sales changes. The demo API is open and uses fictional data. LangSmith tracing and evaluations are the next steps for measuring and improving quality.
