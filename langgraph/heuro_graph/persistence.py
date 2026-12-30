"""Manage the PostgreSQL connection pool for LangGraph checkpoints."""

import os
from contextlib import contextmanager

from langgraph.checkpoint.postgres import PostgresSaver
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool


@contextmanager
def open_postgres_checkpointer():
    # Read the checkpoint database address from the environment.
    database_url = os.getenv("CHECKPOINT_DATABASE_URL")
    if not database_url:
        raise RuntimeError("Set CHECKPOINT_DATABASE_URL in the root .env before starting the API.")

    # Check each connection before lending it to LangGraph so a dropped connection is replaced.
    with ConnectionPool(
        database_url,
        kwargs={"autocommit": True, "prepare_threshold": 0, "row_factory": dict_row},
        min_size=1,
        max_size=4,
        check=ConnectionPool.check_connection,
        open=False,
    ) as pool:
        checkpointer = PostgresSaver(pool)
        # Create or update the tables where LangGraph saves thread state.
        checkpointer.setup()
        with pool.connection() as conn:
            # Approved Sales values live beside the checkpoints in their own table.
            conn.execute('''
                CREATE TABLE IF NOT EXISTS heuro_sales_updates (
                    lead_id TEXT PRIMARY KEY,
                    next_action TEXT NOT NULL,
                    stage TEXT NOT NULL
                )
            ''')
            # Publishing receipts prevent replaying an external post after a graph restart.
            conn.execute('''
                CREATE TABLE IF NOT EXISTS heuro_linkedin_publications (
                    publication_id TEXT PRIMARY KEY,
                    result JSONB NOT NULL
                )
            ''')

        yield checkpointer
