---
title: "When Compiler Feedback Hurts: Proof Repair vs Blind Sampling in Lean 4"
description: "A controlled 2×2 test on all 244 miniF2F-test theorems: throwing away broken Lean 4 proofs and starting fresh with an 8K thinking budget solved 182/244 (74.6%) in 20.6 s/theorem, beating closed-loop compiler-feedback repair by 12 theorems at the exact same token ceiling."
author: "BLR Compute"
pubDate: 2026-12-22T12:00:00Z
displayDate: "December 2026"
subject: "Formal Math & Test-Time Compute"
memoNumber: "04"
programme: formal-reasoning
secondaryProgrammes:
  - efficient-intelligence
readingTime: "4 min"
draft: false
---

In [the previous note](/articles/4bit-quantisation-formal-proofs/), running **[`Goedel-LM/Goedel-Prover-V2-8B`](https://arxiv.org/abs/2508.03613)** in `FP8` (W8A8) with blind `pass@8` (`max_tokens = 4096`) proved `171 / 244` (`70.1%`) of [`miniF2F-test`](https://arxiv.org/abs/2109.00110) against the real Lean 4.9.0 + Mathlib v4.9.0 kernel. Among the `73` unsolved theorems, `28` had concrete Lean compiler errors (`unsolved_goals`, `tactic_failed`, `type_mismatch`, `unknown_identifier`) and `35` more were partial proofs containing `sorry`.

The obvious next move was a closed-loop compiler-feedback engine: feed the failed proof and exact Lean 4.9.0 error message back to the prover, stop early as soon as a theorem passes, and reallocate compute from solved easy proofs to hard ones (trading parallel sampling for sequential revision under a fixed compute budget, as analyzed in [Snell et al., 2025](https://arxiv.org/abs/2408.03314)). On a 12-theorem pilot, that loop repaired `3` of `4` failed theorems in two rounds (`8/12 → 11/12`).

Running the controlled full-benchmark ablation on all `244` theorems reversed that pilot result: **zero-shot compiler-feedback repair lost decisively to blind sampling at both `4K` and `8K` token budgets.**

## The 2×2 Test (`244` `miniF2F-test` Theorems, `FP8`)

Every strategy started from the exact same Round-0 `FP8` draft pool (`k = 2` samples at `4,096` tokens, `temperature = 0.6`, `top_p = 0.95`): **`145 / 244` (`59.4%`) solved in `5.4 s/theorem`, leaving `99` unsolved theorems.** On those `99` unsolved theorems, five early-stopped test-time scaling policies were compared (all verified deterministically with Lean 4.9.0, anti-cheat bans, and `#print axioms`):

1. **`Repair 4K`**: `4` rounds × `2` samples (`max_tokens = 4096`), showing numbered failed code plus cleaned Lean 4 diagnostics (including diagnostic-only Lean checks on `contains_sorry` drafts so partial proofs receive exact error lines, never marked as passed).
2. **`Repair adaptive`**: `4` rounds × `2`: `4,096`-token compiler repair for Lean-error / `sorry` failures, escalating to `8,192`-token fresh rollouts for truncation-only theorems.
3. **`Blind 4K (to k=16)`**: early-stopped blind `FP8` resampling at `4,096` tokens (`2+2+2+4+4` additional samples on unsolved theorems, zero feedback).
4. **`Blind 8K`**: `2` rounds × `2` fresh blind samples at `max_tokens = 8192` on every unsolved theorem (zero feedback).
5. **`Repair 8K`**: identical `2` rounds × `2` schedule and `8,192`-token cap as `Blind 8K`, but showing the failed proof and Lean 4 diagnostics whenever a repairable draft exists.

| Strategy (`FP8`, early-stopped) | Token Cap | Total Attempts | Wall Time | `s / thm` | **Solved** | **Rate** | `Δ vs Blind 8K` (`p`) |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **`Blind 8K`** | `8,192` | **`826`** | `83.7m` | **`20.6s`** | **`182 / 244`** | **`74.6%`** | baseline |
| `Blind 4K (to k=16)` | `4,096` | `1,568` | `85.8m` | `21.1s` | `177 / 244` | `72.5%` | `-2.05 pp` (`p=0.266`) |
| `BF16 pass@8` *(previous note)* | `4,096` | `1,952` | `110.0m` | `27.0s` | `174 / 244` | `71.3%` | `-3.28 pp` (`p=0.056`) |
| `Repair adaptive` | `4K / 8K` | `1,142` | `99.0m` | `24.4s` | `172 / 244` | `70.5%` | `-4.10 pp` (`p=0.031`) |
| **`Repair 8K`** | `8,192` | `852` | `94.0m` | `23.1s` | **`170 / 244`** | **`69.7%`** | **`-4.92 pp` (`p=0.0071`)** |
| **`Repair 4K`** | `4,096` | `1,170` | `81.5m` | `20.0s` | **`169 / 244`** | **`69.3%`** | **`-5.33 pp` (`p=0.0007`)** |

*Paired two-sided permutation `p`-values over 244 theorems (`10,000` sign flips). Wall time includes Round-0 drafts plus GPU generation and parallel Lean 4.9.0 verification.*

At roughly **`20–23 s/theorem`**, the ordering is unambiguous: **`Blind 8K` (`182/244`, `74.6%`) beat `Repair 8K` (`170/244`, `69.7%`) by `12` full theorems (`+15 / -3`, `p = 0.0071`)** at the exact same attempt schedule and token ceiling, while running `12%` faster. It also beat `FP8 pass@8` by `+11 / -0` (`p = 0.0012`), beat full-precision `BF16 pass@8` by `+8` net theorems in `24%` less wall-clock time, and beat `FP8 pass@16` at `4K` by `+5` theorems (`826` vs `1,568` attempts).

Even precision routing (`FP8(4) → BF16(4)` on failures from the previous run's pools) reached `173/244` in `16.6 s/theorem`, faster than pure `BF16(8)` (`174/244` in `27.0s`), yet still `9` theorems behind spending that compute on deeper `8K` rollouts in `FP8`.

<figure>
<svg viewBox="0 0 640 282" width="640" height="282" role="img" aria-label="Wall-clock solve rate curves across five test-time scaling strategies and causal subset comparison of Blind 8K versus Repair 8K" xmlns="http://www.w3.org/2000/svg">
  <style>
    .ttl { font: 600 10.5px "IBM Plex Mono", ui-monospace, monospace; fill: #24241f; }
    .ax  { font: 9.5px "IBM Plex Mono", ui-monospace, monospace; fill: #5c5a52; }
    .leg { font: 9.5px "IBM Plex Mono", ui-monospace, monospace; fill: #24241f; }
    .ann { font: 9px "IBM Plex Mono", ui-monospace, monospace; fill: #244e45; }
    .val { font: 9px "IBM Plex Mono", ui-monospace, monospace; fill: #24241f; }
  </style>
  <line x1="48" y1="14" x2="64" y2="14" stroke="#244e45" stroke-width="2.3"/>
  <circle cx="56" cy="14" r="2.3" fill="#244e45"/>
  <text x="69" y="17.5" class="leg">Blind 8K</text>
  <line x1="132" y1="14" x2="148" y2="14" stroke="#24241f" stroke-width="1.9" stroke-dasharray="4,3"/>
  <circle cx="140" cy="14" r="2.3" fill="#24241f"/>
  <text x="153" y="17.5" class="leg">Blind 4K (to k=16)</text>
  <line x1="276" y1="14" x2="292" y2="14" stroke="#9e3e2e" stroke-width="1.8"/>
  <circle cx="284" cy="14" r="2.3" fill="#9e3e2e"/>
  <text x="297" y="17.5" class="leg">Repair 8K</text>
  <line x1="368" y1="14" x2="384" y2="14" stroke="#8b6f47" stroke-width="1.5"/>
  <circle cx="376" cy="14" r="2.3" fill="#8b6f47"/>
  <text x="389" y="17.5" class="leg">Repair adaptive</text>
  <line x1="494" y1="14" x2="510" y2="14" stroke="#6d8f85" stroke-width="1.5" stroke-dasharray="2,2"/>
  <circle cx="502" cy="14" r="2.3" fill="#6d8f85"/>
  <text x="515" y="17.5" class="leg">Repair 4K</text>
  <text x="48" y="37" class="ttl">A. Solved % vs wall-clock time (all 244)</text>
  <text x="414" y="37" class="ttl">B. Unsolved R0 split (Blind vs Repair)</text>
  <line x1="48.0" y1="205.5" x2="356.0" y2="205.5" stroke="#dcd7ca" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="42.0" y="208.5" text-anchor="end" class="ax">60%</text>
  <line x1="48.0" y1="159.2" x2="356.0" y2="159.2" stroke="#dcd7ca" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="42.0" y="162.2" text-anchor="end" class="ax">65%</text>
  <line x1="48.0" y1="112.8" x2="356.0" y2="112.8" stroke="#dcd7ca" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="42.0" y="115.8" text-anchor="end" class="ax">70%</text>
  <line x1="48.0" y1="66.5" x2="356.0" y2="66.5" stroke="#dcd7ca" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="42.0" y="69.5" text-anchor="end" class="ax">75%</text>
  <line x1="48.0" y1="224.0" x2="356.0" y2="224.0" stroke="#b8b2a2" stroke-width="1"/>
  <line x1="48.0" y1="48.0" x2="48.0" y2="224.0" stroke="#b8b2a2" stroke-width="1"/>
  <line x1="62.0" y1="224.0" x2="62.0" y2="228.0" stroke="#b8b2a2" stroke-width="1"/>
  <text x="62.0" y="240.0" text-anchor="middle" class="ax">5s</text>
  <line x1="132.0" y1="224.0" x2="132.0" y2="228.0" stroke="#b8b2a2" stroke-width="1"/>
  <text x="132.0" y="240.0" text-anchor="middle" class="ax">10s</text>
  <line x1="202.0" y1="224.0" x2="202.0" y2="228.0" stroke="#b8b2a2" stroke-width="1"/>
  <text x="202.0" y="240.0" text-anchor="middle" class="ax">15s</text>
  <line x1="272.0" y1="224.0" x2="272.0" y2="228.0" stroke="#b8b2a2" stroke-width="1"/>
  <text x="272.0" y="240.0" text-anchor="middle" class="ax">20s</text>
  <line x1="342.0" y1="224.0" x2="342.0" y2="228.0" stroke="#b8b2a2" stroke-width="1"/>
  <text x="342.0" y="240.0" text-anchor="middle" class="ax">25s</text>
  <text x="202.0" y="258.0" text-anchor="middle" class="ax">Wall-clock seconds per theorem (incl. R0)</text>
  <polyline fill="none" stroke="#6d8f85" stroke-width="1.5" stroke-dasharray="2,2" points="67.6,211.0 126.4,165.6 176.8,138.8 224.4,119.3 270.6,119.3"/>
  <circle cx="67.6" cy="211.0" r="2.5" fill="#6d8f85"/>
  <circle cx="126.4" cy="165.6" r="2.5" fill="#6d8f85"/>
  <circle cx="176.8" cy="138.8" r="2.5" fill="#6d8f85"/>
  <circle cx="224.4" cy="119.3" r="2.5" fill="#6d8f85"/>
  <circle cx="270.6" cy="119.3" r="2.5" fill="#6d8f85"/>
  <polyline fill="none" stroke="#8b6f47" stroke-width="1.5" points="67.6,211.0 164.2,142.5 224.4,115.6 279.0,111.9 332.2,108.2"/>
  <circle cx="67.6" cy="211.0" r="2.5" fill="#8b6f47"/>
  <circle cx="164.2" cy="142.5" r="2.5" fill="#8b6f47"/>
  <circle cx="224.4" cy="115.6" r="2.5" fill="#8b6f47"/>
  <circle cx="279.0" cy="111.9" r="2.5" fill="#8b6f47"/>
  <circle cx="332.2" cy="108.2" r="2.5" fill="#8b6f47"/>
  <polyline fill="none" stroke="#9e3e2e" stroke-width="1.8" points="67.6,211.0 196.4,149.9 314.0,115.6"/>
  <circle cx="67.6" cy="211.0" r="2.5" fill="#9e3e2e"/>
  <circle cx="196.4" cy="149.9" r="2.5" fill="#9e3e2e"/>
  <circle cx="314.0" cy="115.6" r="2.5" fill="#9e3e2e"/>
  <polyline fill="none" stroke="#24241f" stroke-width="1.9" stroke-dasharray="4,3" points="67.6,211.0 105.4,146.2 136.2,119.3 164.2,111.9 227.2,97.1 287.4,89.7"/>
  <circle cx="67.6" cy="211.0" r="2.5" fill="#24241f"/>
  <circle cx="105.4" cy="146.2" r="2.5" fill="#24241f"/>
  <circle cx="136.2" cy="119.3" r="2.5" fill="#24241f"/>
  <circle cx="164.2" cy="111.9" r="2.5" fill="#24241f"/>
  <circle cx="227.2" cy="97.1" r="2.5" fill="#24241f"/>
  <circle cx="287.4" cy="89.7" r="2.5" fill="#24241f"/>
  <polyline fill="none" stroke="#244e45" stroke-width="2.3" points="67.6,211.0 186.6,100.8 280.4,70.2"/>
  <circle cx="67.6" cy="211.0" r="2.5" fill="#244e45"/>
  <circle cx="186.6" cy="100.8" r="2.5" fill="#244e45"/>
  <circle cx="280.4" cy="70.2" r="2.5" fill="#244e45"/>
  <text x="282.4" y="62.2" text-anchor="middle" class="ann">74.6% (182/244)</text>
  <line x1="414.0" y1="224.0" x2="624.0" y2="224.0" stroke="#b8b2a2" stroke-width="1"/>
  <text x="408.0" y="227.0" text-anchor="end" class="ax">0%</text>
  <line x1="414.0" y1="180.0" x2="624.0" y2="180.0" stroke="#dcd7ca" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="408.0" y="183.0" text-anchor="end" class="ax">20%</text>
  <line x1="414.0" y1="136.0" x2="624.0" y2="136.0" stroke="#dcd7ca" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="408.0" y="139.0" text-anchor="end" class="ax">40%</text>
  <line x1="414.0" y1="92.0" x2="624.0" y2="92.0" stroke="#dcd7ca" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="408.0" y="95.0" text-anchor="end" class="ax">60%</text>
  <line x1="414.0" y1="48.0" x2="624.0" y2="48.0" stroke="#dcd7ca" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="408.0" y="51.0" text-anchor="end" class="ax">80%</text>
  <line x1="414.0" y1="48.0" x2="414.0" y2="224.0" stroke="#b8b2a2" stroke-width="1"/>
  <rect x="434.5" y="77.3" width="18.0" height="146.7" fill="#244e45"/>
  <rect x="455.5" y="141.5" width="18.0" height="82.5" fill="#9e3e2e"/>
  <text x="443.5" y="73.3" text-anchor="middle" class="val">67%</text>
  <text x="464.5" y="137.5" text-anchor="middle" class="val">38%</text>
  <text x="454.0" y="238.0" text-anchor="middle" class="ax">Lean error</text>
  <text x="454.0" y="250.0" text-anchor="middle" class="ax">(n=24)</text>
  <rect x="504.5" y="157.3" width="18.0" height="66.7" fill="#244e45"/>
  <rect x="525.5" y="170.8" width="18.0" height="53.2" fill="#9e3e2e"/>
  <text x="513.5" y="153.3" text-anchor="middle" class="val">30%</text>
  <text x="534.5" y="166.8" text-anchor="middle" class="val">24%</text>
  <text x="524.0" y="238.0" text-anchor="middle" class="ax">sorry draft</text>
  <text x="524.0" y="250.0" text-anchor="middle" class="ax">(n=33)</text>
  <rect x="574.5" y="166.4" width="18.0" height="57.6" fill="#244e45"/>
  <rect x="595.5" y="182.2" width="18.0" height="41.8" fill="#9e3e2e"/>
  <text x="583.5" y="162.4" text-anchor="middle" class="val">26%</text>
  <text x="604.5" y="178.2" text-anchor="middle" class="val">19%</text>
  <text x="594.0" y="238.0" text-anchor="middle" class="ax">Trunc. only</text>
  <text x="594.0" y="250.0" text-anchor="middle" class="ax">(n=42)</text>
</svg>
<figcaption>Figure 1. Left: cumulative miniF2F-test solve rate versus total wall-clock seconds per theorem (including Round-0 drafts and Lean 4.9.0 verification). Right: final solve rate on the 99 Round-0 unsolved theorems comparing Blind 8K (green) against Repair 8K (red); showing a Lean compiler error cut solve rate from 67% to 38%.</figcaption>
</figure>

## Two Mechanisms: Error Anchoring and Token Depth

Splitting the `99` Round-0 unsolved theorems cleanly separates why `Blind 8K` won and why `Repair 8K` stalled:

1. **Error anchoring cuts solve rate by `4.3×` on Round 1.** On the `42` truncation-only theorems, where *both* `Blind 8K` and `Repair 8K` ran fresh `8K` rollouts in Round 1, they tied (`7/42` vs `6/42`). On the `24` theorems that entered Round 1 with a concrete Lean compiler error, throwing the broken proof away (`Blind 8K`) solved **`13 / 24` (`54.2%`)** on Round 1 alone, whereas showing the broken proof and Lean diagnostics (`Repair 8K`) solved only **`3 / 24` (`12.5%`)**, finishing at **`16/24` (`66.7%`) vs `9/24` (`37.5%`)**. Across `Repair 8K`'s transition log, `unsolved_goals` repeated `unsolved_goals` **`59.5%`** of the time (`50/84` vs `5` passes), `tactic_failed` repeated `tactic_failed` **`50.0%`** (`15/30`), and `unknown_identifier` repeated `unknown_identifier` **`66.7%`** (`8/12`). On `aime_1987_p5`, `Blind 8K` proved the theorem on Round 1 in `4,319` tokens while `Repair 8K` produced `tactic_failed` four times in a row; on `induction_nfactltnexpnm1ngt3` and `mathd_algebra_184`, `Repair 8K` repeated the exact same error `4/4` times while `Blind 8K` solved both in `~2,050` tokens.
2. **Deeper single-turn thinking unlocks proofs that `pass@16` at `4K` cannot reach.** Doubling `Repair 4K → Repair 8K` added just one theorem (`169 → 170`, `p = 1.000`). By contrast, doubling the blind token cap from `4K` to `8K` unlocked `9` theorems that never passed once in `16` blind `4K` attempts (`aime_1983_p3`, `aime_1987_p5`, `aime_1997_p9`, `amc12_2001_p21`, `amc12b_2020_p13`, `amc12b_2021_p18`, `imo_1960_p2`, `mathd_numbertheory_135`, and `mathd_numbertheory_277`), and **all `9 / 9`** required `4,319–7,897` tokens to complete (`27 / 51` newly solved `Blind 8K` proofs exceeded `4,096` tokens, median `4,319`).

## What This Leaves Open

Compiler feedback is not useless in principle: `Repair 8K` *did* uniquely solve `3` hard theorems that `Blind 8K` missed (`imo_1983_p6`, `induction_sumkexp3eqsumksq`, and `mathd_algebra_289`, all at `5,191–8,050` tokens). What failed was **zero-shot prompted repair** on a model trained primarily for fresh whole-proof generation: conditioning it on its own broken Lean script locked it into a sunk-cost proof plan instead of prompting a clean pivot.

Two clear lessons follow. Practically, with an off-the-shelf prover under a fixed GPU budget, **escalate thinking depth (`4K → 8K`) with fresh early-stopped restarts before adding multi-turn compiler repair**. Research-wise, the `12`-theorem anchoring gap mirrors the self-correction blind spot documented by [Tsui (2025)](https://arxiv.org/abs/2507.02778), examined further in [the follow-up memo](/articles/breaking-self-correction-blind-spot-lean4/), and points directly to training dedicated repair policies on `(theorem, failed proof, Lean 4 error)` trajectories so the model learns when to patch a tactic and when to discard a dead-end plan.

## References

1. Yong Lin, Shange Tang, Bohan Lyu, et al. (2025). *Goedel-Prover-V2: Scaling Formal Theorem Proving with Scaffolded Data Synthesis and Self-Correction.* [arXiv:2508.03613](https://arxiv.org/abs/2508.03613).
2. Kunhao Zheng, Jesse Michael Han, and Stanislas Polu (2022). *miniF2F: a cross-system benchmark for formal Olympiad-level mathematics.* ICLR 2022. [arXiv:2109.00110](https://arxiv.org/abs/2109.00110).
3. Charlie Snell, Jaehoon Lee, Kelvin Xu, and Aviral Kumar (2025). *Scaling LLM Test-Time Compute Optimally can be More Effective than Scaling Model Parameters.* ICLR 2025. [arXiv:2408.03314](https://arxiv.org/abs/2408.03314).
4. Ken Tsui (2025). *Self-Correction Bench: Uncovering and Addressing the Self-Correction Blind Spot in Large Language Models.* [arXiv:2507.02778](https://arxiv.org/abs/2507.02778).
