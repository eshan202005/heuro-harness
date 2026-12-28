# Project preferences

The user wants this prototype kept simple, following Ryujin AI's coding style.

- Use direct, readable code: a module-level LLM, a small structured-output class, and ordinary node functions.
- Build one step at a time. Avoid extra abstractions, configuration layers, and defensive scaffolding.
- Add custom error handling, retries, and other hardening later when the user asks or a concrete failure requires it.
- Keep model names in the relevant Python files and credentials in the root .env loaded with dotenv.
- Keep the agreed graph state and parallel specialist routing; simplicity does not mean removing requested functionality.
- Explain changes in simple English.

- Keep every agent tool in the single `langgraph/heuro_graph/tools.py` file. Import only the needed tools into each agent graph.
