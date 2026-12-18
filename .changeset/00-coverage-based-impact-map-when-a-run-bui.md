---
"prwitness": minor
---

Coverage-based impact map: when a run builds a base it hasn't seen, PRWitness also records which source files each flow executes on the server (`NODE_V8_COVERAGE` and `v8.takeCoverage()`, traced back through the build's source maps, one fresh server per flow). Later runs against that base use it together with the import graph, so a change to an API route or another file no page imports no longer runs every flow. `prwitness impact` uses it too.
