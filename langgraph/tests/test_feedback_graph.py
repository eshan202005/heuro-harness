"""Use mocked LLMs and real local tools; no API calls or tracing."""

import importlib
import json
import os
import unittest
from unittest.mock import patch

os.environ["OPENAI_API_KEY"] = "test-not-a-real-key"
os.environ["LANGSMITH_TRACING"] = "false"
os.environ["LANGCHAIN_TRACING_V2"] = "false"

from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langgraph.graph import StateGraph, START, END
from heuro_graph.state import HeuroState

module = importlib.import_module("heuro_graph.feedback_graph")


class FeedbackGraphTests(unittest.TestCase):
    def test_worker_tool_loop_and_final_answer(self):
        with patch.object(module, "planner_llm") as planner, patch.object(module, "worker_llm") as worker:
            planner.invoke.return_value = module.FeedbackPlan(steps=["Read evidence", "Analyze usage"])
            worker.invoke.side_effect = [
                AIMessage(content="", tool_calls=[
                    {"name": "read_feedback", "args": {}, "id": "feedback-call"},
                    {"name": "calculate_usage_trends", "args": {}, "id": "trends-call"},
                ]),
                AIMessage(content="", tool_calls=[
                    {"name": "read_usage", "args": {}, "id": "usage-call"},
                    {"name": "read_company_facts", "args": {}, "id": "facts-call"},
                ]),
                AIMessage(content="Exports fell from 3 to 1 in W1-W4 (usage.csv)."),
            ]
            result = module.feedback_graph.invoke({
                "messages": [HumanMessage(content="Analyze feedback and usage")],
                "next_agents": ["feedback"],
            })
            self.assertEqual(planner.invoke.call_count, 1)
            self.assertEqual(worker.invoke.call_count, 3)
            # Later worker calls must actually receive the tool replies.
            self.assertTrue(any(isinstance(m, ToolMessage) for m in worker.invoke.call_args_list[1].args[0]))

        replies = {m.tool_call_id: m for m in result["feedback_history"] if isinstance(m, ToolMessage)}
        self.assertEqual(len(json.loads(replies["feedback-call"].content)), 8)
        self.assertEqual(json.loads(replies["trends-call"].content)["metrics"]["report_exports"]["percent_change"], -66.67)
        self.assertEqual(len(json.loads(replies["usage-call"].content)), 4)
        self.assertIn("No paying customers", replies["facts-call"].content)
        self.assertEqual(result["feedback_answer"]["answer"], "Exports fell from 3 to 1 in W1-W4 (usage.csv).")
        self.assertEqual(set(result), {"feedback_plan", "feedback_history", "feedback_answer"})

    def test_parallel_parent_keeps_other_agent_fields_separate(self):
        parent = StateGraph(HeuroState)
        parent.add_node("feedback", module.feedback_graph)
        parent.add_node("sales", lambda _: {"sales_answer": {"answer": "Sales test"}})
        parent.add_edge(START, "feedback")
        parent.add_edge(START, "sales")
        parent.add_edge("feedback", END)
        parent.add_edge("sales", END)
        with patch.object(module, "planner_llm") as planner, patch.object(module, "worker_llm") as worker:
            planner.invoke.return_value = module.FeedbackPlan(steps=["Revise the previous findings"])
            worker.invoke.return_value = AIMessage(content="Shorter feedback summary")
            result = parent.compile().invoke({
                "messages": [HumanMessage(content="Make the previous feedback summary shorter")],
                "next_agents": ["feedback", "sales"],
            })
        self.assertEqual(result["feedback_answer"], {"answer": "Shorter feedback summary"})
        self.assertEqual(result["sales_answer"], {"answer": "Sales test"})
        self.assertEqual(result["next_agents"], ["feedback", "sales"])
        self.assertEqual(len(result["messages"]), 1)


if __name__ == "__main__":
    unittest.main()
