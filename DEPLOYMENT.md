# Deploy Heuro

Heuro uses a Vercel React frontend, a Render FastAPI service, and a hosted PostgreSQL database. Only the backend connects to PostgreSQL and OpenAI.

## 1. Create PostgreSQL on Neon

Create a project in the Neon Console. Open **Connect**, select your database and role, turn off **Connection pooling**, and copy the direct PostgreSQL connection string. Add that value to the Render web service as `CHECKPOINT_DATABASE_URL`. The URL contains database credentials. Keep it in Render's environment settings.

FastAPI calls `checkpointer.setup()` when it starts. This creates or upgrades the checkpoint tables. Each invocation uses the chat's UUID as the `thread_id`. LangGraph saves state snapshots as graph steps finish, including messages, completed work, and pending interrupts. A reload reads the latest saved snapshot. Approve or Reject resumes the saved run under the same thread ID and the proposal's interrupt ID.

The hosted database starts with empty chat history. The original fixture files still come from the repository. [Neon connection guide](https://neon.com/docs/connect/connect-from-any-app)

## 2. Deploy the FastAPI service

Create a Python web service linked to the GitHub repository. Leave the root directory at the repository root so the service can access `backend/`, `langgraph/`, and `files/`.

| Setting | Value |
|---|---|
| Build command | `cd backend && python -m pip install -r requirements.txt` |
| Start command | `cd backend && python -m uvicorn main:app --host 0.0.0.0 --port "$PORT" --workers 1` |
| Health check path | `/health` |
| `OPENAI_API_KEY` | The key already used locally, entered as a Render secret |
| `CHECKPOINT_DATABASE_URL` | The hosted database's direct connection URL |
| `HEURO_DEMO_KEY` | A strong, randomly generated passphrase for the invited tester |
| `HEURO_FRONTEND_ORIGIN` | The exact Vercel origin, such as `https://your-heuro.vercel.app`, without a path |

Set the frontend origin after Vercel assigns your URL. The API uses one worker for this shared demo. The demo key is shared access for trusted testers. It does not identify individual reviewers or isolate users' records.

Approved Sales changes are stored in `heuro_sales_updates` in the same database as the checkpoints. The Sales tool combines the changes with the original fixture when it reads or exports the pipeline. The API sends the CSV with the finished reply after a successful save. The browser keeps that download available while the current chat page is open. Render does not need a persistent disk for this flow. [Render FastAPI guide](https://render.com/docs/deploy-fastapi)

## 3. Deploy the frontend

Import the same repository into Vercel, select `frontend/` as the project root, and use the Vite build with output directory `dist`. Set `VITE_HEURO_API_URL` to the Render service's public HTTPS origin and deploy. The Vercel build needs only that public URL. The demo access key is entered by the tester in the UI and kept in the current browser tab session.

For local runs, leave `VITE_HEURO_API_URL` unset to use the Vite proxy.

## 4. Verify the live demo

Open the site, enter the demo key, and send a Feedback question. Ask for a Sales update using the update tool. Refresh while the approval card is visible, then reject it and check that the graph finishes. Approve a test change against the fictional data, download the CSV, and check that a new chat sees the same approved change after a backend restart.
