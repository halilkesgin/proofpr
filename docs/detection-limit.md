# Detection limit

How small a change does `prwitness verify` catch, and how often does it flag a change that isn't there?

`scripts/detection-limit.sh` builds the example app, plants a server delay of N ms at the start of `getEvent` (so only the `event-detail` flow is affected), and runs `verify --flows event-detail` several times per delay. A delay of 0 is an empty commit: the same code as `main`, so anything flagged there is a false positive.

```bash
npm run build && npm run db:start
scripts/detection-limit.sh 5 0 3 5 10 20      # 5 runs per delay
```

On GitHub Actions, run the **Detection limit** workflow by hand (Actions → Detection limit → Run workflow). The table lands in the job summary.

## Results

### Laptop: Apple M3, 8 cores, 15 rounds (December 18, 2026)

| Planted delay | Flagged | Measured Δ `ready_ms` (median of runs) |
| ------------: | ------: | -------------------------------------: |
| 0 (no change) |    0/10 |                               −0.05 ms |
|          3 ms |     0/5 |                                 3.3 ms |
|          5 ms |     5/5 |                                 6.2 ms |
|         10 ms |     5/5 |                                11.9 ms |
|         20 ms |     5/5 |                                22.0 ms |

- No false positives in 10 runs without a change.
- Delays from 5 ms up were caught every time, and the measured difference tracks the planted one within about 1–2 ms (the extra is the timer itself).
- 3 ms was measured correctly but not flagged: on a quiet machine the base A vs. base B noise is well under 1 ms, so the noise band is the `thresholds.min_ms` floor (5 ms by default). Lower `min_ms` to catch smaller changes; the Mann–Whitney test (p < 0.01) still has to agree.

### GitHub Actions `ubuntu-latest`, standard runner, 15 rounds (December 18, 2026)

[Run 50377368578](https://github.com/halilkesgin/prwitness/actions/runs/50377368578), about 4 minutes for all 25 runs.

| Planted delay | Flagged | Measured Δ `ready_ms` (median of runs) |
| ------------: | ------: | -------------------------------------: |
| 0 (no change) |     0/5 |                                 0.3 ms |
|          3 ms |     0/5 |                                 2.0 ms |
|          5 ms |     0/5 |                                 4.7 ms |
|         10 ms |     5/5 |                                 8.9 ms |
|         20 ms |     5/5 |                                17.2 ms |

- No false positives.
- 10 ms and up: caught every time.
- 5 ms: measured as 4.1–5.0 ms, just under the 5 ms `min_ms` floor, so not flagged. On this runner a planted delay shows up as about 85–90% of its size (on the laptop it was about 105%), so a delay right at the floor can land on either side of it.

## Summary

With the defaults, expect PRWitness to catch server-side changes of **10 ms or more on CI** and **5 ms or more on a laptop**, with no false positives in 15 no-change runs across both machines. To go lower, set `thresholds.min_ms`; the Mann–Whitney test (p < 0.01) still has to agree, which keeps noise out.
