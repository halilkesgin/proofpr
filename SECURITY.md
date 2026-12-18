# Security Policy

## Supported versions

PRWitness is pre-release. Security fixes go into the latest version on `main`.

## Reporting a vulnerability

Please **do not open a public issue**. Use GitHub's private reporting instead:
**Security → Report a vulnerability** on this repository. If you can't use GitHub, email **support@pingostudios.com** with "PRWitness security" in the subject.

Include what you found, how to reproduce it, and the impact you expect. We aim to acknowledge reports within 3 working days and to agree a fix and disclosure date with you.

## What is in scope

PRWitness runs your app's build and start commands and executes your seed script, so it runs code from the repository it verifies. Relevant issues include:

- PRWitness writing secrets (cookies, tokens, connection strings) into run records, git notes or reports
- Running code from outside the configured repository or revisions
- Touching databases other than the ones it creates (`prwitness_base_*`, `prwitness_head_*`)
- Command injection through config, intent files, ref names or flow paths

**Running PRWitness on untrusted code is as dangerous as building and running that code yourself.** In CI, run it on pull requests from forks without secrets and with read-only permissions.
