"""Sales graph and parent approval flow with mocked LLMs and real tools."""

import importlib
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

os.environ["OPENAI_API_KEY"] = "test-not-a-real-key"
os.environ["LANGSMITH_TRACING"] = "false"
os.environ["LANGCHAIN_TRACING_V2"] = "false"

from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langgraph.types import Command

sales = importlib.import_module("heuro_graph.sales_graph")
feedback = importlib.import_module("heuro_graph.feedback_graph")
supervisor = importlib.import_module("heuro_graph.supervisor")
main = importlib.import_module("heuro_graph.main_graph")
tools = importlib.import_module("heuro_graph.tools")


class SalesGraphTests(unittest.TestCase):
    def setUp(self):
        database = patch.dict(os.environ, {"CHECKPOINT_DATABASE_URL": ""})
        database.start()
        self.addCleanup(database.stop)
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.working = Path(self.temp.name) / "sales_pipeline.csv"
        path_patch = patch.object(tools, "WORKING_PIPELINE", self.working)
        path_patch.start()
        self.addCleanup(path_patch.stop)
        self.original = (tools.FILES_DIR / "sales_pipeline.csv").read_bytes()
        self.config = {"configurable": {"thread_id": self.id()}}
        self.combiner = self.mock_model(main, "combine_llm")
        self.combiner.invoke.return_value = AIMessage(content="Combined reply")
        self.router = self.mock_model(supervisor, "supervisor_llm")
        self.planner = self.mock_model(sales, "planner_llm")
        self.worker = self.mock_model(sales, "worker_llm")
        self.router.invoke.return_value = supervisor.SupervisorDecision(next_agents=["sales"])
        self.planner.invoke.return_value = sales.SalesPlan(steps=["Read prospect evidence", "Prepare a draft"])

    def mock_model(self, module, name):
        model_patch = patch.object(module, name)
        model = model_patch.start()
        self.addCleanup(model_patch.stop)
        return model

    def tearDown(self):
        self.assertEqual((tools.FILES_DIR / "sales_pipeline.csv").read_bytes(), self.original)

    def read_calls(self):
        return AIMessage(content="", tool_calls=[
            {"id": "pipeline", "name": "read_sales_pipeline", "args": {}},
            {"id": "requests", "name": "read_agent_requests", "args": {}},
            {"id": "feedback", "name": "read_feedback", "args": {}},
            {"id": "facts", "name": "read_company_facts", "args": {}},
        ])

    def update_call(self):
        return AIMessage(content="", tool_calls=[{
            "id": "update", "name": "update_sales_record",
            "args": {"lead_id": "L-02", "next_action": "Founder to review synthetic-demo outline and follow-up draft", "reason": "Prepare a reviewed response to the requested demo"},
        }])

    def test_draft_only_runs_read_tools_without_interrupt(self):
        draft = "Draft for L-02: Would you like to arrange a synthetic-data demo?\n\n| Status | Value |\n|---|---|\n| Sending | Not sent |"
        self.worker.invoke.side_effect = [self.read_calls(), AIMessage(content=draft)]
        result = main.main_graph.invoke({"messages": [HumanMessage(content="Handle AG-01: prepare a draft only")]}, config=self.config)
        self.assertNotIn("__interrupt__", result)
        self.assertEqual(result["response"]["sales"], {"answer": draft})
        self.assertFalse(self.working.exists())
        replies = [m for m in result["sales_history"] if isinstance(m, ToolMessage)]
        self.assertEqual(len(replies), 4)
        sent = self.worker.invoke.call_args_list[1].args[0]
        self.assertTrue(any(isinstance(m, ToolMessage) for m in sent))
        self.assertEqual(len(result["messages"]), 2)
        self.assertEqual(result["messages"][-1].content, "Combined reply")

    def test_update_pauses_and_resumes_with_parallel_feedback(self):
        self.router.invoke.return_value = supervisor.SupervisorDecision(next_agents=["feedback", "sales"])
        feedback_planner = self.mock_model(feedback, "planner_llm")
        feedback_worker = self.mock_model(feedback, "worker_llm")
        feedback_planner.invoke.return_value = feedback.FeedbackPlan(steps=["Summarize the prior feedback"])
        feedback_worker.invoke.return_value = AIMessage(content="Feedback test summary")
        self.worker.invoke.side_effect = [self.read_calls(), self.update_call(), AIMessage(content="The next action was updated after approval. Follow-up remains unsent.")]
        pending = main.main_graph.invoke({"messages": [HumanMessage(content="Summarize feedback and propose updating L-02's next action")]}, config=self.config)
        self.assertFalse(self.working.exists())
        self.combiner.invoke.assert_not_called()
        preview = pending["__interrupt__"][0].value
        self.assertEqual(preview["before"]["next_action"], "Prepare synthetic demo only")
        self.assertEqual(preview["required_approval"], "founder approval")
        self.assertEqual(self.worker.invoke.call_count, 2)
        result = main.main_graph.invoke(Command(resume=True), config=self.config)
        self.assertEqual(set(result["response"]), {"feedback", "sales"})
        self.assertEqual(result["response"]["feedback"], {"answer": "Feedback test summary"})
        self.assertTrue(self.working.exists())
        self.assertEqual(self.router.invoke.call_count, 1)
        self.assertEqual(self.planner.invoke.call_count, 1)
        self.assertEqual(feedback_worker.invoke.call_count, 1)
        self.assertEqual(self.worker.invoke.call_count, 3)
        self.combiner.invoke.assert_called_once()
        self.assertEqual(result["messages"][-1].content, "Combined reply")
        updated = tools.read_sales_pipeline.invoke({})[1]
        self.assertEqual(updated["next_action"], preview["after"]["next_action"])
        self.assertEqual(updated["stage"], "demo requested")

    def test_rejected_update_returns_to_worker_without_writing(self):
        self.worker.invoke.side_effect = [self.read_calls(), self.update_call(), AIMessage(content="The proposed update was rejected and not saved.")]
        main.main_graph.invoke({"messages": [HumanMessage(content="Propose an updated next action for L-02")]}, config=self.config)
        result = main.main_graph.invoke(Command(resume=False), config=self.config)
        self.assertFalse(self.working.exists())
        replies = [m for m in result["sales_history"] if isinstance(m, ToolMessage) and m.name == "update_sales_record"]
        self.assertEqual(json.loads(replies[0].content)["status"], "not_approved")
        self.assertIn("not saved", result["sales_answer"]["answer"])


if __name__ == "__main__":
    unittest.main()
