import csv
import hashlib
import json
import os
from io import StringIO
from pathlib import Path

import httpx
import psycopg
from psycopg.types.json import Jsonb
from langchain_core.runnables import RunnableConfig

from langchain_core.tools import tool
from langgraph.types import interrupt

# The original fixture stays in files/. Local runs without PostgreSQL can use a working CSV.
FILES_DIR = Path(__file__).resolve().parents[2] / "files"
WORKING_PIPELINE = Path(
    os.getenv("HEURO_SALES_PATH") or FILES_DIR.parent / "runtime" / "sales_pipeline.csv"
)


# The decorator makes a Python function available to agents as a tool.
@tool
def read_feedback() -> list[dict]:
    """Read all customer feedback records, including IDs, observations, and evidence status."""
    # CSV headers become keys, so the agent gets one dictionary per feedback row.
    with (FILES_DIR / "feedback.csv").open(encoding="utf-8", newline="") as file:
        return list(csv.DictReader(file))


@tool
def read_usage() -> list[dict]:
    """Read weekly usage records for invited sessions, uploads, reviews, evidence views, and exports."""
    # Read the weekly counts in file order. The trends tool uses this same reader.
    with (FILES_DIR / "usage.csv").open(encoding="utf-8", newline="") as file:
        return list(csv.DictReader(file))


@tool
def read_company_facts() -> str:
    """Read company facts, including delivered features, known limitations, and unverified claims."""
    # Give agents the source text for delivered features, limitations, and supported claims.
    return (FILES_DIR / "company_facts.md").read_text(encoding="utf-8")


@tool
def calculate_usage_trends() -> dict:
    """Calculate first-to-last-week changes for every usage metric, using CSV row order. Percent change is undefined when the starting value is zero."""
    # Reuse the usage reader and compare the first and last rows from the fixture.
    rows = read_usage.invoke({})
    first, last = rows[0], rows[-1]
    metrics = {}

    for name in first:
        if name == "week":
            continue
        start, end = int(first[name]), int(last[name])
        # Return both the count difference and percent change. A starting value of zero has no percentage.
        metrics[name] = {
            "start": start,
            "end": end,
            "change": end - start,
            "percent_change": round((end - start) / start * 100, 2) if start else None,
        }

    return {
        "source": "usage.csv",
        "from_week": first["week"],
        "to_week": last["week"],
        "metrics": metrics,
    }


@tool
def read_agent_requests() -> dict:
    """Read saved task descriptions, linked record IDs, and the notice about permitted actions. Task descriptions do not grant approval to send or publish."""
    # Load the task map. It links an ID like AG-01 to the records useful for that task.
    return json.loads((FILES_DIR / "agent_requests.json").read_text(encoding="utf-8"))


def sales_rows() -> list[dict]:
    database_url = os.getenv("CHECKPOINT_DATABASE_URL")
    path = FILES_DIR / "sales_pipeline.csv"
    if not database_url and WORKING_PIPELINE.exists():
        path = WORKING_PIPELINE
    with path.open(encoding="utf-8", newline="") as file:
        rows = list(csv.DictReader(file))

    if database_url:
        # Every chat gets the same current pipeline by applying saved changes to the fixture.
        with psycopg.connect(database_url) as conn:
            saved = conn.execute("SELECT lead_id, next_action, stage FROM heuro_sales_updates")
            changes = {lead: (action, stage) for lead, action, stage in saved}
        for row in rows:
            if row["lead_id"] in changes:
                row["next_action"], row["stage"] = changes[row["lead_id"]]
    return rows


def export_sales_pipeline() -> str:
    rows = sales_rows()
    file = StringIO(newline="")
    writer = csv.DictWriter(file, fieldnames=list(rows[0]))
    writer.writeheader()
    writer.writerows(rows)
    return file.getvalue()


@tool
def read_sales_pipeline() -> list[dict]:
    """Read the current prospects with lead IDs, stages, evidence, next actions, and approval requirements."""
    return sales_rows()


@tool
def update_sales_record(lead_id: str, next_action: str, reason: str, stage: str = "") -> dict:
    """Propose a next-action change and optional stage change for one prospect. Pauses for human approval before saving the change. Does not send messages or record a demo, pilot, or sale as completed without evidence."""
    rows = sales_rows()
    # Find the one lead the worker wants to change.
    current = next((row for row in rows if row["lead_id"] == lead_id), None)
    if current is None:
        raise ValueError(f"Unknown prospect: {lead_id}")

    # Build a preview in memory. The Sales file has not changed at this point.
    proposed = {**current, "next_action": next_action}
    if stage:
        proposed["stage"] = stage

    # Pause and save the graph’s progress. The API sends these details to React for the review card.
    approved = interrupt({
        "action": "update_sales_record",
        "lead_id": lead_id,
        "reason": reason,
        "required_approval": current["approval"],
        "before": current,
        "after": proposed,
    })
    # On resume, interrupt gives us the human’s choice. Reject returns to Sales without writing.
    choice = approved if isinstance(approved, dict) else {"approved": approved}
    if choice["approved"] is not True:
        return {"status": "not_approved", "lead_id": lead_id}

    # An older approval card must not overwrite a newer change to the same lead.
    reviewed = choice.get("before") or current
    stale = {"status": "stale_review", "lead_id": lead_id}
    if reviewed != current:
        return stale

    database_url = os.getenv("CHECKPOINT_DATABASE_URL")
    if database_url:
        with psycopg.connect(database_url) as conn:
            # Serialize writes to this lead until the transaction commits.
            conn.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", ("heuro-sales:" + lead_id,))
            saved = conn.execute(
                "SELECT next_action, stage FROM heuro_sales_updates WHERE lead_id = %s",
                (lead_id,),
            ).fetchone()
            if saved is not None and saved != (reviewed["next_action"], reviewed["stage"]):
                return stale
            conn.execute("""
                INSERT INTO heuro_sales_updates (lead_id, next_action, stage)
                VALUES (%s, %s, %s)
                ON CONFLICT (lead_id) DO UPDATE
                SET next_action = EXCLUDED.next_action, stage = EXCLUDED.stage
            """, (lead_id, proposed["next_action"], proposed["stage"]))
        return {"status": "updated", "record": proposed}

    # Standalone runs without PostgreSQL keep their local working CSV.
    updated_rows = [proposed if row["lead_id"] == lead_id else row for row in rows]
    WORKING_PIPELINE.parent.mkdir(parents=True, exist_ok=True)
    with WORKING_PIPELINE.open("w", encoding="utf-8", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(updated_rows)

    # The Sales worker uses this tool result to tell the user what was actually saved.
    return {"status": "updated", "record": proposed}


# Buffer uses one GraphQL endpoint. This helper never prints the API key.
def buffer_request(query: str, variables: dict | None = None) -> dict:
    key = os.getenv("BUFFER_API_KEY", "").strip()
    if not key:
        raise RuntimeError("Set BUFFER_API_KEY in the backend environment.")
    response = httpx.post(
        "https://api.buffer.com",
        headers={"Authorization": f"Bearer {key}"},
        json={"query": query, "variables": variables or {}},
        timeout=30,
    )
    if response.is_error:
        raise RuntimeError(f"Buffer returned HTTP {response.status_code}; check your connection and API permissions.")
    payload = response.json()
    if payload.get("errors"):
        raise RuntimeError("Buffer rejected the API request; check API permissions and request fields.")
    if not isinstance(payload.get("data"), dict):
        raise RuntimeError("Buffer returned an unexpected response.")
    return payload["data"]


def linkedin_destination() -> dict:
    organization = os.getenv("BUFFER_ORGANIZATION_ID", "").strip()
    channel_id = os.getenv("BUFFER_LINKEDIN_CHANNEL_ID", "").strip()
    if not organization or not channel_id:
        raise RuntimeError("Set BUFFER_ORGANIZATION_ID and BUFFER_LINKEDIN_CHANNEL_ID in the backend environment.")
    # JSON encoding safely quotes the configured organization ID inside the query.
    data = buffer_request("query { channels(input: { organizationId: " + json.dumps(organization) + " }) { id name service externalLink isDisconnected isLocked } }")
    channel = next((item for item in data.get("channels", []) if item["id"] == channel_id), None)
    if not channel or channel["service"].lower() != "linkedin":
        raise RuntimeError("The configured Buffer channel is not an accessible LinkedIn destination.")
    if channel["isDisconnected"] or channel["isLocked"]:
        raise RuntimeError("Reconnect or unlock the LinkedIn channel in Buffer before publishing.")
    return {"channel_id": channel["id"], "name": channel["name"], "profile_url": channel.get("externalLink"), "service": "linkedin"}


@tool
def read_linkedin_destination() -> dict:
    """Check the single configured LinkedIn publishing destination through Buffer. Read-only; does not publish."""
    try:
        return {"status": "connected", **linkedin_destination()}
    except (RuntimeError, httpx.HTTPError, ValueError) as exc:
        return {"status": "unavailable", "message": str(exc) if isinstance(exc, RuntimeError) else "Could not verify the Buffer connection."}


# Save a receipt before sending. A resumed/retried graph must not publish twice.
def claim_linkedin_publication(publication_id: str) -> dict | None:
    with psycopg.connect(os.environ["CHECKPOINT_DATABASE_URL"]) as conn:
        inserted = conn.execute(
            "INSERT INTO heuro_linkedin_publications (publication_id, result) VALUES (%s, %s) ON CONFLICT DO NOTHING RETURNING publication_id",
            (publication_id, Jsonb({"status": "unknown", "message": "A publication attempt already started. Check Buffer before trying again; it will not be sent twice automatically."})),
        ).fetchone()
        if inserted:
            return None
        return conn.execute("SELECT result FROM heuro_linkedin_publications WHERE publication_id = %s", (publication_id,)).fetchone()[0]


def save_linkedin_publication(publication_id: str, result: dict):
    with psycopg.connect(os.environ["CHECKPOINT_DATABASE_URL"]) as conn:
        conn.execute("UPDATE heuro_linkedin_publications SET result = %s WHERE publication_id = %s", (Jsonb(result), publication_id))


@tool
def publish_linkedin_post(text: str, reason: str, config: RunnableConfig) -> dict:
    """Submit one complete text-only post to the configured LinkedIn account through Buffer, ONLY after human approval. Use only when the user requests publication. The exact post and destination appear in the approval card. Draft-only requests must not call this tool."""
    if not text.strip() or len(text) > 3000:
        return {"status": "invalid_draft", "message": "Provide a complete post between 1 and 3000 characters."}
    thread_id = config.get("configurable", {}).get("thread_id")
    if not thread_id or not os.getenv("CHECKPOINT_DATABASE_URL"):
        return {"status": "unavailable", "message": "Publishing requires a checkpointed chat with CHECKPOINT_DATABASE_URL configured."}
    try:
        destination = linkedin_destination()
    except (RuntimeError, httpx.HTTPError, ValueError) as exc:
        return {"status": "unavailable", "message": str(exc) if isinstance(exc, RuntimeError) else "Could not verify the Buffer connection."}

    proposal = {
        "action": "publish_linkedin_post", "reason": reason,
        "required_approval": "Review the exact text and destination. Approval requests immediate public publication.",
        "destination": destination, "text": text, "mode": "shareNow",
    }
    # No publishing API mutation has happened. React displays this complete draft.
    choice = interrupt(proposal)
    if not isinstance(choice, dict) or choice.get("approved") is not True:
        return {"status": "not_approved", "message": "Post not submitted; publication was rejected."}
    # FastAPI returns the original checkpointed preview, not new browser-supplied text.
    if choice.get("proposal") != proposal:
        return {"status": "stale_review", "message": "The draft or destination changed. Request a fresh approval; nothing was submitted."}

    publication_id = hashlib.sha256(json.dumps([str(thread_id), destination["channel_id"], text], ensure_ascii=False).encode()).hexdigest()
    prior = claim_linkedin_publication(publication_id)
    if prior is not None:
        return prior
    try:
        data = buffer_request(
            """mutation PublishLinkedIn($input: CreatePostInput!) {
              createPost(input: $input) {
                ... on PostActionSuccess { post { id text status externalLink } }
                ... on MutationError { message }
              }
            }""",
            {"input": {"text": text, "channelId": destination["channel_id"],
                       "schedulingType": "automatic", "mode": "shareNow",
                       "assets": [], "needsApproval": False, "saveToDraft": False,
                       "aiAssisted": True}},
        )
        outcome = data.get("createPost") or {}
        post = outcome.get("post")
        if not post:
            result = {"status": "failed", "message": "Buffer did not accept the post. Check the Buffer account and permissions before requesting a new review."}
        else:
            # Creation may start asynchronous delivery. Only 'sent' confirms publication.
            status = "published" if post["status"] == "sent" else "failed" if post["status"] == "error" else "submitted"
            result = {"status": status, "buffer_post_id": post["id"],
                      "buffer_status": post["status"], "text": text, "destination": destination,
                      "post_url": post.get("externalLink") if status == "published" else None}
    except (RuntimeError, httpx.HTTPError, ValueError, KeyError):
        # A timeout can happen after Buffer accepted the post. Never retry automatically.
        result = {"status": "unknown", "message": "Publication could not be confirmed. Check Buffer and LinkedIn before another attempt; no automatic retry was made."}
    save_linkedin_publication(publication_id, result)
    return result
