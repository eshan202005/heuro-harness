"""Sales tools use local files; approval tests write only to a temporary folder."""

import importlib
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

os.environ["LANGSMITH_TRACING"] = "false"
os.environ["LANGCHAIN_TRACING_V2"] = "false"

from langchain_core.messages import AIMessage
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import StateGraph, MessagesState, START, END
from langgraph.prebuilt import ToolNode
from langgraph.types import Command

module = importlib.import_module("heuro_graph.tools")


class SalesToolsTests(unittest.TestCase):
    def setUp(self):
        database = patch.dict(os.environ, {"CHECKPOINT_DATABASE_URL": ""})
        database.start()
        self.addCleanup(database.stop)
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.working = Path(self.temp.name) / "runtime" / "sales_pipeline.csv"
        self.mock_path = patch.object(module, "WORKING_PIPELINE", self.working)
        self.mock_path.start()
        self.addCleanup(self.mock_path.stop)
        self.original = (module.FILES_DIR / "sales_pipeline.csv").read_bytes()

    def tearDown(self):
        self.assertEqual((module.FILES_DIR / "sales_pipeline.csv").read_bytes(), self.original)

    def approval_graph(self):
        builder = StateGraph(MessagesState)
        builder.add_node("tools", ToolNode([module.update_sales_record]))
        builder.add_edge(START, "tools")
        builder.add_edge("tools", END)
        return builder.compile(checkpointer=InMemorySaver())

    def request(self):
        return {"messages": [AIMessage(content="", tool_calls=[{
            "id": "update-l02", "name": "update_sales_record",
            "args": {"lead_id": "L-02", "next_action": "Prepare synthetic demo for founder review", "reason": "Prospect requested missing-evidence handling"},
        }])]}

    def test_reading_tools_and_saved_task_links(self):
        rows = module.read_sales_pipeline.invoke({})
        self.assertEqual(len(rows), 5)
        self.assertEqual(rows[1]["approval"], "founder approval")
        tasks = module.read_agent_requests.invoke({})
        self.assertIn("No real outreach", tasks["notice"])
        ag01 = next(task for task in tasks["requests"] if task["request_id"] == "AG-01")
        self.assertEqual(ag01["input_records"], ["L-02", "FB-002", "FB-005"])
        self.assertEqual(len(module.read_feedback.invoke({})), 8)
        self.assertIn("No paying customers", module.read_company_facts.invoke({}))

    def test_no_write_before_approval_and_only_one_record_changes(self):
        graph = self.approval_graph()
        config = {"configurable": {"thread_id": "approved-update"}}
        before = module.read_sales_pipeline.invoke({})
        pending = graph.invoke(self.request(), config=config)
        self.assertFalse(self.working.exists())
        preview = pending["__interrupt__"][0].value
        self.assertEqual(preview["required_approval"], "founder approval")
        self.assertEqual(preview["before"], before[1])
        result = graph.invoke(Command(resume=True), config=config)
        self.assertEqual(json.loads(result["messages"][-1].content)["status"], "updated")
        after = module.read_sales_pipeline.invoke({})
        self.assertEqual(after[1]["next_action"], "Prepare synthetic demo for founder review")
        self.assertEqual(after[1]["stage"], before[1]["stage"])
        self.assertEqual(after[1]["evidence"], before[1]["evidence"])
        self.assertEqual([row for row in after if row["lead_id"] != "L-02"], [row for row in before if row["lead_id"] != "L-02"])

    def test_rejection_does_not_create_working_copy(self):
        graph = self.approval_graph()
        config = {"configurable": {"thread_id": "rejected-update"}}
        graph.invoke(self.request(), config=config)
        result = graph.invoke(Command(resume=False), config=config)
        self.assertEqual(json.loads(result["messages"][-1].content)["status"], "not_approved")
        self.assertFalse(self.working.exists())


if __name__ == "__main__":
    unittest.main()
