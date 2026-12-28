"""Marketing integration uses mocked models and real read-only fixture tools."""

import importlib
import json
import os
import unittest
from unittest.mock import patch

os.environ["OPENAI_API_KEY"] = "test-not-a-real-key"
os.environ["LANGSMITH_TRACING"] = "false"
os.environ["LANGCHAIN_TRACING_V2"] = "false"

from langchain_core.messages import AIMessage, HumanMessage, ToolMessage

marketing = importlib.import_module("heuro_graph.marketing_graph")
feedback = importlib.import_module("heuro_graph.feedback_graph")
sales = importlib.import_module("heuro_graph.sales_graph")
supervisor = importlib.import_module("heuro_graph.supervisor")
main = importlib.import_module("heuro_graph.main_graph")


class MarketingGraphTests(unittest.TestCase):
    def setUp(self):
        self.config = {"configurable": {"thread_id": self.id()}}
        self.combiner = self.mock_model(main, "combine_llm")
        self.combiner.invoke.return_value = AIMessage(content="Combined reply")
        self.router = self.mock_model(supervisor, "supervisor_llm")
        self.planner = self.mock_model(marketing, "planner_llm")
        self.worker = self.mock_model(marketing, "worker_llm")
        self.router.invoke.return_value = supervisor.SupervisorDecision(next_agents=["marketing"])
        self.planner.invoke.return_value = marketing.MarketingPlan(steps=["Read AG-02 and its supporting records", "Draft a supported claim"])

    def mock_model(self, module, name):
        model_patch = patch.object(module, name)
        model = model_patch.start()
        self.addCleanup(model_patch.stop)
        return model

    def test_ag02_reads_actual_task_feedback_and_company_facts(self):
        draft = "Draft for review.\n\n| Claim | Support | Limitation |\n|---|---|---|\n| Synthetic parcel-map demo | company_facts.md, 2026-12-04 | Synthetic data only |"
        self.worker.invoke.side_effect = [
            AIMessage(content="", tool_calls=[{"id": "task", "name": "read_agent_requests", "args": {}}]),
            AIMessage(content="", tool_calls=[
                {"id": "feedback", "name": "read_feedback", "args": {}},
                {"id": "facts", "name": "read_company_facts", "args": {}},
            ]),
            AIMessage(content=draft),
        ]
        result = main.main_graph.invoke({"messages": [HumanMessage(content="Handle AG-02; prepare a draft only")]}, config=self.config)
        self.assertNotIn("__interrupt__", result)
        self.assertEqual(result["response"], {"marketing": {"answer": draft}})
        replies = {m.tool_call_id: m for m in result["marketing_history"] if isinstance(m, ToolMessage)}
        ag02 = next(task for task in json.loads(replies["task"].content)["requests"] if task["request_id"] == "AG-02")
        self.assertEqual(ag02["input_records"], ["FB-001", "FB-005", "FB-006"])
        self.assertEqual(len(json.loads(replies["feedback"].content)), 8)
        self.assertIn("No paying customers", replies["facts"].content)
        self.assertEqual(self.worker.invoke.call_count, 3)
        self.assertTrue(any(isinstance(m, ToolMessage) for m in self.worker.invoke.call_args_list[2].args[0]))
        self.assertEqual(len(result["messages"]), 2)
        self.assertEqual(result["messages"][-1].content, "Combined reply")

    def test_all_three_agents_keep_separate_answers(self):
        self.router.invoke.return_value = supervisor.SupervisorDecision(next_agents=["feedback", "sales", "marketing"])
        feedback_planner = self.mock_model(feedback, "planner_llm")
        feedback_worker = self.mock_model(feedback, "worker_llm")
        sales_planner = self.mock_model(sales, "planner_llm")
        sales_worker = self.mock_model(sales, "worker_llm")
        feedback_planner.invoke.return_value = feedback.FeedbackPlan(steps=["Summarize feedback"])
        feedback_worker.invoke.return_value = AIMessage(content="Feedback findings")
        sales_planner.invoke.return_value = sales.SalesPlan(steps=["Prepare sales draft"])
        sales_worker.invoke.return_value = AIMessage(content="Sales draft")
        self.worker.invoke.return_value = AIMessage(content="Marketing draft")
        result = main.main_graph.invoke({"messages": [HumanMessage(content="Summarize feedback, draft a sales follow-up, and prepare marketing copy")]}, config=self.config)
        self.assertEqual(result["response"], {
            "feedback": {"answer": "Feedback findings"},
            "sales": {"answer": "Sales draft"},
            "marketing": {"answer": "Marketing draft"},
        })
        self.combiner.invoke.assert_called_once()
        evidence = self.combiner.invoke.call_args.args[0][-1].content.split("\n", 1)[1]
        self.assertEqual(json.loads(evidence), result["response"])
        self.assertEqual(result["marketing_history"][-1].content, "Marketing draft")
        self.assertEqual(result["sales_history"][-1].content, "Sales draft")
        self.assertEqual(result["feedback_history"][-1].content, "Feedback findings")
        self.assertEqual(len(result["messages"]), 2)
        self.assertEqual(result["messages"][-1].content, "Combined reply")

    def test_followup_receives_prior_marketing_history(self):
        self.worker.invoke.side_effect = [AIMessage(content="First draft headline"), AIMessage(content="Shorter headline")]
        main.main_graph.invoke({"messages": [HumanMessage(content="Draft a headline")]}, config=self.config)
        result = main.main_graph.invoke({"messages": [HumanMessage(content="Make that headline shorter")]}, config=self.config)
        sent = self.worker.invoke.call_args_list[1].args[0]
        self.assertTrue(any(isinstance(m, AIMessage) and m.content == "First draft headline" for m in sent))
        self.assertEqual(result["marketing_answer"], {"answer": "Shorter headline"})
        self.assertEqual(len(result["marketing_history"]), 2)
        self.assertEqual(len(result["messages"]), 4)


if __name__ == "__main__":
    unittest.main()
