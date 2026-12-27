"""Supervisor contract checks using a mocked model; no API requests."""

import importlib
import os
import unittest
from unittest.mock import patch

os.environ["OPENAI_API_KEY"] = "test-not-a-real-key"
os.environ["LANGSMITH_TRACING"] = "false"
os.environ["LANGCHAIN_TRACING_V2"] = "false"

from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from pydantic import ValidationError

module = importlib.import_module("heuro_graph.supervisor")


class SupervisorTests(unittest.TestCase):
    def test_selected_agents_and_conversation_history(self):
        messages = [HumanMessage(content="Review feedback"),
                    AIMessage(content="Which period?"),
                    HumanMessage(content="All weeks, and draft a follow-up for L02.")]
        with patch.object(module, "supervisor_llm") as model:
            model.invoke.return_value = module.SupervisorDecision(
                next_agents=["feedback", "sales"]
            )
            result = module.supervisor({"messages": messages})
            sent = model.invoke.call_args.args[0]
        self.assertEqual(result, {"next_agents": ["feedback", "sales"]})
        self.assertIsInstance(sent[0], SystemMessage)
        self.assertEqual(sent[1:], messages)

    def test_no_specialist_needed(self):
        with patch.object(module, "supervisor_llm") as model:
            model.invoke.return_value = module.SupervisorDecision(next_agents=[])
            self.assertEqual(module.supervisor({"messages": [HumanMessage(content="Hello")]}),
                             {"next_agents": []})

    def test_unknown_agent_rejected(self):
        with self.assertRaises(ValidationError):
            module.SupervisorDecision(next_agents=["send_email"])


if __name__ == "__main__":
    unittest.main()
