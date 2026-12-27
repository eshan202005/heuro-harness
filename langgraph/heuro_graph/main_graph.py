"""Simple main graph, built directly like Ryujin."""

from pathlib import Path
from dotenv import load_dotenv

# Read keys/settings from the project root, regardless of where Python starts.
load_dotenv(Path(__file__).resolve().parents[2] / ".env")

from langgraph.graph import StateGraph, START, END

from heuro_graph.state import HeuroState
from heuro_graph.supervisor import supervisor
from heuro_graph.nodes import (
    feedback_agent,
    sales_agent,
    marketing_agent,
)


def supervisor_router(state: HeuroState):
    # Returning several names runs those nodes in parallel.
    return list(dict.fromkeys(state["next_agents"])) or ["combine_results"]


def combine_results(state: HeuroState):
    # Later the finalizer LLM will receive these CURRENT selected answers,
    # alongside relevant message history. Older unselected answers stay in
    # checkpointed state but are not presented as fresh results.
    return {
        "response": {
            agent: state.get(f"{agent}_answer")
            for agent in state.get("next_agents", [])
        }
    }


builder = StateGraph(HeuroState)

builder.add_node("supervisor", supervisor)
builder.add_node("feedback", feedback_agent)
builder.add_node("sales", sales_agent)
builder.add_node("marketing", marketing_agent)
builder.add_node("combine_results", combine_results)

builder.add_edge(START, "supervisor")

builder.add_conditional_edges(
    "supervisor",
    supervisor_router,
    {
        "feedback": "feedback",
        "sales": "sales",
        "marketing": "marketing",
        "combine_results": "combine_results",
    },
)

builder.add_edge("feedback", "combine_results")
builder.add_edge("sales", "combine_results")
builder.add_edge("marketing", "combine_results")
builder.add_edge("combine_results", END)

# A persistent checkpointer will be connected here later.
main_graph = builder.compile()
