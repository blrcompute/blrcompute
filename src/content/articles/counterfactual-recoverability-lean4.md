---
title: "Knowing When to Give Up: Counterfactual Recoverability in Formal Reasoning"
description: "Across 1,564 Lean 4.9.0 proof trajectories on miniF2F-valid and miniF2F-test, middle-layer activations and token entropy predict doomed rollouts at 0.804 AUROC (transferring from MATH-D to Olympiad problems at 0.717 vs 0.587 for surface text), cutting wall-clock compute by 30.1% at 98.3% solve retention."
author: "BLR Compute"
pubDate: 2026-12-23T12:00:00Z
displayDate: "December 2026"
subject: "Formal Math & Test-Time Compute"
memoNumber: "06"
programme: efficient-intelligence
secondaryProgrammes:
  - formal-reasoning
featured: true
featuredRank: 1
featuredSummary: "Using 1,564 Lean 4.9.0 trajectories from Goedel-Prover-V2-8B, linear probes trained strictly on miniF2F-valid combine middle-layer activations, token entropy and Lean text features to predict mid-rollout failure at 2,048 tokens (0.804 AUROC on held-out miniF2F-test). On MATH-D to Olympiad transfer, the Layer-18 probe holds 0.717 AUROC versus 0.587 for surface features. Pairing early abort with Round-0 give-up cuts wall-clock time by 30.1% at 98.3% solve retention (175/244)."
readingTime: "5 min"
draft: false
---

In [Memo 04](/articles/lean4-repair-vs-blind-sampling/) and [Memo 05](/articles/breaking-self-correction-blind-spot-lean4/), fresh `Blind 8K` restarts (`182/244`) outperformed every zero-shot repair, rollback, and goal-only variant on [`miniF2F-test`](https://arxiv.org/abs/2109.00110) with [`Goedel-Prover-V2-8B`](https://arxiv.org/abs/2508.03613). Yet auditing the token logs from `Blind 8K` revealed an uncomfortable fact: **`82.0%` of all GPU tokens (`2.98M / 3.63M`) went to failing attempts.** Passing proofs had a median length of `1,706` tokens, while failing rollouts burned a median of `4,096` to `8,192` tokens, and the `62` permanently unsolved theorems absorbed `56.9%` of total wall-clock time (`47.7m / 83.7m`) across Rounds 1 and 2.

Recent work on cost-quality routing for Lean provers ([Rögnvaldsson et al., 2026](https://arxiv.org/abs/2606.04883)) and test-time compute allocation ([Snell et al., 2025](https://arxiv.org/abs/2408.03314)) shows that deciding *when to stop* matters as much as deciding *what tactic to try*. Here I test a sharper question: **can a linear probe on the prover's own internal activations, combined with token entropy and Lean diagnostics, learn a recoverability predictor $Q(s, a, b) = P(\text{verified success} \mid s, a, b)$ that predicts doomed rollouts mid-generation and unrecoverable theorems after Round 0, and transfers across unseen problem families?**

## Leak-Free Setup (`miniF2F-valid` Train → `miniF2F-test` Held-Out)

To prevent any benchmark leakage, I ran the exact `FP8` `Blind 8K` schedule (`R0: 2 × 4K`, `R1: 2 × 8K`, `R2: 2 × 8K`, `temperature = 0.6`, `top_p = 0.95`) with per-token `logprobs = 5` and full Lean 4.9.0 + Mathlib v4.9.0 verification on two disjoint splits:

- **Train (`miniF2F-valid`, `244` theorems):** `195 / 244` (`79.9%`) solved in `60.9m` (`728` attempts, `2.87M` tokens; `175` in R0, `+18` in R1, `+2` in R2).
- **Held-out test (`miniF2F-test`, `244` theorems):** `178 / 244` (`73.0%`) solved in `86.1m` (`836` attempts, `3.66M` tokens; `142` in R0, `+30` in R1, `+6` in R2; `124.0` verified theorems/GPU-hr).

I then ran a single BF16 prefill pass over `Goedel-Prover-V2-8B` to extract last-token hidden states at five layers (`12, 18, 24, 30, 35` out of `36`) and trained L2-regularised logistic regression probes strictly on `miniF2F-valid` (selecting regularisation and layer strictly via 5-fold theorem-grouped CV on `valid`, zero test peeking) for two decisions:

1. **Task A (`Abort@2K`):** Given a rollout that has reached `2,048` generated tokens (`n_train = 498`, `n_test = 646`), predict whether continuing to `8K` will yield a kernel-verified proof.
2. **Task B (`Give-Up after R0`):** Given an R0-unsolved theorem (`n_train = 69`, `n_test = 102`), predict whether spending `R1 + R2` (`4 × 8K` attempts) will solve it.

## Predictive Accuracy and Cross-Family Generalisation

| Feature Family | Task A: `Abort@2K` AUROC (`n=646`) | Task A: Brier | Cross-Family `MATH-D → Olympiad` (`n=344`) | Task B: `Give-Up R0` AUROC (`n=102`) |
| :--- | :-: | :-: | :-: | :-: |
| Surface / Lean text features | `0.727` | `0.129` | `0.587` | `0.647` |
| Token uncertainty (`logprob` + top-5 entropy) | `0.764` | `0.133` | `0.693` | `0.625` |
| Surface + Token uncertainty | `0.791` | **`0.125`** | — | `0.679` |
| Hidden-state linear probe (valid-CV layer) | `0.777` *(L18)* | `0.126` | **`0.717`** *(L18)* | `0.649` *(L12)* |
| **Combined (`Surface + Uncertainty + Hidden`)** | **`0.804`** | `0.126` | — | **`0.694`** |

Three patterns stand out:

1. **Internal activations survive distribution shift where surface features collapse.** Training only on `MATH-D` rollouts (`n = 152`) and testing strictly on unseen competition families (`AMC`, `AIME`, `IMO`, `n = 344`), surface features (backtrack keywords, `</think>` presence, line counts) collapsed to **`0.587` AUROC**, barely above random guessing. Token uncertainty held at **`0.693`**, and the Layer-18 hidden-state probe transferred best at **`0.717` AUROC (`+13.0 pp` over surface text)**.
2. **Middle layers know more than the final layer.** Across both tasks, linear probes peaked in the middle third of the 36-layer transformer (`Layer 12` and `Layer 18`) and degraded monotonically toward the output layer: on Task A, `Layer 12` (`0.786`) and `Layer 18` (`0.777`) beat `Layer 24` (`0.728`), `Layer 30` (`0.721`), and `Layer 35` (`0.727`); on Task B, `Layer 12` (`0.649`) beat `Layer 35` (`0.597`). The model's internal signal of whether a proof plan is on track lives in mid-network representations and gets partially washed out by next-token projection.
3. **Combining all three signals wins on both tasks** (`0.804` AUROC on `Abort@2K`, `0.694` AUROC on `Give-Up R0`).

<figure>
<svg viewBox="0 0 640 278" width="640" height="278" role="img" aria-label="Cost-quality Pareto frontier on held-out miniF2F-test and layer-wise hidden-state AUROC profile" xmlns="http://www.w3.org/2000/svg">
  <style>
    .ttl { font: 600 10.5px "IBM Plex Mono", ui-monospace, monospace; fill: #111111; }
    .ax  { font: 9.5px "IBM Plex Mono", ui-monospace, monospace; fill: #555555; }
    .leg { font: 9.5px "IBM Plex Mono", ui-monospace, monospace; fill: #111111; }
    .ann { font: 9px "IBM Plex Mono", ui-monospace, monospace; fill: #1a3e7a; }
  </style>
  <line x1="48" y1="14" x2="66" y2="14" stroke="#1a3e7a" stroke-width="2.3"/>
  <circle cx="57" cy="14" r="2.4" fill="#1a3e7a"/>
  <text x="72" y="17.5" class="leg">Combined</text>
  <line x1="142" y1="14" x2="160" y2="14" stroke="#2d6a4f" stroke-width="1.8"/>
  <circle cx="151" cy="14" r="2.2" fill="#2d6a4f"/>
  <text x="166" y="17.5" class="leg">Hidden-state</text>
  <line x1="258" y1="14" x2="276" y2="14" stroke="#8b5a2b" stroke-width="1.6" stroke-dasharray="4,2"/>
  <text x="282" y="17.5" class="leg">Uncertainty</text>
  <line x1="370" y1="14" x2="388" y2="14" stroke="#888888" stroke-width="1.5" stroke-dasharray="2,2"/>
  <text x="394" y="17.5" class="leg">Surface only</text>
  <text x="48" y="37" class="ttl">A. Held-out miniF2F-test Pareto frontier</text>
  <text x="418" y="37" class="ttl">B. Probe AUROC by layer (L/36)</text>
  <line x1="48" y1="224" x2="358" y2="224" stroke="#999999" stroke-width="1"/>
  <line x1="48" y1="48" x2="48" y2="224" stroke="#999999" stroke-width="1"/>
  <text x="42" y="227" text-anchor="end" class="ax">140</text>
  <line x1="48" y1="180" x2="358" y2="180" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="42" y="183" text-anchor="end" class="ax">150</text>
  <line x1="48" y1="136" x2="358" y2="136" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="42" y="139" text-anchor="end" class="ax">160</text>
  <line x1="48" y1="92" x2="358" y2="92" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="42" y="95" text-anchor="end" class="ax">170</text>
  <line x1="48" y1="48" x2="358" y2="48" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="42" y="51" text-anchor="end" class="ax">180</text>
  <text x="68" y="240" text-anchor="middle" class="ax">30m</text>
  <text x="160" y="240" text-anchor="middle" class="ax">50m</text>
  <text x="252" y="240" text-anchor="middle" class="ax">70m</text>
  <text x="344" y="240" text-anchor="middle" class="ax">90m</text>
  <text x="203" y="258" text-anchor="middle" class="ax">Total GPU + Lean wall-clock time (244 theorems)</text>
  <polyline fill="none" stroke="#888888" stroke-width="1.5" stroke-dasharray="2,2" points="61.1,215.2 62.7,206.4 78.0,188.8 80.5,180.0 90.6,162.4 102.6,158.0 110.1,153.6 118.6,127.2 139.9,122.8 140.7,118.4 168.0,114.0 169.2,105.2 213.2,87.6 263.4,83.2 326.2,56.8"/>
  <polyline fill="none" stroke="#8b5a2b" stroke-width="1.6" stroke-dasharray="4,2" points="61.9,206.4 76.0,175.6 89.5,144.8 107.7,136.0 121.2,127.2 143.9,118.4 155.8,109.6 185.3,92.0 217.5,83.2 227.3,78.8 266.1,61.2 326.2,56.8"/>
  <polyline fill="none" stroke="#2d6a4f" stroke-width="1.8" points="46.7,215.2 58.9,206.4 69.5,193.2 86.0,175.6 87.8,166.8 104.7,149.2 109.3,144.8 130.6,127.2 151.9,118.4 153.6,109.6 183.2,105.2 185.8,92.0 216.0,78.8 257.3,65.6 326.2,56.8"/>
  <polyline fill="none" stroke="#1a3e7a" stroke-width="2.3" points="43.0,224.0 60.2,210.8 62.2,171.2 74.7,149.2 97.1,144.8 99.9,122.8 122.5,105.2 142.6,92.0 176.5,83.2 207.0,70.0 253.1,61.2 326.2,56.8"/>
  <circle cx="142.6" cy="92.0" r="3" fill="#1a3e7a"/>
  <circle cx="207.0" cy="70.0" r="3" fill="#1a3e7a"/>
  <circle cx="253.1" cy="61.2" r="3" fill="#1a3e7a"/>
  <circle cx="326.2" cy="56.8" r="3.2" fill="#111111"/>
  <text x="195" y="61" text-anchor="middle" class="ann">175 (-30.1%)</text>
  <text x="355" y="49" text-anchor="end" class="ax">Blind 8K (178)</text>
  <line x1="418" y1="223.5" x2="624" y2="223.5" stroke="#999999" stroke-width="1"/>
  <line x1="418" y1="48" x2="418" y2="223.5" stroke="#999999" stroke-width="1"/>
  <text x="412" y="226.5" text-anchor="end" class="ax">0.55</text>
  <line x1="418" y1="165" x2="624" y2="165" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="412" y="168" text-anchor="end" class="ax">0.65</text>
  <line x1="418" y1="106.5" x2="624" y2="106.5" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="412" y="109.5" text-anchor="end" class="ax">0.75</text>
  <line x1="418" y1="48" x2="624" y2="48" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="412" y="51" text-anchor="end" class="ax">0.85</text>
  <text x="438" y="240" text-anchor="middle" class="ax">L12</text>
  <text x="480" y="240" text-anchor="middle" class="ax">L18</text>
  <text x="522" y="240" text-anchor="middle" class="ax">L24</text>
  <text x="564" y="240" text-anchor="middle" class="ax">L30</text>
  <text x="606" y="240" text-anchor="middle" class="ax">L35</text>
  <text x="522" y="258" text-anchor="middle" class="ax">Transformer layer (Qwen3-8B)</text>
  <polyline fill="none" stroke="#1a3e7a" stroke-width="2.1" points="438,85.7 480,90.5 522,119.3 564,123.3 606,120.2"/>
  <circle cx="438" cy="85.7" r="2.8" fill="#1a3e7a"/>
  <circle cx="480" cy="90.5" r="2.8" fill="#1a3e7a"/>
  <circle cx="522" cy="119.3" r="2.8" fill="#1a3e7a"/>
  <circle cx="564" cy="123.3" r="2.8" fill="#1a3e7a"/>
  <circle cx="606" cy="120.2" r="2.8" fill="#1a3e7a"/>
  <text x="462" y="79" class="ann">Task A (Abort@2K)</text>
  <polyline fill="none" stroke="#2d6a4f" stroke-width="1.8" stroke-dasharray="3,2" points="438,165.4 480,167.8 522,179.6 564,180.6 606,195.9"/>
  <circle cx="438" cy="165.4" r="2.5" fill="#2d6a4f"/>
  <circle cx="480" cy="167.8" r="2.5" fill="#2d6a4f"/>
  <circle cx="522" cy="179.6" r="2.5" fill="#2d6a4f"/>
  <circle cx="564" cy="180.6" r="2.5" fill="#2d6a4f"/>
  <circle cx="606" cy="195.9" r="2.5" fill="#2d6a4f"/>
  <text x="454" y="159" class="ax">Task B (Give-Up R0)</text>
</svg>
<figcaption>Figure 1. Left: held-out miniF2F-test solve count versus wall-clock compute for controllers trained strictly on miniF2F-valid. Right: test AUROC of linear probes across transformer layers, peaking in middle layers (L12–L18) and decaying toward L35.</figcaption>
</figure>

## Held-Out Cost-Quality Frontier (`miniF2F-test`)

Deploying the frozen `miniF2F-valid` controllers on held-out `miniF2F-test` with exact measured generation and Lean 4.9.0 verification times:

| Policy (frozen `valid` controller on `test`) | Solved (`244`) | Retention | Wall Time | Compute Saved | Verified Theorems / GPU-hr |
| :--- | :-: | :-: | :-: | :-: | :-: |
| `Blind 8K` *(baseline)* | **`178`** (`73.0%`) | `100.0%` | `86.1m` | `0.0%` | `124.0` |
| Surface-only (`qb = 0.20, qa = 0.00`) | `172` (`70.5%`) | `96.6%` | `72.5m` | `15.9%` | `142.4` |
| Uncertainty-only (`qb = 0.00, qa = 0.20`) | `177` (`72.5%`) | `99.4%` | `73.1m` | `15.2%` | `145.3` |
| Hidden-state only (`qb = 0.20, qa = 0.20`) | `173` (`70.9%`) | `97.2%` | `62.2m` | `27.8%` | `167.0` |
| **Combined (`qb = 0.20, qa = 0.00`)** | **`177`** (`72.5%`) | **`99.4%`** | **`70.2m`** | **`18.5%`** | **`151.2`** (`+21.9%`) |
| **Combined (`qb = 0.20, qa = 0.20`)** | **`175`** (`71.7%`) | **`98.3%`** | **`60.2m`** | **`30.1%`** | **`174.4`** (`+40.6%`) |
| **Combined (`qb = 0.20, qa = 0.50`)** | **`170`** (`69.7%`) | `95.5%` | **`46.2m`** | **`46.3%`** | **`220.7`** (`+78.0%`) |

Two takeaways stand out. First, **surface-only heuristics fail at high solve retention**: dropping just the bottom 20% of R0-unsolved theorems by surface features already loses `6` solvable theorems (`178 → 172`), whereas the combined controller loses only **`1` theorem (`178 → 177`) while cutting `18.5%` of total wall-clock time**. Second, combining theorem-level give-up with mid-rollout `Abort@2K` saves **`30.1%` of GPU + Lean wall-clock time at `98.3%` retention (`175/244`, `+40.6%` verified theorems per GPU-hour)**, and matches Memo 04's `Repair 8K` (`170/244`) in `46.2m` instead of `94.0m`.

## Practical Takeaway

A prover's middle layers already carry a transferable signal of whether an ongoing reasoning trace will converge, well before the model finishes generating or hits a compiler error. Attaching a tiny linear probe (`4,096` floats, negligible CPU cost) plus running token-entropy tracking lets you abort hopeless rollouts at `2K` tokens and stop throwing rounds at unrecoverable theorems, reclaiming roughly a third of test-time compute at nearly unchanged solve rate.

## References

1. Kári Rögnvaldsson, Chenhao Sun, Jasper Dekoninck, and Martin Vechev (2026). *Optimizing the Cost-Quality Tradeoff of Agentic Theorem Provers in Lean.* [arXiv:2606.04883](https://arxiv.org/abs/2606.04883).
2. Amrith Setlur, Matthew Yang, Charlie Snell, Jeremiah Greer, Ian Wu, Virginia Smith, Max Simchowitz, and Aviral Kumar (2026). *e3: Learning to Explore Enables Extrapolation of Test-Time Compute for LLMs.* ICLR 2026.
3. Charlie Snell, Jaehoon Lee, Kelvin Xu, and Aviral Kumar (2025). *Scaling LLM Test-Time Compute Optimally can be More Effective than Scaling Model Parameters.* ICLR 2025. [arXiv:2408.03314](https://arxiv.org/abs/2408.03314).
4. Yong Lin, Shange Tang, Bohan Lyu, et al. (2025). *Goedel-Prover-V2: Scaling Formal Theorem Proving with Scaffolded Data Synthesis and Self-Correction.* [arXiv:2508.03613](https://arxiv.org/abs/2508.03613).
5. Kunhao Zheng, Jesse Michael Han, and Stanislas Polu (2022). *miniF2F: a cross-system benchmark for formal Olympiad-level mathematics.* ICLR 2022. [arXiv:2109.00110](https://arxiv.org/abs/2109.00110).
