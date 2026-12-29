import json
import os
from hmac import compare_digest
from contextlib import asynccontextmanager
from threading import Lock
from uuid import UUID

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from langchain_core.messages import HumanMessage, ToolMessage
from langgraph.types import Command
from pydantic import BaseModel, StrictBool

from heuro_graph.main_graph import open_postgres_graph
from heuro_graph.tools import export_sales_pipeline


# Open the graph once when FastAPI starts. Every request uses this same graph.
@asynccontextmanager
async def lifespan(app: FastAPI):
    if os.getenv("RENDER") == "true" and not os.getenv("HEURO_DEMO_KEY", "").strip():
        raise RuntimeError("Set HEURO_DEMO_KEY before starting the hosted API.")
    with open_postgres_graph() as graph:
        app.state.graph = graph
        # Accept requests while the database connection is open. Shutdown exits the with block.
        yield


def require_demo_key(x_heuro_demo_key: str = Header(default="")):
    # Local development can run without a key. The hosted API requires one.
    expected = os.getenv("HEURO_DEMO_KEY", "").strip()
    if expected and not compare_digest(x_heuro_demo_key.encode(), expected.encode()):
        raise HTTPException(401, "Enter the demo access key to continue.")


app = FastAPI(title="Heuro Operations API", lifespan=lifespan)
frontend_origin = os.getenv("HEURO_FRONTEND_ORIGIN", "").strip().rstrip("/")
if frontend_origin:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[frontend_origin],
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", "X-Heuro-Demo-Key"],
    )


@app.middleware("http")
async def prevent_chat_caching(request: Request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/threads/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/health")
def health():
    return {"status": "ok"}

# Let local graph requests take turns, especially when checking and resuming a review.
graph_lock = Lock()


# The Send button will put the user’s text in this JSON body. The thread ID goes in the URL.
class ChatRequest(BaseModel):
    message: str


# The review button will send the proposal ID and a real true or false value.
class ReviewRequest(BaseModel):
    interrupt_id: str
    approved: StrictBool


# LangGraph uses this thread ID to find the right conversation in PostgreSQL.
def thread_config(thread_id: UUID):
    return {"configurable": {"thread_id": str(thread_id)}}


# Give React one shape to display whether the graph finished or paused.
def chat_response(thread_id: UUID, state, reviews, attachments=()):
    # Map graph messages to the user and assistant bubbles React understands.
    roles = {"human": "user", "ai": "assistant"}
    messages = [
        {"role": roles[message.type], "content": message.text}
        for message in state.get("messages", [])
        if message.type in roles
    ]
    return {
        "thread_id": str(thread_id),
        "messages": messages,
        "attachments": list(attachments),
        # Each waiting proposal gives React the card details and the ID to send back.
        "pending_reviews": [
            {"interrupt_id": review.id, "proposal": review.value} for review in reviews
        ],
    }


def saved_sales_change(previous, result):
    # Only a tool result added during this run can trigger a download.
    prior_ids = {message.id for message in previous.get("sales_history", [])}
    for message in result.get("sales_history", []):
        if (
            not isinstance(message, ToolMessage)
            or message.name != "update_sales_record"
            or message.id in prior_ids
            or message.status == "error"
        ):
            continue
        try:
            payload = json.loads(message.text)
        except ValueError:
            continue
        if isinstance(payload, dict) and payload.get("status") == "updated":
            return True
    return False


# Reload a saved chat and any pending review. This route reads state without running agents.
@app.get("/threads/{thread_id}", dependencies=[Depends(require_demo_key)])
def read_thread(thread_id: UUID):
    with graph_lock:
        saved = app.state.graph.get_state(thread_config(thread_id))
    return chat_response(thread_id, saved.values, saved.interrupts)


# Send one new message. The same thread ID lets the agents see the earlier chat.
@app.post("/threads/{thread_id}/messages", dependencies=[Depends(require_demo_key)])
def send_message(thread_id: UUID, body: ChatRequest):
    graph = app.state.graph
    config = thread_config(thread_id)
    message = body.message.strip()
    if not message or len(message) > 6000:
        raise HTTPException(422, "Write a message between 1 and 6000 characters.")

    with graph_lock:
        # Resolve this thread’s pending review before starting a new request in it.
        if graph.get_state(config).interrupts:
            raise HTTPException(409, "Finish the pending review first.")
        # Run the graph until it produces a reply or a tool pauses for review.
        result = graph.invoke({"messages": [HumanMessage(content=message)]}, config)

    return chat_response(thread_id, result, result.get("__interrupt__", ()))


# Approve or reject one proposal in a separate request, using the same thread ID.
@app.post("/threads/{thread_id}/reviews", dependencies=[Depends(require_demo_key)])
def review_change(thread_id: UUID, body: ReviewRequest):
    graph = app.state.graph
    config = thread_config(thread_id)
    with graph_lock:
        saved = graph.get_state(config)
        review = next((item for item in saved.interrupts if item.id == body.interrupt_id), None)
        if review is None:
            raise HTTPException(409, "This review is no longer pending.")

        # Pass back the original preview so the tool can catch an outdated approval.
        decision = {"approved": body.approved, "before": review.value.get("before")}
        result = graph.invoke(Command(resume={review.id: decision}), config)
        pending = result.get("__interrupt__", ())

        attachments = []
        if not pending and saved_sales_change(saved.values, result):
            attachments.append({
                "filename": "updated-sales-pipeline.csv",
                "content": export_sales_pipeline(),
            })

    return chat_response(thread_id, result, pending, attachments)
