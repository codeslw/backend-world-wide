# The AI assistant of the website

The chat in the corner of the site. `src/assistant` here, `components/assistant` and
`lib/assistant` in the website.

```
browser ──POST /assistant/messages──▶ AssistantService ──▶ Claude (Messages API, streaming)
        ◀─server-sent events─────────        ▲ │ tool calls
                                             │ ▼
                                       AssistantKnowledge ──▶ catalog, matching, scholarships, countries
```

It is not trained on our data. For every question Claude calls tools
([tools.ts](../src/assistant/tools.ts)) that read the live catalog, so a change in the
admin panel shows up within ten minutes (the matching catalog is cached that long).
The tools read only what the site shows to everybody. Applications, documents, chats and
other people's accounts cannot be reached from here.

"What do you suggest?" ends in `recommend_universities`: the same matching as the quick
form ([visitors-and-matching.md](visitors-and-matching.md)), so the percentages in the
chat and on the site agree.

## Switching it on

| Variable                    |                                                                                                                |
| --------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `ANTHROPIC_API_KEY`         | A key from the Claude Console. Without it the site hides the chat.                                             |
| `ASSISTANT_ENABLED`         | `false` switches it off. `true` switches it on without a key, for a developer signed in with `ant auth login`. |
| `ASSISTANT_MODEL`           | `claude-haiku-5-5` by default. `claude-sonnet-5-6` and `claude-opus-5-6` cost about 20 and 40 times as much.   |
| `ASSISTANT_EFFORT`          | `medium` by default; `low` is faster and cheaper.                                                              |
| `ASSISTANT_DAILY_QUESTIONS` | Most questions a day for the whole site, 500 by default.                                                       |

In production the key is the GitHub secret `ANTHROPIC_API_KEY`, the rest are repository
variables. They reach the server with the next deploy.

Locally: `ant auth login   # or set ANTHROPIC_API_KEY, ant CLI:
https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart`

## Cards and buttons

The model writes marks, the website draws them ([prompt.ts](../src/assistant/prompt.ts)):
`[[university:<id>]]`, `[[program:<id>]]`, `[[scholarship:<id>]]`, `[[one: A | B]]`,
`[[many: A | B]]`, `[[consultation]]`. Name, logo, price and link of a card come from the
database. A mark with an id that no tool returned shows nothing.

## Endpoints

- `GET /assistant` – `{enabled}`
- `POST /assistant/messages` – `{conversationId?, message, page?, answers?}`; answers with
  the events of `AssistantEvent` in [types.ts](../src/assistant/types.ts). Before the
  stream: 404 unknown conversation, 409 still answering, 429 too fast, 503 switched off.
- `GET`, `DELETE /assistant/conversations/:id`
- For administrators, behind the page "AI assistant" of the admin panel
  ([report.controller.ts](../src/assistant/report.controller.ts)):
  `GET /assistant/admin/status`, `/statistics?from&to`, `/conversations`,
  `/conversations/:id`, `/questions`. Days are days in Tashkent.

## Costs and limits

20 questions a minute per address, 40 per conversation, 2000 characters each, and the
daily limit. `assistant_days` has the questions and tokens of every day:

```sql
SELECT day, questions,
       round(("inputTokens" * 0.1 + "cacheWriteTokens" * 0.125 + "cacheReadTokens" * 0.01
              + "outputTokens" * 0.5) / 1e6, 4) AS usd  -- Haiku 5.5
FROM assistant_days ORDER BY day DESC LIMIT 30;
```

## What is kept

`assistant_conversations`: `messages` is what Claude needs to go on, `transcript` what the
visitor saw. No name, account or address is stored with it. "New chat" and signing out
delete it at once, and every night the ones untouched for 30 days go.

`assistant_questions`: one row for every question, for the statistics and logs in the
admin panel: result, time, tokens, cost, tools, cards, language, page, and whether the
visitor was signed in (not who). Its text is erased together with the conversation and
after 30 days; the numbers stay. The cost is worked out when the question is asked, from
the prices in [costs.ts](../src/assistant/costs.ts): a new model needs a line there, or
it counts as free. An answer the visitor stops halfway is counted without the request
that was cut off. The text of a
conversation is processed by Anthropic, under its data retention terms (Opus 5.6 requires 30 days).
