# Deploy Heuro

Heuro uses a Vercel React frontend, a Render FastAPI service, and a Render PostgreSQL database. Only the backend connects to PostgreSQL and OpenAI.

## 1. Create PostgreSQL on Render

Create a PostgreSQL database from the Render dashboard. Put it in the same account and region as the web service. Open the database's Info page and copy its **Internal Database URL**. Add that value to the Render web service as `CHECKPOINT_DATABASE_URL`. The URL contains database credentials. Keep it in Render's environment settings.

FastAPI calls `checkpointer.setup()` when it starts. This creates or upgrades the checkpoint tables. Each invocation uses the chat's UUID as the `thread_id`. LangGraph saves state snapshots as graph steps finish, including messages, completed work, and pending interrupts. A reload reads the latest saved snapshot. Approve or Reject resumes the saved run under the same thread ID and the proposal's interrupt ID.

The hosted database starts with empty chat history. The original fixture files still come from the repository. [Render PostgreSQL connection guide](https://render.com/docs/postgresql-creating-connecting)

## 2. Deploy the FastAPI service

Create a Python web service linked to the GitHub repository. Leave the root directory at the repository root so the service can access `backend/`, `langgraph/`, and `files/`.

| Setting | Value |
|---|---|
| Build command | `cd backend && python -m pip install -r requirements.txt` |
| Start command | `cd backend && python -m uvicorn main:app --host 0.0.0.0 --port "$PORT" --workers 1` |
| Health check path | `/health` |
| `OPENAI_API_KEY` | The key already used locally, entered as a Render secret |
| `CHECKPOINT_DATABASE_URL` | The hosted database's internal connection URL |
| `HEURO_DEMO_KEY` | A strong, randomly generated passphrase for the invited tester |
| `HEURO_FRONTEND_ORIGIN` | The exact Vercel origin, such as `https://your-heuro.vercel.app`, without a path |
| `HEURO_SALES_PATH` | `/var/data/sales_pipeline.csv` if you mount a persistent disk at `/var/data` |

Set the frontend origin after Vercel assigns your URL. The API uses one worker for this shared demo. The demo key is shared access for trusted testers. It does not identify individual reviewers or isolate users' records.

Use a persistent disk to keep approved Sales changes across redeployments. Render persistent disks require an eligible paid service. The original `files/sales_pipeline.csv` stays in the repository, and the first approved change writes the working copy to the configured path. [Render FastAPI guide](https://render.com/docs/deploy-fastapi) · [Render persistent disks](https://render.com/docs/disks)

## 3. Deploy the frontend

Import the same repository into Vercel, select `frontend/` as the project root, and use the Vite build with output directory `dist`. Set `VITE_HEURO_API_URL` to the Render service's public HTTPS origin and deploy. The Vercel build needs only that public URL. The demo access key is entered by the tester in the UI and kept in the current browser tab session.

For local runs, leave `VITE_HEURO_API_URL` unset to use the Vite proxy.

## 4. Verify the live demo

Open the site, enter the demo key, and send a Feedback question. Ask for a Sales update using the update tool. Refresh while the approval card is visible, then reject it and check that the graph finishes. Test an actual approval against the fictional data if you want to verify that the configured Sales disk keeps the changed row after a redeploy.
