"""Small wiring checks; fake functions only, no real agents/model calls."""

import asyncio
import json
import os

# Test configuration only: no real credentials, model calls, or tracing.
os.environ["OPENAI_API_KEY"] = "test-not-a-real-key"
os.environ["LANGSMITH_TRACING"] = "false"
os.environ["LANGCHAIN_TRACING_V2"] = "false"
import unittest

from langchain_core.messages import AIMessage
from langchain_openai import ChatOpenAI
from langgraph.checkpoint.memory import InMemorySaver
import importlib
from unittest.mock import patch
from heuro_graph import main_graph as graph_module
supervisor_module = importlib.import_module("heuro_graph.supervisor")
feedback_module = importlib.import_module("heuro_graph.feedback_graph")
sales_module = importlib.import_module("heuro_graph.sales_graph")
marketing_module = importlib.import_module("heuro_graph.marketing_graph")


def build_test_graph(supervisor, feedback_graph, sales_graph, marketing_graph, checkpointer=None):
    # Only tests inject fake workers. The application builds its graph directly.
    with (
        patch.object(supervisor_module, "supervisor", supervisor),
        patch.object(feedback_module, "feedback_graph", feedback_graph),
        patch.object(sales_module, "sales_graph", sales_graph),
        patch.object(marketing_module, "marketing_graph", marketing_graph),
    ):
        importlib.reload(graph_module)
        compiled = graph_module.builder.compile(checkpointer=checkpointer)
    importlib.reload(graph_module)
    return compiled


def sales(_):
    return {"sales_answer": {"draft": "Test only"}}


def marketing(_):
    return {"marketing_answer": {"draft": "Test only"}}


class MainGraphTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.combine = self.enterContext(patch.object(ChatOpenAI, "invoke"))
        self.combine.side_effect = lambda _: AIMessage(content="Combined reply")

    async def test_empty_selection_replies_without_calling_the_combining_model(self):
        def unused_agent(_):
            self.fail("No specialists should run")

        graph = build_test_graph(
            supervisor=lambda _: {"next_agents": []},
            feedback_graph=unused_agent, sales_graph=unused_agent, marketing_graph=unused_agent,
        )
        result = await graph.ainvoke({"messages": [{"role": "user", "content": "Hi"}]})
        self.assertEqual(result["response"], {})
        self.assertIsInstance(result["messages"][-1], AIMessage)
        self.combine.assert_not_called()

    async def test_one_agent(self):
        graph = build_test_graph(
            supervisor=lambda _: {"next_agents": ["sales"]},
            feedback_graph=lambda _: self.fail("Feedback should not run"),
            sales_graph=sales,
            marketing_graph=lambda _: self.fail("Marketing should not run"),
        )
        result = await graph.ainvoke({"messages": [{"role": "user", "content": "Draft follow-up"}]})
        self.assertEqual(list(result["response"]), ["sales"])

    async def test_parallel_agents_join_results(self):
        feedback_started, sales_started = asyncio.Event(), asyncio.Event()

        async def feedback(_):
            feedback_started.set()
            await asyncio.wait_for(sales_started.wait(), 2)
            return {"feedback_answer": {"finding": "Test only"}}

        async def parallel_sales(_):
            sales_started.set()
            await asyncio.wait_for(feedback_started.wait(), 2)
            return sales(None)

        graph = build_test_graph(
            supervisor=lambda _: {"next_agents": ["feedback", "sales"]},
            feedback_graph=feedback, sales_graph=parallel_sales,
            marketing_graph=marketing,
        )
        result = await graph.ainvoke({"messages": [{"role": "user", "content": "Analyze and draft"}]})
        self.assertEqual(set(result["response"]), {"feedback", "sales"})
        self.assertEqual(result["feedback_answer"], {"finding": "Test only"})
        self.assertEqual(result["sales_answer"], {"draft": "Test only"})

    async def test_new_request_does_not_reuse_old_results(self):
        graph = build_test_graph(
            supervisor=lambda state: {"next_agents": [state["messages"][-1].content]},
            feedback_graph=lambda _: {"feedback_answer": {"finding": "Test only"}},
            sales_graph=sales, marketing_graph=marketing,
            checkpointer=InMemorySaver(),
        )
        config = {"configurable": {"thread_id": "wiring-check"}}
        await graph.ainvoke({"messages": [{"role": "user", "content": "feedback"}]}, config=config)
        result = await graph.ainvoke({"messages": [{"role": "user", "content": "sales"}]}, config=config)
        self.assertEqual(set(result["response"]), {"sales"})
        self.assertEqual(result["feedback_answer"], {"finding": "Test only"})
        self.assertNotIn("feedback", result["response"])
        self.assertEqual(
            [message.content for message in result["messages"]],
            ["feedback", "Combined reply", "sales", "Combined reply"],
        )
        evidence = self.combine.call_args.args[0][-1].content.split("\n", 1)[1]
        self.assertEqual(json.loads(evidence), {"sales": {"draft": "Test only"}})


if __name__ == "__main__":
    unittest.main()
