import csv
import json
from pathlib import Path

from langchain_core.tools import tool
from langgraph.types import interrupt

FILES_DIR = Path(__file__).resolve().parents[2] / "files"
WORKING_PIPELINE = FILES_DIR.parent / "runtime" / "sales_pipeline.csv"


@tool
def read_feedback() -> list[dict]:
    """Read all customer feedback records, including IDs, observations, and evidence status."""
    with (FILES_DIR / "feedback.csv").open(encoding="utf-8", newline="") as file:
        return list(csv.DictReader(file))


@tool
def read_usage() -> list[dict]:
    """Read weekly usage records for invited sessions, uploads, reviews, evidence views, and exports."""
    with (FILES_DIR / "usage.csv").open(encoding="utf-8", newline="") as file:
        return list(csv.DictReader(file))


@tool
def read_company_facts() -> str:
    """Read company facts, including delivered features, known limitations, and unverified claims."""
    return (FILES_DIR / "company_facts.md").read_text(encoding="utf-8")


@tool
def calculate_usage_trends() -> dict:
    """Calculate first-to-last-week changes for every usage metric, using CSV row order. Percent change is undefined when the starting value is zero."""
    rows = read_usage.invoke({})
    first, last = rows[0], rows[-1]
    metrics = {}

    for name in first:
        if name == "week":
            continue
        start, end = int(first[name]), int(last[name])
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
    return json.loads((FILES_DIR / "agent_requests.json").read_text(encoding="utf-8"))


@tool
def read_sales_pipeline() -> list[dict]:
    """Read all prospects, including lead IDs, stages, evidence, next actions, and approval requirements. Uses the working copy after approved updates."""
    path = WORKING_PIPELINE if WORKING_PIPELINE.exists() else FILES_DIR / "sales_pipeline.csv"
    with path.open(encoding="utf-8", newline="") as file:
        return list(csv.DictReader(file))


@tool
def update_sales_record(lead_id: str, next_action: str, reason: str, stage: str = "") -> dict:
    """Propose a next-action change and optional stage change for one prospect. Pauses for human approval before saving a local working copy. Does not send messages or record a demo, pilot, or sale as completed without evidence."""
    rows = read_sales_pipeline.invoke({})
    current = next((row for row in rows if row["lead_id"] == lead_id), None)
    if current is None:
        raise ValueError(f"Unknown prospect: {lead_id}")

    proposed = {**current, "next_action": next_action}
    if stage:
        proposed["stage"] = stage

    approved = interrupt({
        "action": "update_sales_record",
        "lead_id": lead_id,
        "reason": reason,
        "required_approval": current["approval"],
        "before": current,
        "after": proposed,
    })
    if approved is not True:
        return {"status": "not_approved", "lead_id": lead_id}

    updated_rows = [proposed if row["lead_id"] == lead_id else row for row in rows]
    WORKING_PIPELINE.parent.mkdir(parents=True, exist_ok=True)
    with WORKING_PIPELINE.open("w", encoding="utf-8", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(updated_rows)

    return {"status": "updated", "record": proposed}
