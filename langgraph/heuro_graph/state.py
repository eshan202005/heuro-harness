"""The shared information passed between graph nodes."""

from typing import Annotated, Literal, TypedDict

from langchain_core.messages import BaseMessage
from langgraph.graph.message import add_messages

AgentName = Literal["feedback", "sales", "marketing"]


class HeuroState(TypedDict, total=False):
    messages: Annotated[list[BaseMessage], add_messages]
    next_agents: list[AgentName]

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

    response: dict


class FeedbackOutput(TypedDict):
    # Only return Feedback fields to the parent, avoiding parallel state conflicts.
    feedback_plan: list[str]
    feedback_history: Annotated[list[BaseMessage], add_messages]
    feedback_answer: dict


class SalesOutput(TypedDict):
    sales_plan: list[str]
    sales_history: Annotated[list[BaseMessage], add_messages]
    sales_answer: dict


class MarketingOutput(TypedDict):
    marketing_plan: list[str]
    marketing_history: Annotated[list[BaseMessage], add_messages]
    marketing_answer: dict
