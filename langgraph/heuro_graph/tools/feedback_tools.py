import csv
from pathlib import Path

from langchain_core.tools import tool

FILES_DIR = Path(__file__).resolve().parents[3] / "files"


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
