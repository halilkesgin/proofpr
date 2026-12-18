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

### GitHub Actions `ubuntu-latest`

Not measured yet. CI runners are noisier, so expect a wider band there.
