"""The shared information passed between graph nodes."""

from typing import Annotated, Literal, TypedDict

from langchain_core.messages import BaseMessage
from langgraph.graph.message import add_messages

AgentName = Literal["feedback", "sales", "marketing"]


class HeuroState(TypedDict, total=False):
    messages: Annotated[list[BaseMessage], add_messages]
    next_agents: list[AgentName]

    # Each parallel agent writes to its own field.
    feedback_answer: dict | None
    sales_answer: dict | None
    marketing_answer: dict | None

    response: dict
