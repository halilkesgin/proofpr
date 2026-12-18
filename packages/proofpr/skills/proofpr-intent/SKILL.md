---

name: proofpr-intent
description: Write a ProofPR intent file that states what a change should and should not do at runtime, so `proofpr verify` can tell expected changes from side effects. Use before implementing a feature, fix or optimization that ProofPR will verify.
---

# Write a ProofPR intent

Create `.proofpr/intents/<short-name>.yaml` before writing code. Flow ids come from `.proofpr/config.yaml`.

```yaml
change: Add pagination of 20 to the events list # one line, plain language
expect:
  - flow: events-list
    metric: sql_queries # ready_ms | ttfb_ms | sql_queries | console_errors
    change: none # increase | decrease | none | any
  - flow: events-list
    request: GET /api/events # method + path, no query string
    change: added # added | removed | none
  - note: The list shows at most 20 rows # can't be measured: listed for manual checking
must_not_change:
  - event-detail # every metric of these flows must stay the same
```

Guidelines:

- Only list what you are confident about. Anything not listed that changes is reported as `unexpected`, which is the point.
- Performance work: say which metric should `decrease`. Features: usually `ready_ms: none` and `sql_queries: none` unless the feature needs more data.
- Put flows the change must not touch under `must_not_change`.
- Show the intent to the user in one or two lines and ask them to confirm it before you start coding.
- Check the file with `{{PROOFPR}} intent check .proofpr/intents/<short-name>.yaml`.
