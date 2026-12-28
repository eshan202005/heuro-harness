# Heuro API

Set `CHECKPOINT_DATABASE_URL` and `OPENAI_API_KEY` in the project root `.env`. The API sets up checkpoint tables on startup. The database must already exist.

From `backend/`:

```powershell
python -m pip install -r requirements.txt
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000/docs for interactive API documentation. Generate a UUID for each new chat and reuse it for follow-ups and approvals.

| Request | Purpose |
|---|---|
| `POST /threads/{thread_id}/messages` | Send `{"message":"Draft a follow-up for L-02"}` and get the updated thread. |
| `GET /threads/{thread_id}` | Load saved messages and pending reviews. |
| `POST /threads/{thread_id}/reviews` | Send `{"interrupt_id":"<pending ID>","approved":false}` after human review. |

Run this local API with one worker on loopback. It has no user authentication or reviewer identity checks. The frontend calls this API through the Vite proxy on port 8000.
