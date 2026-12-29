import csv
import json
import os
from pathlib import Path

from langchain_core.tools import tool
from langgraph.types import interrupt

# The supplied fixture data lives in files/. Approved Sales changes go to a working copy in runtime/.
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


@tool
def read_sales_pipeline() -> list[dict]:
    """Read all prospects, including lead IDs, stages, evidence, next actions, and approval requirements. Uses the working copy after approved updates."""
    # Use the saved working copy when one exists. Otherwise, start from the original fixture.
    path = WORKING_PIPELINE if WORKING_PIPELINE.exists() else FILES_DIR / "sales_pipeline.csv"
    with path.open(encoding="utf-8", newline="") as file:
        return list(csv.DictReader(file))


@tool
def update_sales_record(lead_id: str, next_action: str, reason: str, stage: str = "") -> dict:
    """Propose a next-action change and optional stage change for one prospect. Pauses for human approval before saving a local working copy. Does not send messages or record a demo, pilot, or sale as completed without evidence."""
    rows = read_sales_pipeline.invoke({})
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
    if approved is not True:
        return {"status": "not_approved", "lead_id": lead_id}

    # Approval saves only the proposed lead change in the working CSV. Keep the original fixture intact.
    updated_rows = [proposed if row["lead_id"] == lead_id else row for row in rows]
    WORKING_PIPELINE.parent.mkdir(parents=True, exist_ok=True)
    with WORKING_PIPELINE.open("w", encoding="utf-8", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(updated_rows)

    # The Sales worker uses this tool result to tell the user what was actually saved.
    return {"status": "updated", "record": proposed}
