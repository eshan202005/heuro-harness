"""Manage the PostgreSQL connection for LangGraph checkpoints."""

import os
from contextlib import contextmanager

from langgraph.checkpoint.postgres import PostgresSaver


@contextmanager
def open_postgres_checkpointer():
    # Read the checkpoint database address from the environment.
    database_url = os.getenv("CHECKPOINT_DATABASE_URL")
    if not database_url:
        raise RuntimeError("Set CHECKPOINT_DATABASE_URL in the root .env before starting the API.")

    with PostgresSaver.from_conn_string(database_url) as checkpointer:
        # Create or update the tables where LangGraph saves thread state.
        checkpointer.setup()
        # Approved Sales values live beside the checkpoints in their own table.
        checkpointer.conn.execute('''
            CREATE TABLE IF NOT EXISTS heuro_sales_updates (
                lead_id TEXT PRIMARY KEY,
                next_action TEXT NOT NULL,
                stage TEXT NOT NULL
            )
        ''')
        # Publishing receipts prevent replaying an external post after a graph restart.
        checkpointer.conn.execute('''
            CREATE TABLE IF NOT EXISTS heuro_linkedin_publications (
                publication_id TEXT PRIMARY KEY,
                result JSONB NOT NULL
            )
        ''')
        # Keep the connection open while the API uses it. The with block closes it afterward.
        yield checkpointer
