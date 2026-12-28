from contextlib import asynccontextmanager
from threading import Lock
from uuid import UUID

from fastapi import FastAPI, HTTPException
from langchain_core.messages import HumanMessage
from langgraph.types import Command
from pydantic import BaseModel, StrictBool

from heuro_graph.main_graph import open_postgres_graph


# Open the graph once when FastAPI starts. Every request uses this same graph.
@asynccontextmanager
async def lifespan(app: FastAPI):
    with open_postgres_graph() as graph:
        app.state.graph = graph
        # Accept requests while the database connection is open. Shutdown exits the with block.
        yield


app = FastAPI(title="Heuro Operations API", lifespan=lifespan)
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
def chat_response(thread_id: UUID, state, reviews):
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
        # Each waiting proposal gives React the card details and the ID to send back.
        "pending_reviews": [
            {"interrupt_id": review.id, "proposal": review.value} for review in reviews
        ],
    }


# Reload a saved chat and any pending review. This route reads state without running agents.
@app.get("/threads/{thread_id}")
def read_thread(thread_id: UUID):
    with graph_lock:
        saved = app.state.graph.get_state(thread_config(thread_id))
    return chat_response(thread_id, saved.values, saved.interrupts)


# Send one new message. The same thread ID lets the agents see the earlier chat.
@app.post("/threads/{thread_id}/messages")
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
@app.post("/threads/{thread_id}/reviews")
def review_change(thread_id: UUID, body: ReviewRequest):
    graph = app.state.graph
    config = thread_config(thread_id)
    # Send the choice to the specific paused tool call. False skips that change.
    decision = Command(resume={body.interrupt_id: body.approved})

    with graph_lock:
        # Check that the proposal still needs a decision while holding the lock.
        pending = graph.get_state(config).interrupts
        if body.interrupt_id not in {review.id for review in pending}:
            raise HTTPException(409, "This review is no longer pending.")
        # Continue the saved run. Sales can still call other tools or finish the answer.
        result = graph.invoke(decision, config)

    return chat_response(thread_id, result, result.get("__interrupt__", ()))
