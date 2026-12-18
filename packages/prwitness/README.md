# prwitness

Verify AI-written pull requests: run base and head side by side, diff real behavior (page time, SQL queries, network requests, errors), and check it against intent.

```bash
npx prwitness init
npx prwitness verify --base main
```

Agent skills only: `/plugin install prwitness --marketplace halilkesgin/prwitness` in Claude Code, or `npx skills add halilkesgin/prwitness`.

Full documentation: https://github.com/halilkesgin/prwitness#readme
