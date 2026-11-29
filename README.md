# Contest Scout

Korean student contests, checked by hand, with the details that decide whether you can really enter: cash or credits, AI rules, deadlines in KST, and in-person days that clash with your classes.

The site is agentified with the [Agentic Web](https://github.com/cognizant-ai-labs/agentic-web) browser runtime. Visitors bring their own LLM key (Otari or OpenRouter). The assistant uses the same functions as the page buttons:

| Action | Effect | Shared with other agent sites |
|---|---|---|
| `get_state` | read the visitor's plan | no |
| `search_contests` | read | yes (`*`) |
| `get_contest` | read | yes (`*`) |
| `find_conflicts` | read | yes (`*`, without the visitor's plan) |
| `add_to_plan`, `remove_from_plan` | write (undo on the page) | no |

- Network: `contest_scout.hocon` → `contest_scout.network.json`
- Page rules: `contest-core.js` (no DOM), page UI: `script.js`, actions: `site-actions.js`, bridge reads: `bridge/bridge-actions.js`
- Tests: `node --test "tests/*.test.mjs"`

Data was checked against each official notice on 2026-11-29. Always confirm on the official page before you enter.
