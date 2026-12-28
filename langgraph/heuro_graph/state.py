"""The shared information passed between graph nodes."""

from typing import Annotated, Literal, TypedDict

from langchain_core.messages import BaseMessage
from langgraph.graph.message import add_messages

# These are the specialist names the supervisor can choose.
AgentName = Literal["feedback", "sales", "marketing"]


class HeuroState(TypedDict, total=False):
    # User and assistant chat messages. add_messages keeps the earlier turns when a new one is added.
    messages: Annotated[list[BaseMessage], add_messages]
    # The supervisor fills this in for the current request.
    next_agents: list[AgentName]

    # Each specialist keeps a short plan and its own worker messages, tool calls, and tool results.
    feedback_plan: list[str]
    feedback_history: Annotated[list[BaseMessage], add_messages]

    sales_plan: list[str]
    sales_history: Annotated[list[BaseMessage], add_messages]

    marketing_plan: list[str]
    marketing_history: Annotated[list[BaseMessage], add_messages]

    # Each parallel agent writes to its own field.
    feedback_answer: dict | None
    sales_answer: dict | None
    marketing_answer: dict | None

    # Answers from the specialists chosen for the current request, grouped by agent name.
    response: dict


class FeedbackOutput(TypedDict):
    # Only return Feedback fields to the parent, avoiding parallel state conflicts.
    feedback_plan: list[str]
    feedback_history: Annotated[list[BaseMessage], add_messages]
    feedback_answer: dict


# Return the Sales fields to the parent graph so this branch can run alongside the others.
class SalesOutput(TypedDict):
    sales_plan: list[str]
    sales_history: Annotated[list[BaseMessage], add_messages]
    sales_answer: dict


# Return the Marketing fields to the parent graph so this branch can run alongside the others.
class MarketingOutput(TypedDict):
    marketing_plan: list[str]
    marketing_history: Annotated[list[BaseMessage], add_messages]
    marketing_answer: dict
