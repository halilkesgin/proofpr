---
"prwitness": patch
---

Clearer setup errors inside agent sandboxes: a read-only `.git` and a Chromium that is installed but cannot start now say so and suggest running outside the sandbox, instead of suggesting `npx playwright install`. The verify skill tells agents to ask for that rather than replace verification with manual checks.
