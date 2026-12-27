"""Connection points only. Implement one real agent at a time.

These intentionally stop with a clear error. They do not invent results or
pretend to be LLM agents. We'll replace them with the real subgraphs next.
"""

from heuro_graph.state import HeuroState


def supervisor(state: HeuroState):
    raise NotImplementedError("Next step: implement the supervisor LLM.")


def feedback_agent(state: HeuroState):
    raise NotImplementedError("Feedback tools and subgraph are not built yet.")


def sales_agent(state: HeuroState):
    raise NotImplementedError("Sales tools and subgraph are not built yet.")


def marketing_agent(state: HeuroState):
    raise NotImplementedError("Marketing tools and subgraph are not built yet.")
