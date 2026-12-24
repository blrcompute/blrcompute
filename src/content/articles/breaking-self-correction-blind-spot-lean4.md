---
title: "Dissecting the Self-Correction Blind Spot in Lean 4"
description: "Five matched 8K-token runs on miniF2F-test separate chat-role anchoring from broken-code anchoring: reframing a failed proof as an external draft did not help (168/244), stripping broken tactics via Lean 4 prefix rollback or showing only the stuck goal recovered half the gap (176/244), and fresh Blind 8K still won (182/244)."
author: "BLR Compute"
pubDate: 2026-12-23
displayDate: "December 2026"
subject: "Formal Math & Test-Time Compute"
memoNumber: "05"
programme: formal-reasoning
secondaryProgrammes:
  - efficient-intelligence
featured: true
featuredRank: 2
featuredSummary: "Five matched 8K-token runs on miniF2F-test (n = 244) separate chat-role framing from in-context code anchoring. Reframing a failed proof as an external draft did not help (168/244 vs 170/244). Prefix rollback and goal-only prompts each reached 176/244; fresh Blind 8K still led at 182/244 (74.6%)."
readingTime: "4 min"
draft: false
---

In [Memo 04](/articles/lean4-repair-vs-blind-sampling/), feeding a failed Lean 4 proof and exact compiler diagnostics back to `Goedel-LM/Goedel-Prover-V2-8B` ([Lin et al., 2025](https://arxiv.org/abs/2508.03613)) in `FP8` lost to fresh blind sampling by `12` theorems on `miniF2F-test` ([Zheng et al., 2022](https://arxiv.org/abs/2109.00110)) at the same `8,192`-token ceiling (`170/244` vs `182/244`, `p = 0.0071`).

Recent literature points to two distinct mechanisms behind that collapse. One is **role ownership**: *Self-Correction Bench* ([Tsui, 2025](https://arxiv.org/abs/2507.02778)) showed that language models often fail to fix mistakes inside their own prior `assistant` turn even when they fix identical errors attributed to an external `user`. The other is **in-context code anchoring**: once flawed Lean tactics appear in the prompt, attention latches onto the failing proof plan regardless of who wrote it, which motivates Lean-elaborator error localisation and subgoal isolation ([Ospanov et al., 2025](https://arxiv.org/abs/2505.05758); [Kim & Yun, 2026](https://arxiv.org/abs/2606.20068)).

To separate those mechanisms directly in Lean 4.9.0, three new `FP8` interventions were evaluated on the exact same `99` Round-0 unsolved `miniF2F-test` theorems (`init_k = 2`, `145/244` solved) with the exact same `2` rounds × `2` samples schedule and `8,192`-token ceiling used for `Repair 8K` and `Blind 8K`:

1. **`Role-Decoupled 8K`** places the theorem, broken draft, and Lean 4 diagnostics inside a single fresh `user` turn, framed as another mathematician's draft with explicit permission to discard it.
2. **`Prefix-Rollback 8K`** uses Lean 4.9.0 to cut strictly before the earliest compiler error line, removes all broken tactics after that line, discards empty `sorry` skeletons (all `32/32` Round-0 `contains_sorry` proofs had zero verified tactic lines before their first `sorry`, so they fall back to fresh `8K`), and gives the prover only the kernel-verified prefix plus the live `trace_state` goal at the frontier.
3. **`Goal-Only 8K`** omits the broken proof code completely and shows only the original theorem together with the stuck Lean 4 compiler error or goal to avoid.

## Five-Arm Causal Ladder (`244` `miniF2F-test` Theorems, Matched `8K`)

| Strategy (`FP8`, `init_k=2 + 2×2 @ 8K`) | Prompt Context on Failure | `unsolved_goals` Repeat / Pass | Verified-Prefix (`n=16`) | All R0 Lean-Error (`n=24`) | All `244` Solved (`s/thm`) | `Δ vs Blind 8K` (`p`) |
| :--- | :--- | :-: | :-: | :-: | :-: | :-: |
| `Role-Decoupled 8K` | Single `user` turn + broken code + error | `63.5%` / `4.1%` | `4/16` (`25.0%`) | `7/24` (`29.2%`) | `168/244` (`68.9%`, `22.1s`) | `-5.74 pp` (`p=0.0012`) |
| `Repair 8K` *(Memo 04)* | `assistant` turn + broken code + error | `59.5%` / `6.0%` | `5/16` (`31.2%`) | `9/24` (`37.5%`) | `170/244` (`69.7%`, `23.1s`) | `-4.92 pp` (`p=0.0071`) |
| `Prefix-Rollback 8K` | Verified prefix only + live `trace_state` | `40.0%` / **`18.8%`** | `9/16` (`56.2%`) | `13/24` (`54.2%`) | `176/244` (`72.1%`, `22.0s`) | `-2.46 pp` (`p=0.184`) |
| `Goal-Only 8K` | Zero old code + error/stuck goal only | `31.2%` / `17.2%` | `11/16` (`68.8%`) | `13/24` (`54.2%`) | `176/244` (`72.1%`, `21.4s`) | `-2.46 pp` (`p=0.234`) |
| **`Blind 8K`** *(Memo 04)* | Zero old code + zero error | — | **`12/16`** (`75.0%`) | **`16/24`** (`66.7%`) | **`182/244`** (`74.6%`, `20.6s`) | baseline |

*Paired two-sided permutation `p`-values over 244 theorems (`10,000` sign flips). The `n=16` column tracks the Round-0 Lean-error theorems where Lean 4.9.0 extracted a clean multi-line verified prefix (`2` to `50` valid tactic lines).*

<figure>
<svg viewBox="0 0 640 274" width="640" height="274" role="img" aria-label="Five-arm causal comparison of solved miniF2F-test theorems and unsolved_goals error lock-in versus pass rate" xmlns="http://www.w3.org/2000/svg">
  <style>
    .ttl { font: 600 10px "IBM Plex Mono", ui-monospace, monospace; fill: #111111; }
    .lbl { font: 9px "IBM Plex Mono", ui-monospace, monospace; fill: #111111; }
    .ax  { font: 9px "IBM Plex Mono", ui-monospace, monospace; fill: #525252; }
    .val { font: 9px "IBM Plex Mono", ui-monospace, monospace; fill: #111111; }
  </style>
  <text x="12" y="24" class="ttl">A. miniF2F-test solved (of 244, matched 8K)</text>
  <text x="420" y="24" class="ttl">B. unsolved_goals lock-in vs pass %</text>
  <rect x="420" y="32" width="9" height="9" fill="#9e3e2e"/>
  <text x="433" y="40" class="ax">Repeat same error</text>
  <rect x="542" y="32" width="9" height="9" fill="#1a3e7a"/>
  <text x="555" y="40" class="ax">Passed</text>
  <line x1="158.3" y1="46" x2="158.3" y2="214" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="158.3" y="229" text-anchor="middle" class="ax">160</text>
  <line x1="219.0" y1="46" x2="219.0" y2="214" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="219.0" y="229" text-anchor="middle" class="ax">170</text>
  <line x1="279.6" y1="46" x2="279.6" y2="214" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="279.6" y="229" text-anchor="middle" class="ax">180</text>
  <line x1="128.0" y1="46" x2="128.0" y2="214" stroke="#999999" stroke-width="1"/>
  <line x1="128.0" y1="214" x2="316.0" y2="214" stroke="#999999" stroke-width="1"/>
  <line x1="291.7" y1="46" x2="291.7" y2="214" stroke="#1f5a4a" stroke-width="0.9" stroke-dasharray="2,2" opacity="0.5"/>
  <text x="222.0" y="247" text-anchor="middle" class="ax">Theorems proved / 244 (dot plot, matched 8K)</text>
  <line x1="128.0" y1="67.0" x2="291.7" y2="67.0" stroke="#e6e6e6" stroke-width="1"/>
  <text x="121.0" y="70.5" text-anchor="end" class="lbl">Role-Decoupled 8K</text>
  <circle cx="206.8" cy="67.0" r="4.2" fill="#9e3e2e"/>
  <text x="299.0" y="70.5" class="val">168 (68.9%)</text>
  <line x1="128.0" y1="99.0" x2="291.7" y2="99.0" stroke="#e6e6e6" stroke-width="1"/>
  <text x="121.0" y="102.5" text-anchor="end" class="lbl">Repair 8K</text>
  <circle cx="219.0" cy="99.0" r="4.2" fill="#b4604a"/>
  <text x="299.0" y="102.5" class="val">170 (69.7%)</text>
  <line x1="128.0" y1="131.0" x2="291.7" y2="131.0" stroke="#e6e6e6" stroke-width="1"/>
  <text x="121.0" y="134.5" text-anchor="end" class="lbl">Prefix-Rollback 8K</text>
  <circle cx="255.3" cy="131.0" r="4.2" fill="#1a3e7a"/>
  <text x="299.0" y="134.5" class="val">176 (72.1%)</text>
  <line x1="128.0" y1="163.0" x2="291.7" y2="163.0" stroke="#e6e6e6" stroke-width="1"/>
  <text x="121.0" y="166.5" text-anchor="end" class="lbl">Goal-Only 8K</text>
  <circle cx="255.3" cy="163.0" r="4.2" fill="#2f5f9e"/>
  <text x="299.0" y="166.5" class="val">176 (72.1%)</text>
  <line x1="128.0" y1="195.0" x2="291.7" y2="195.0" stroke="#e6e6e6" stroke-width="1"/>
  <text x="121.0" y="198.5" text-anchor="end" class="lbl">Blind 8K</text>
  <circle cx="291.7" cy="195.0" r="4.5" fill="#1f5a4a"/>
  <text x="299.0" y="198.5" class="val">182 (74.6%)</text>
  <line x1="420.0" y1="214.0" x2="626.0" y2="214.0" stroke="#999999" stroke-width="1"/>
  <text x="414.0" y="217.0" text-anchor="end" class="ax">0%</text>
  <line x1="420.0" y1="167.7" x2="626.0" y2="167.7" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="414.0" y="170.7" text-anchor="end" class="ax">20%</text>
  <line x1="420.0" y1="121.4" x2="626.0" y2="121.4" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="414.0" y="124.4" text-anchor="end" class="ax">40%</text>
  <line x1="420.0" y1="75.1" x2="626.0" y2="75.1" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="414.0" y="78.1" text-anchor="end" class="ax">60%</text>
  <line x1="420.0" y1="52.0" x2="420.0" y2="214.0" stroke="#999999" stroke-width="1"/>
  <rect x="430.0" y="67.0" width="15.0" height="147.0" fill="#9e3e2e"/>
  <rect x="447.0" y="204.5" width="15.0" height="9.5" fill="#1a3e7a"/>
  <text x="437.5" y="63.0" text-anchor="middle" class="ax">64%</text>
  <text x="454.5" y="200.5" text-anchor="middle" class="ax">4%</text>
  <text x="446.0" y="228.0" text-anchor="middle" class="ax">Role</text>
  <text x="446.0" y="239.0" text-anchor="middle" class="ax">dec.</text>
  <rect x="481.0" y="76.3" width="15.0" height="137.7" fill="#9e3e2e"/>
  <rect x="498.0" y="200.1" width="15.0" height="13.9" fill="#1a3e7a"/>
  <text x="488.5" y="72.3" text-anchor="middle" class="ax">60%</text>
  <text x="505.5" y="196.1" text-anchor="middle" class="ax">6%</text>
  <text x="497.0" y="228.0" text-anchor="middle" class="ax">Repair</text>
  <text x="497.0" y="239.0" text-anchor="middle" class="ax">8K</text>
  <rect x="532.0" y="121.4" width="15.0" height="92.6" fill="#9e3e2e"/>
  <rect x="549.0" y="170.5" width="15.0" height="43.5" fill="#1a3e7a"/>
  <text x="539.5" y="117.4" text-anchor="middle" class="ax">40%</text>
  <text x="556.5" y="166.5" text-anchor="middle" class="ax">19%</text>
  <text x="548.0" y="228.0" text-anchor="middle" class="ax">Prefix</text>
  <text x="548.0" y="239.0" text-anchor="middle" class="ax">rollb.</text>
  <rect x="583.0" y="141.8" width="15.0" height="72.2" fill="#9e3e2e"/>
  <rect x="600.0" y="174.2" width="15.0" height="39.8" fill="#1a3e7a"/>
  <text x="590.5" y="137.8" text-anchor="middle" class="ax">31%</text>
  <text x="607.5" y="170.2" text-anchor="middle" class="ax">17%</text>
  <text x="599.0" y="228.0" text-anchor="middle" class="ax">Goal</text>
  <text x="599.0" y="239.0" text-anchor="middle" class="ax">only</text>
</svg>
<figcaption>Figure 1. Left: total miniF2F-test theorems proved across five matched 8K arms. Right: percentage of unsolved_goals repair attempts that repeated unsolved_goals (red) versus passed Lean 4.9.0 verification (blue).</figcaption>
</figure>

## What Actually Caused the Blind Spot

Three clear findings come out of the five-arm ladder:

1. **Chat-role decoupling failed completely.** Moving the broken proof out of the `assistant` role and into an external `user` prompt (`Role-Decoupled 8K`) scored `168/244`, slightly below `Repair 8K` (`170/244`, `p = 0.77`). Repeat lock-in on `unsolved_goals` stayed at `63.5%` (`47/74`) with a `4.1%` pass rate (`3/74`). Telling the model that someone else wrote the draft and encouraging it to discard dead ends did nothing while the broken Lean script remained in context.
2. **Removing broken tactics recovered half the gap.** Both `Prefix-Rollback 8K` and `Goal-Only 8K` climbed to `176/244` (`+6` over `Repair 8K`, `+8` over `Role-Decoupled 8K`, `p = 0.036` for `Prefix-Rollback`). On `unsolved_goals` attempts, repeat lock-in dropped from `59.5–63.5%` down to `40.0%` (`Prefix-Rollback`) and `31.2%` (`Goal-Only`), while single-attempt pass rate tripled from `4–6%` to `18.8%` and `17.2%`. On the `16` verified-prefix theorems, `Prefix-Rollback 8K` nearly doubled `Repair 8K` (`9/16` vs `5/16`), rescuing `imo_1963_p5`, `amc12a_2009_p7`, `mathd_algebra_17`, and `mathd_numbertheory_321`.
3. **Even a verified prefix can still anchor a dead-end plan.** On those same `16` verified-prefix theorems, `Goal-Only 8K` (`11/16`, `68.8%`) outperformed `Prefix-Rollback 8K` (`9/16`, `56.2%`), and `Blind 8K` reached `12/16` (`75.0%`). A prefix can be `18` to `50` lines of valid Lean 4 and still sit inside a poor algebraic decomposition: `aime_1987_p5` (`18` valid lines) and `mathd_algebra_184` (`43` valid lines) failed under all four feedback arms, while `Blind 8K` proved both cleanly from scratch.

## Complementarity and What Comes Next

Although `Blind 8K` won as a single policy (`182/244` in `20.6 s/thm`), feedback still proved theorems that blind sampling missed. `Goal-Only 8K` solved `algebra_apbon2pownleqapownpbpowon2`, `induction_sumkexp3eqsumksq`, and `mathd_algebra_17` where `Blind 8K` failed (`+6` complementary theorems overall: `Blind 8K ∪ Goal-Only 8K = 188/244`, `77.0%`, and the five-arm union reaches `190/244`, `77.9%`).

For an off-the-shelf prover, prompt engineering alone only cuts the self-correction blind spot in half (`12` theorems down to `6`). Stripping broken tactics helps sharply, and dropping old code entirely helps even more on multi-line dead ends, while reframing chat roles does nothing. Closing the remaining gap requires training the repair policy directly against the Lean 4 kernel with process-level rewards ([Kim & Yun, 2026](https://arxiv.org/abs/2606.20068)) on disjoint validation failures, which is the natural next experiment.

## References

1. Ken Tsui (2025). *Self-Correction Bench: Uncovering and Addressing the Self-Correction Blind Spot in Large Language Models.* [arXiv:2507.02778](https://arxiv.org/abs/2507.02778).
2. Minsu Kim and Se-Young Yun (2026). *Process-Verified Reinforcement Learning for Theorem Proving via Lean.* [arXiv:2606.20068](https://arxiv.org/abs/2606.20068).
3. Azim Ospanov, Farzan Farnia, and Roozbeh Yousefzadeh (2025). *APOLLO: Automated LLM and Lean Collaboration for Advanced Formal Reasoning.* NeurIPS 2025. [arXiv:2505.05758](https://arxiv.org/abs/2505.05758).
4. Yong Lin et al. (2025). *Goedel-Prover-V2: Scaling Formal Theorem Proving with Scaffolded Data Synthesis and Self-Correction.* [arXiv:2508.03613](https://arxiv.org/abs/2508.03613).
5. Kunhao Zheng, Jesse Michael Han, and Stanislas Polu (2022). *miniF2F: a cross-system benchmark for formal Olympiad-level mathematics.* ICLR 2022. [arXiv:2109.00110](https://arxiv.org/abs/2109.00110).
