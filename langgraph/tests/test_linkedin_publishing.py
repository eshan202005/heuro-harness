"""Exercise real approval/tool/API flow with mocked LLMs and Buffer; no public posts."""

import importlib
import json
import os
import unittest
from unittest.mock import MagicMock, patch

os.environ["OPENAI_API_KEY"] = "test-not-a-real-key"
os.environ["LANGSMITH_TRACING"] = "false"
os.environ["LANGCHAIN_TRACING_V2"] = "false"

import httpx
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langgraph.types import Command

tools = importlib.import_module("heuro_graph.tools")
marketing = importlib.import_module("heuro_graph.marketing_graph")
supervisor = importlib.import_module("heuro_graph.supervisor")
main = importlib.import_module("heuro_graph.main_graph")


class LinkedInPublishingTests(unittest.TestCase):
    def setUp(self):
        self.start_patch(patch.dict(os.environ, {
            "BUFFER_API_KEY": "test-buffer-key", "BUFFER_ORGANIZATION_ID": "org-test",
            "BUFFER_LINKEDIN_CHANNEL_ID": "linkedin-test", "CHECKPOINT_DATABASE_URL": "mocked-db",
        }))
        self.config = {"configurable": {"thread_id": self.id()}}
        self.text = 'Fictional prototype exercise: a parcel map demonstrated on synthetic data.\nNo real company claims. "Review" this example.'
        self.router = self.start_patch(patch.object(supervisor, "supervisor_llm"))
        self.router.invoke.return_value = supervisor.SupervisorDecision(next_agents=["marketing"])
        self.planner = self.start_patch(patch.object(marketing, "planner_llm"))
        self.planner.invoke.return_value = marketing.MarketingPlan(steps=["Read facts", "Prepare and review the complete LinkedIn post"])
        self.worker = self.start_patch(patch.object(marketing, "worker_llm"))
        self.worker.invoke.side_effect = [
            AIMessage(content="", tool_calls=[{"id": "facts", "name": "read_company_facts", "args": {}}]),
            self.publish_call(),
            AIMessage(content="Publication result received."),
        ]
        self.combiner = self.start_patch(patch.object(main, "combine_llm"))
        self.combiner.invoke.return_value = AIMessage(content="Final reply")
        self.http = self.start_patch(patch.object(tools.httpx, "post", side_effect=self.buffer_response))
        self.receipts = {}
        self.claim = self.start_patch(patch.object(tools, "claim_linkedin_publication", side_effect=self.claim_receipt))
        self.save = self.start_patch(patch.object(tools, "save_linkedin_publication", side_effect=lambda key, result: self.receipts.update({key: result})))
        self.buffer_status = "sending"
        self.failure = None

    def start_patch(self, item):
        value = item.start()
        self.addCleanup(item.stop)
        return value

    def claim_receipt(self, key):
        if key in self.receipts:
            return self.receipts[key]
        self.receipts[key] = {"status": "unknown"}
        return None

    def publish_call(self):
        return AIMessage(content="", tool_calls=[{
            "id": "publish", "name": "publish_linkedin_post",
            "args": {"text": self.text, "reason": "User requested a reviewed fictional prototype post."},
        }])

    def buffer_response(self, url, **kwargs):
        query = kwargs["json"]["query"]
        if "mutation" in query:
            if self.failure == "timeout":
                raise httpx.ReadTimeout("Simulated timeout")
            if self.failure == "rejected":
                data = {"createPost": {"message": "Access denied"}}
            else:
                data = {"createPost": {"post": {"id": "post-test", "text": self.text,
                        "status": self.buffer_status, "externalLink": "https://www.linkedin.com/feed/update/test"}}}
        else:
            data = {"channels": [{"id": "linkedin-test", "name": "Example LinkedIn account",
                    "service": "linkedin", "externalLink": "https://www.linkedin.com/in/example",
                    "isDisconnected": False, "isLocked": False}]}
        response = MagicMock()
        response.is_error = False
        response.json.return_value = {"data": data}
        return response

    def mutations(self):
        return [call for call in self.http.call_args_list if "mutation" in call.kwargs["json"]["query"]]

    def begin(self):
        return main.main_graph.invoke({"messages": [HumanMessage(content="Prepare a fictional prototype post and publish only after my approval.")]}, self.config)

    def resume(self, pending, approved=True, proposal=None):
        review = pending["__interrupt__"][0]
        return main.main_graph.invoke(Command(resume={review.id: {
            "approved": approved, "proposal": proposal if proposal is not None else review.value,
        }}), self.config)

    def publication_result(self, result):
        reply = next(message for message in reversed(result["marketing_history"])
                     if isinstance(message, ToolMessage) and message.name == "publish_linkedin_post")
        return json.loads(reply.content)

    def test_no_publication_before_approval_then_exact_text_is_sent(self):
        pending = self.begin()
        preview = pending["__interrupt__"][0].value
        self.assertEqual(preview["text"], self.text)
        self.assertEqual(preview["destination"]["name"], "Example LinkedIn account")
        self.assertEqual(preview["mode"], "shareNow")
        self.assertFalse(self.mutations())
        self.claim.assert_not_called()
        self.combiner.invoke.assert_not_called()
        result = self.resume(pending)
        sent = self.mutations()[0].kwargs["json"]["variables"]["input"]
        self.assertEqual(sent["text"], preview["text"])
        self.assertEqual(sent["channelId"], preview["destination"]["channel_id"])
        self.assertEqual(sent["mode"], "shareNow")
        self.assertEqual(len(self.mutations()), 1)
        self.assertEqual(self.publication_result(result)["status"], "submitted")
        self.assertIsNone(self.publication_result(result)["post_url"])
        self.assertEqual(result["messages"][-1].content, "Final reply")

    def test_reject_continues_without_publication(self):
        result = self.resume(self.begin(), approved=False)
        self.assertEqual(self.publication_result(result)["status"], "not_approved")
        self.assertFalse(self.mutations())
        self.claim.assert_not_called()
        self.combiner.invoke.assert_called_once()

    def test_changed_approval_preview_is_not_published(self):
        pending = self.begin()
        changed = {**pending["__interrupt__"][0].value, "text": "Different text"}
        result = self.resume(pending, proposal=changed)
        self.assertEqual(self.publication_result(result)["status"], "stale_review")
        self.assertFalse(self.mutations())

    def test_only_sent_status_reports_published_url(self):
        self.buffer_status = "sent"
        result = self.resume(self.begin())
        output = self.publication_result(result)
        self.assertEqual(output["status"], "published")
        self.assertEqual(output["post_url"], "https://www.linkedin.com/feed/update/test")

    def test_duplicate_in_same_thread_returns_receipt_without_resending(self):
        self.resume(self.begin())
        self.worker.invoke.side_effect = [self.publish_call(), AIMessage(content="Existing result returned.")]
        pending = main.main_graph.invoke({"messages": [HumanMessage(content="Publish the same post again after review.")]}, self.config)
        result = self.resume(pending)
        self.assertEqual(len(self.mutations()), 1)
        self.assertEqual(self.publication_result(result)["buffer_post_id"], "post-test")

    def test_timeout_is_unknown_and_not_retried(self):
        self.failure = "timeout"
        result = self.resume(self.begin())
        self.assertEqual(self.publication_result(result)["status"], "unknown")
        self.assertEqual(len(self.mutations()), 1)
        self.assertEqual(next(iter(self.receipts.values()))["status"], "unknown")

    def test_buffer_rejection_is_not_success(self):
        self.failure = "rejected"
        result = self.resume(self.begin())
        self.assertEqual(self.publication_result(result)["status"], "failed")
        self.assertEqual(len(self.mutations()), 1)

    def test_missing_configuration_does_not_pause_or_publish(self):
        with patch.dict(os.environ, {"BUFFER_ORGANIZATION_ID": ""}):
            result = self.begin()
        self.assertNotIn("__interrupt__", result)
        self.assertEqual(self.publication_result(result)["status"], "unavailable")
        self.assertFalse(self.mutations())

    def test_draft_only_can_finish_without_external_requests(self):
        self.worker.invoke.side_effect = [AIMessage(content="Draft only; not sent.")]
        result = main.main_graph.invoke({"messages": [HumanMessage(content="Draft only; do not publish.")]}, self.config)
        self.assertNotIn("__interrupt__", result)
        self.http.assert_not_called()

    def test_config_is_not_an_llm_tool_argument(self):
        self.assertNotIn("config", tools.publish_linkedin_post.tool_call_schema.model_json_schema()["properties"])

    def test_api_review_uses_server_saved_preview(self):
        from fastapi.testclient import TestClient
        api = importlib.import_module("backend.main")
        from uuid import uuid4
        thread = str(uuid4())
        with patch.object(api.app.state, "graph", main.main_graph, create=True):
            client = TestClient(api.app)
            pending = client.post(f"/threads/{thread}/messages", json={"message": "Prepare and publish a fictional exercise post after approval."})
            self.assertEqual(pending.status_code, 200)
            review = pending.json()["pending_reviews"][0]
            self.assertEqual(review["proposal"]["text"], self.text)
            self.assertFalse(self.mutations())
            resumed = client.post(f"/threads/{thread}/reviews", json={"interrupt_id": review["interrupt_id"], "approved": True})
            self.assertEqual(resumed.status_code, 200)
            self.assertEqual(resumed.json()["pending_reviews"], [])
            self.assertEqual(len(self.mutations()), 1)
            self.assertEqual(self.mutations()[0].kwargs["json"]["variables"]["input"]["text"], self.text)


if __name__ == "__main__":
    unittest.main()
