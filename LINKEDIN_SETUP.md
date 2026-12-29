# LinkedIn publishing through Buffer

The Marketing worker uses its existing ToolNode. It reads company facts, prepares a complete post, and calls `publish_linkedin_post`. The tool pauses before publication. React shows the exact plain-text post and the connected LinkedIn destination. Approve submits that text to Buffer with `shareNow`; Reject submits nothing. The worker reads the result before the specialist finalizer and the main combining node finish the reply.

Draft-only requests never need the publishing tool. To edit a pending post, reject it and ask for a revision; the revised post needs a new approval.

## Connect one account

1. Create a Buffer account and connect the LinkedIn profile or page you control.
2. In Buffer's API settings, create an API key with access to read channels and create posts. Keep it in the backend only.
3. Open the [Buffer API Explorer](https://developers.buffer.com/explorer.html). Run this read-only query to get your organization ID:

```graphql
query {
  account { organizations { id name } }
}
```

4. Find your connected LinkedIn channel using that organization ID:

```graphql
query {
  channels(input: { organizationId: "YOUR_ORGANIZATION_ID" }) {
    id name service externalLink
  }
}
```

5. Set these in the root `.env` for local development and Render environment for deployment:

```dotenv
BUFFER_API_KEY=
BUFFER_ORGANIZATION_ID=
BUFFER_LINKEDIN_CHANNEL_ID=
```

Keep the existing `CHECKPOINT_DATABASE_URL`. Restart the backend after changing settings. Startup creates `heuro_linkedin_publications` beside the existing checkpoint and Sales tables. No frontend secrets are needed. The agent can publish only to the configured channel; it verifies the destination using Buffer rather than trusting a model-generated account name.

## Try it

First: **Draft a LinkedIn post about this fictional Heuro prototype. Do not publish.**

Then: **Prepare that draft for LinkedIn publication and show it for my approval. Clearly identify it as a fictional exercise, not real Heuro company claims.**

Check the full text and destination on the approval card. Reject for a safe first test. A later approval will request a real public post; it is not a simulation.

## Results and duplicate protection

- `published`: Buffer returned `sent`. Show the actual LinkedIn URL if returned; never invent one.
- `submitted`: Buffer created the post, but delivery is not yet confirmed. Keep the Buffer post ID and check the Buffer dashboard for delivery; this version does not poll delivery automatically.
- `not_approved`: Nothing was submitted.
- `unavailable` or `stale_review`: Resolve the configuration or request a fresh approval. Nothing was submitted.
- `failed`: Buffer rejected creation or reported a publishing error.
- `unknown`: Delivery could not be confirmed, for example after a timeout. Check Buffer and LinkedIn before another attempt.

A PostgreSQL receipt is committed before the external mutation. Retrying the same text to the same destination in the same thread returns that receipt without submitting again. A crash between recording the attempt and receiving the result deliberately leaves `unknown`; there is no automatic retry that could create duplicate public posts. This is not provider-side exactly-once delivery. Separate chats have separate receipts, so check the destination before deliberately repeating a post in a new chat.

## Code locations

- `langgraph/heuro_graph/tools.py`: destination lookup, approval, synchronous Buffer request, and publication receipts.
- `langgraph/heuro_graph/marketing_graph.py`: tools bound to the worker and publication instructions.
- `langgraph/heuro_graph/persistence.py`: receipt table setup.
- `backend/main.py`: resumes the tool with the original checkpointed approval preview.
- `frontend/src/components/ReviewCard.jsx`: full post preview and approval buttons.

Reference: [Buffer post input](https://developers.buffer.com/types/CreatePostInput.html), [sharing modes](https://developers.buffer.com/types/ShareMode.html), and [publication status](https://developers.buffer.com/types/PostStatus.html).

Automated tests mock Buffer and the LLM; they do not publish real posts. Live publishing requires connected credentials and a human-approved test.
