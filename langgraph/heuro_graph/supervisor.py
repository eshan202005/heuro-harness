from dotenv import load_dotenv
from langchain_core.messages import SystemMessage
from langchain_openai import ChatOpenAI
from pydantic import BaseModel

from heuro_graph.state import AgentName, HeuroState

load_dotenv()

llm = ChatOpenAI(model="gpt-6-luna", use_responses_api=True, reasoning_effort="none")


class SupervisorDecision(BaseModel):
    next_agents: list[AgentName]


supervisor_llm = llm.with_structured_output(SupervisorDecision)


def supervisor(state: HeuroState):
    messages = [
        SystemMessage(content="""
You are the supervisor of Heuro's business-operations assistant.
Choose the agents needed for the latest user request.
Use conversation history to understand follow-up questions.

Available agents:
- feedback: customer feedback, usage analysis, product priorities, and experiments.
- sales: prospects, pipeline, buyer/pilot hypotheses, and follow-up drafts.
- marketing: positioning, headlines, marketing copy, and supported claims.

Choose one or more agents, each only once. They run in parallel.
Return an empty list if none apply.
Only return the routing decision. Do not answer the question or authorize sending or publishing.
"""),
        *state["messages"],
    ]
    decision = supervisor_llm.invoke(messages)
    return {"next_agents": decision.next_agents}
