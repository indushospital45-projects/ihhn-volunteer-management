# Optional AI assistant (future phase)

The core system works fully without any AI service or API key. This document describes how an assistant can
be added later without weakening permissions.

## Goals

Answer questions such as:

- "Who leads the Houston sub-chapter?"
- "Which teams have no tasks assigned this month?"
- "Summarise Europe's activity."
- "Compare the age distribution of USA and Canada."
- "Which tasks are overdue in Australia?"

## Design: tools over the existing data layer

The assistant must **not** generate SQL or read the database directly. Instead, it calls a small set of
read-only "tools", each of which is an existing function in `lib/data/*` that already applies the signed-in
user's scope:

| Tool | Backed by |
|---|---|
| `find_units(query)` | `listChapters`, `listSubChapters` |
| `get_leadership(unit, status)` | `listLeadership` |
| `list_tasks(filters)` | `listTasks` (supports overdue, unassigned, due dates) |
| `age_distribution(level, filters)` | `ageComparison`, `ageSummary` (aggregates only, never dates of birth) |
| `unit_summary(unit)` | `getDashboard` (KPIs, recent activity) |

Implementation outline:

1. Add `app/api/assistant/route.ts` using the existing `route()` wrapper, so it requires a session and passes
   `user` to every tool.
2. Send the user's question and the tool definitions to the model (for example the Anthropic Messages API with
   tool use). Run each tool the model requests with the **current user**, and return the results.
3. Instruct the model to answer only from tool results and to say "I don't have that information" otherwise.
   Show the records it used as links.
4. Gate the feature on an environment variable (for example `AI_ASSISTANT_ENABLED=true` and the provider's
   API key). Hide the UI entry point when it is not set.
5. Log each question (not the answer) in `audit_logs` with `action = 'assistant_query'`.

Because the tools reuse the scoped data layer, a Chapter Lead's assistant can only ever see that chapter's
data, exactly like the rest of the app.
