---
title: "Does 4-Bit Quantisation Break Formal Proofs, or Beat BF16 Per Minute?"
description: "Across 9,760 Lean 4.9.0 kernel-verified proofs on miniF2F-test, FP8 is lossless and beats BF16 at every wall-clock budget, while NVFP4, MXFP4, and Hadamard-rotated MXFP4 drop 3.1–5.2 points on pass@1 and never beat FP8 per minute."
author: "BLR Compute"
pubDate: 2026-12-22
displayDate: "December 2026"
subject: "Formal Math & Quantisation"
memoNumber: "03"
programme: efficient-intelligence
secondaryProgrammes:
  - formal-reasoning
readingTime: "4 min"
draft: false
---

Formal theorem proving is an unforgiving test of low-precision inference. Unlike open-ended prose, where a slightly degraded logit distribution still reads fluently, a single wrong tactic or dropped hypothesis makes the Lean 4 kernel reject the entire proof. Yet theorem proving is also a test-time search problem: if a 4-bit model runs faster and frees GPU memory for a larger KV cache, extra proof attempts per minute might still win on wall-clock time even at lower per-sample accuracy.

To test both halves of that trade-off without calibration or fine-tuning confounds, **[`Goedel-LM/Goedel-Prover-V2-8B`](https://arxiv.org/abs/2508.03613)** (`Qwen3ForCausalLM`, `15.27 GiB` in BF16) was evaluated across five precisions quantised online from the exact same BF16 checkpoint on a single 33 GB Hopper GPU (`vLLM 0.35.0`, FlashAttention 3):

1. **`BF16`**: unquantised 16-bit baseline (`15.27 GiB` weights).
2. **`FP8`**: 8-bit W8A8 per-tensor static weights with dynamic FP8 activations (`9.06 GiB`, CUTLASS FP8 Tensor Cores).
3. **`NVFP4`**: 4-bit W4A16 weight-only FP4 with block-16 FP8 scales and BF16 activations (`6.84 GiB`).
4. **`MXFP4`**: 4-bit [Microscaling FP4](https://arxiv.org/abs/2310.10537) with block-32 E8M0 shared exponents and dynamic FP8 activations (`5.79 GiB`).
5. **`MXFP4-H32`**: `MXFP4` plus a 32-wide online orthonormal Hadamard rotation (`6.32 GiB`), testing whether [QuaRot](https://arxiv.org/abs/2404.00456)-style outlier spreading rescues 4-bit reasoning.

Every precision ran all **244 canonical [`miniF2F-test`](https://arxiv.org/abs/2109.00110)** theorems at `n = 8` samples (`temperature = 0.6`, `top_p = 0.95`, `max_tokens = 4096`, `seed = 2026`), giving `1,952` proofs per precision and **`9,760` proofs (`27.62M` generated tokens)** in total. Each completion was audited strictly after `</think>` against the real **Lean 4.9.0 + Mathlib v4.9.0** kernel with static bans on `sorry`/`admit`/`axiom`/`native_decide`, exact theorem-header matching, and `#print axioms` verification allowing only standard axioms (`propext`, `Classical.choice`, `Quot.sound`).

The short answer: **4-bit does not collapse formal proving, but it drops a clean `3.1–5.2 pp` on `pass@1` and loses to `FP8` at every fixed wall-clock budget. `FP8` is the clear winner per minute.**

## Iso-Sample Accuracy and Throughput (`244 × 8` Proofs)

| Precision | Weights | KV Cache (`6K` ctx) | `agg tok/s` | `s / att` (gen+ver) | `pass@1` (`Δ vs BF16`, `p`) | `pass@4` | `pass@8` (`solved`) | `trunc` |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| `BF16` | `15.27 GiB` | `~95K` tok | `1,019.5` | `3.38s` | **`52.05%`** | `66.17%` | **`71.31%`** (`174/244`) | `26.7%` |
| **`FP8`** | `9.06 GiB` | `132K` tok | `1,335.1` (`1.31×`) | `2.72s` (`1.24×`) | **`52.00%`** (`-0.05 pp`, `p=1.00`) | **`66.68%`** | `70.08%` (`171/244`) | **`26.3%`** |
| `NVFP4` | `6.84 GiB` | `147K` tok | `1,116.3` (`1.09×`) | `3.14s` (`1.08×`) | `48.98%` (`-3.07 pp`, `p=0.0027`) | `62.65%` | `66.39%` (`162/244`) | `28.2%` |
| `MXFP4` | `5.79 GiB` | `155K` tok | **`1,405.5`** (`1.38×`) | **`2.62s`** (`1.29×`) | `48.57%` (`-3.48 pp`, `p=0.0002`) | `62.14%` | `67.62%` (`165/244`) | `27.9%` |
| `MXFP4-H32` | `6.32 GiB` | `150K` tok | `1,277.9` (`1.25×`) | `2.81s` (`1.20×`) | `46.82%` (`-5.23 pp`, `p=0.0001`) | `62.48%` | `66.39%` (`162/244`) | `31.7%` |

*Paired two-sided permutation `p`-values over 244 theorems (`10,000` sign flips). `s / att` includes amortised GPU generation plus parallel Lean 4.9.0 kernel verification.*

Three things stand out immediately:

1. **`FP8` is statistically indistinguishable from `BF16`, and beats `BF16` at every time budget from `3s` to `30s`.** Cutting weights from `15.27 GiB` to `9.06 GiB` expands KV-cache capacity by ~`40%` and unlocks native Hopper FP8 Tensor Cores, lifting throughput `1.31×` (`1.24×` end-to-end after Lean verification). In empirical iso-wall-clock curves (200 random attempt-order permutations per theorem), `FP8` leads `BF16` by **`+4.1 pp` at `3s`** (`40.8%` vs `36.7%`), **`+3.3 pp` at `5s`** (`52.3%` vs `49.0%`), **`+3.2 pp` at `10s`** (`62.6%` vs `59.4%`), and **`+3.0 pp` at `15s`** (`66.4%` vs `63.4%`). Only once all 8 samples finish (`45s+`) does `BF16` edge ahead by three theorems (`174` vs `171`, `p = 0.605`).
2. **4-bit cannot buy back its accuracy loss with throughput on Hopper.** Because Hopper lacks native FP4 Tensor Cores, weight-only `NVFP4` dequantises to BF16 and runs *slower* than `FP8` (`1,116` vs `1,335 tok/s`). `MXFP4` feeds FP8 Tensor Cores and reaches `1,405.5 tok/s` (`1.38×` over BF16), yet that is only `1.05×` faster than `FP8`. Add a fixed `~0.6s/attempt` Lean verification cost (Amdahl's Law) and slightly longer 4-bit chains of thought (`2,849` vs `2,773` mean tokens), and `MXFP4` edges `BF16` only at `3–5s` (`39.9%` vs `36.7%`, `49.8%` vs `49.0%`), falls behind `BF16` from `8s` onward (`55.6%` vs `56.6%`), and trails `FP8` everywhere. On Blackwell hardware with native FP4 Tensor Cores, a `~2×` decode speedup could push `MXFP4` past `BF16` at short budgets, though Lean verification latency still caps the end-to-end gain.
3. **Online Hadamard rotation (`MXFP4-H32`) hurt instead of helping.** Compared to plain `MXFP4`, adding a 32-wide Hadamard transform dropped `pass@1` another `1.74 pp` (`48.57% → 46.82%`, `p = 0.091`), cut throughput by `9%` (`1,405.5 → 1,277.9 tok/s`), and pushed `4,096`-token truncation up from `27.9%` to `31.7%`.

<figure>
<svg viewBox="0 0 640 278" width="640" height="278" role="img" aria-label="Iso-wall-clock theorem solve rates and difficulty-stratified pass@1 across five precisions on miniF2F-test" xmlns="http://www.w3.org/2000/svg">
  <style>
    .ttl { font: 600 10.5px "IBM Plex Mono", ui-monospace, monospace; fill: #24241f; }
    .ax  { font: 9.5px "IBM Plex Mono", ui-monospace, monospace; fill: #5c5a52; }
    .leg { font: 9.5px "IBM Plex Mono", ui-monospace, monospace; fill: #24241f; }
    .ann { font: 9px "IBM Plex Mono", ui-monospace, monospace; fill: #244e45; }
  </style>
  <line x1="48" y1="14" x2="66" y2="14" stroke="#244e45" stroke-width="2.2"/>
  <circle cx="57" cy="14" r="2.4" fill="#244e45"/>
  <text x="72" y="17.5" class="leg">FP8 (W8A8)</text>
  <line x1="158" y1="14" x2="176" y2="14" stroke="#24241f" stroke-width="1.9" stroke-dasharray="4,3"/>
  <circle cx="167" cy="14" r="2.4" fill="#24241f"/>
  <text x="182" y="17.5" class="leg">BF16</text>
  <line x1="232" y1="14" x2="250" y2="14" stroke="#8b6f47" stroke-width="1.6"/>
  <circle cx="241" cy="14" r="2.4" fill="#8b6f47"/>
  <text x="256" y="17.5" class="leg">MXFP4</text>
  <line x1="316" y1="14" x2="334" y2="14" stroke="#6d8f85" stroke-width="1.5" stroke-dasharray="2,2"/>
  <circle cx="325" cy="14" r="2.4" fill="#6d8f85"/>
  <text x="340" y="17.5" class="leg">NVFP4</text>
  <line x1="400" y1="14" x2="418" y2="14" stroke="#9e3e2e" stroke-width="1.5"/>
  <circle cx="409" cy="14" r="2.4" fill="#9e3e2e"/>
  <text x="424" y="17.5" class="leg">MXFP4-H32</text>
  <text x="48" y="37" class="ttl">A. Iso-wall-clock solved % (GPU + Lean verify)</text>
  <text x="416" y="37" class="ttl">B. pass@1 by pooled difficulty</text>
  <line x1="48.0" y1="202.0" x2="354.0" y2="202.0" stroke="#dcd7ca" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="42.0" y="205.0" text-anchor="end" class="ax">40%</text>
  <line x1="48.0" y1="158.0" x2="354.0" y2="158.0" stroke="#dcd7ca" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="42.0" y="161.0" text-anchor="end" class="ax">50%</text>
  <line x1="48.0" y1="114.0" x2="354.0" y2="114.0" stroke="#dcd7ca" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="42.0" y="117.0" text-anchor="end" class="ax">60%</text>
  <line x1="48.0" y1="70.0" x2="354.0" y2="70.0" stroke="#dcd7ca" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="42.0" y="73.0" text-anchor="end" class="ax">70%</text>
  <line x1="48.0" y1="224.0" x2="354.0" y2="224.0" stroke="#b8b2a2" stroke-width="1"/>
  <line x1="48.0" y1="48.0" x2="48.0" y2="224.0" stroke="#b8b2a2" stroke-width="1"/>
  <line x1="82.0" y1="224.0" x2="82.0" y2="228.0" stroke="#b8b2a2" stroke-width="1"/>
  <text x="82.0" y="240.0" text-anchor="middle" class="ax">5s</text>
  <line x1="116.0" y1="224.0" x2="116.0" y2="228.0" stroke="#b8b2a2" stroke-width="1"/>
  <text x="116.0" y="240.0" text-anchor="middle" class="ax">10s</text>
  <line x1="150.0" y1="224.0" x2="150.0" y2="228.0" stroke="#b8b2a2" stroke-width="1"/>
  <text x="150.0" y="240.0" text-anchor="middle" class="ax">15s</text>
  <line x1="184.0" y1="224.0" x2="184.0" y2="228.0" stroke="#b8b2a2" stroke-width="1"/>
  <text x="184.0" y="240.0" text-anchor="middle" class="ax">20s</text>
  <line x1="252.0" y1="224.0" x2="252.0" y2="228.0" stroke="#b8b2a2" stroke-width="1"/>
  <text x="252.0" y="240.0" text-anchor="middle" class="ax">30s</text>
  <line x1="354.0" y1="224.0" x2="354.0" y2="228.0" stroke="#b8b2a2" stroke-width="1"/>
  <text x="354.0" y="240.0" text-anchor="middle" class="ax">45s</text>
  <text x="201.0" y="258.0" text-anchor="middle" class="ax">Wall-clock budget per theorem</text>
  <polyline fill="none" stroke="#9e3e2e" stroke-width="1.5" points="68.4,212.6 82.0,168.1 102.4,136.0 116.0,123.2 150.0,104.8 184.0,95.5 218.0,89.8 252.0,86.3 354.0,85.8"/>
  <circle cx="68.4" cy="212.6" r="2.4" fill="#9e3e2e"/>
  <circle cx="116.0" cy="123.2" r="2.4" fill="#9e3e2e"/>
  <circle cx="184.0" cy="95.5" r="2.4" fill="#9e3e2e"/>
  <circle cx="354.0" cy="85.8" r="2.4" fill="#9e3e2e"/>
  <polyline fill="none" stroke="#6d8f85" stroke-width="1.5" stroke-dasharray="2,2" points="68.4,214.8 82.0,168.6 102.4,134.7 116.0,125.4 150.0,107.8 184.0,98.6 218.0,92.9 252.0,88.9 354.0,86.3"/>
  <circle cx="68.4" cy="214.8" r="2.4" fill="#6d8f85"/>
  <circle cx="116.0" cy="125.4" r="2.4" fill="#6d8f85"/>
  <circle cx="184.0" cy="98.6" r="2.4" fill="#6d8f85"/>
  <circle cx="354.0" cy="86.3" r="2.4" fill="#6d8f85"/>
  <polyline fill="none" stroke="#8b6f47" stroke-width="1.6" points="68.4,202.4 82.0,158.9 102.4,133.4 116.0,121.0 150.0,103.0 184.0,92.4 218.0,85.0 252.0,81.9 354.0,80.6"/>
  <circle cx="68.4" cy="202.4" r="2.4" fill="#8b6f47"/>
  <circle cx="116.0" cy="121.0" r="2.4" fill="#8b6f47"/>
  <circle cx="184.0" cy="92.4" r="2.4" fill="#8b6f47"/>
  <circle cx="354.0" cy="80.6" r="2.4" fill="#8b6f47"/>
  <polyline fill="none" stroke="#24241f" stroke-width="1.9" stroke-dasharray="4,3" points="68.4,216.5 82.0,162.4 102.4,129.0 116.0,116.6 150.0,99.0 184.0,86.7 218.0,79.2 252.0,72.2 354.0,64.3"/>
  <circle cx="68.4" cy="216.5" r="2.4" fill="#24241f"/>
  <circle cx="116.0" cy="116.6" r="2.4" fill="#24241f"/>
  <circle cx="184.0" cy="86.7" r="2.4" fill="#24241f"/>
  <circle cx="354.0" cy="64.3" r="2.4" fill="#24241f"/>
  <polyline fill="none" stroke="#244e45" stroke-width="2.2" points="68.4,198.5 82.0,147.9 102.4,114.9 116.0,102.6 150.0,85.8 184.0,77.0 218.0,72.6 252.0,70.9 354.0,70.0"/>
  <circle cx="68.4" cy="198.5" r="2.4" fill="#244e45"/>
  <circle cx="116.0" cy="102.6" r="2.4" fill="#244e45"/>
  <circle cx="184.0" cy="77.0" r="2.4" fill="#244e45"/>
  <circle cx="354.0" cy="70.0" r="2.4" fill="#244e45"/>
  <text x="116.0" y="92.0" text-anchor="middle" class="ann">+3.2 pp at 10s</text>
  <line x1="416.0" y1="224.0" x2="624.0" y2="224.0" stroke="#b8b2a2" stroke-width="1"/>
  <text x="410.0" y="227.0" text-anchor="end" class="ax">0%</text>
  <line x1="416.0" y1="180.0" x2="624.0" y2="180.0" stroke="#dcd7ca" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="410.0" y="183.0" text-anchor="end" class="ax">25%</text>
  <line x1="416.0" y1="136.0" x2="624.0" y2="136.0" stroke="#dcd7ca" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="410.0" y="139.0" text-anchor="end" class="ax">50%</text>
  <line x1="416.0" y1="92.0" x2="624.0" y2="92.0" stroke="#dcd7ca" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="410.0" y="95.0" text-anchor="end" class="ax">75%</text>
  <line x1="416.0" y1="48.0" x2="624.0" y2="48.0" stroke="#dcd7ca" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="410.0" y="51.0" text-anchor="end" class="ax">100%</text>
  <line x1="416.0" y1="48.0" x2="416.0" y2="224.0" stroke="#b8b2a2" stroke-width="1"/>
  <line x1="446.0" y1="48.0" x2="446.0" y2="224.0" stroke="#e7e3d7" stroke-width="1"/>
  <text x="446.0" y="238.0" text-anchor="middle" class="ax">Easy</text>
  <text x="446.0" y="250.0" text-anchor="middle" class="ax">(n=98)</text>
  <line x1="520.0" y1="48.0" x2="520.0" y2="224.0" stroke="#e7e3d7" stroke-width="1"/>
  <text x="520.0" y="238.0" text-anchor="middle" class="ax">Medium</text>
  <text x="520.0" y="250.0" text-anchor="middle" class="ax">(n=49)</text>
  <line x1="594.0" y1="48.0" x2="594.0" y2="224.0" stroke="#e7e3d7" stroke-width="1"/>
  <text x="594.0" y="238.0" text-anchor="middle" class="ax">Hard</text>
  <text x="594.0" y="250.0" text-anchor="middle" class="ax">(n=35)</text>
  <polyline fill="none" stroke="#9e3e2e" stroke-width="1.5" points="446.0,64.5 520.0,145.5 594.0,205.7"/>
  <circle cx="446.0" cy="64.5" r="2.8" fill="#9e3e2e"/>
  <circle cx="520.0" cy="145.5" r="2.8" fill="#9e3e2e"/>
  <circle cx="594.0" cy="205.7" r="2.8" fill="#9e3e2e"/>
  <polyline fill="none" stroke="#6d8f85" stroke-width="1.5" stroke-dasharray="2,2" points="446.0,60.1 520.0,135.1 594.0,206.4"/>
  <circle cx="446.0" cy="60.1" r="2.8" fill="#6d8f85"/>
  <circle cx="520.0" cy="135.1" r="2.8" fill="#6d8f85"/>
  <circle cx="594.0" cy="206.4" r="2.8" fill="#6d8f85"/>
  <polyline fill="none" stroke="#8b6f47" stroke-width="1.6" points="446.0,58.0 520.0,140.6 594.0,209.6"/>
  <circle cx="446.0" cy="58.0" r="2.8" fill="#8b6f47"/>
  <circle cx="520.0" cy="140.6" r="2.8" fill="#8b6f47"/>
  <circle cx="594.0" cy="209.6" r="2.8" fill="#8b6f47"/>
  <polyline fill="none" stroke="#24241f" stroke-width="1.9" stroke-dasharray="4,3" points="446.0,57.5 520.0,118.6 594.0,199.5"/>
  <circle cx="446.0" cy="57.5" r="2.8" fill="#24241f"/>
  <circle cx="520.0" cy="118.6" r="2.8" fill="#24241f"/>
  <circle cx="594.0" cy="199.5" r="2.8" fill="#24241f"/>
  <polyline fill="none" stroke="#244e45" stroke-width="2.2" points="446.0,58.0 520.0,123.5 594.0,191.3"/>
  <circle cx="446.0" cy="58.0" r="2.8" fill="#244e45"/>
  <circle cx="520.0" cy="123.5" r="2.8" fill="#244e45"/>
  <circle cx="594.0" cy="191.3" r="2.8" fill="#244e45"/>
</svg>
<figcaption>Figure 1. Left: empirical iso-wall-clock solve rates across 244 miniF2F-test theorems (GPU generation plus Lean 4.9.0 verification); FP8 dominates every budget through 30s. Right: pass@1 stratified by pooled solve count across all 40 attempts per theorem (avoiding single-baseline regression-to-the-mean), showing 4-bit losses concentrated on medium and hard proofs.</figcaption>
</figure>

## Where 4-Bit Fails: Reasoning Exhaustion, Not Broken Syntax

A common intuition is that 4-bit quantisation breaks formal code by corrupting syntax or hallucinating Mathlib lemma names. Across all `9,760` proofs, the Lean 4 kernel rules that out completely:

- **Zero syntax errors** (`0 / 9,760`) across every precision.
- **Hallucinated identifiers (`unknown_identifier`) stayed below `0.6%`** and did not rise under 4-bit (`11` in `BF16`, `10` in `FP8`, `8` in `NVFP4`, `4` in `MXFP4`, `10` in `MXFP4-H32`). Type mismatches stayed flat (`6` in `BF16` vs `8–9` in `NVFP4`/`MXFP4`).
- **Passing proofs were short (`1,728–1,800` tokens across all precisions), while failing proofs averaged `3,849–3,909` tokens.** Almost all `60–102` extra failures per 4-bit run landed in three reasoning-exhaustion buckets: running out of the `4,096`-token budget inside `<think>` (`521` in `BF16` → `545` in `MXFP4`, `551` in `NVFP4`, `618` in `MXFP4-H32`), giving up with `sorry` (`238` → `294` in `MXFP4`), or emitting a tactic script with `unsolved_goals` (`76` → `97` in `NVFP4`).

That mechanism explains the difficulty cliff in Figure 1B. Grouping theorems by their **pooled** solve rate across all `40` attempts (`5` precisions × `8` samples) to avoid regression-to-the-mean:

- **Easy (`31–40/40`, `n = 98`):** `BF16` (`94.6%`), `FP8` (`94.3%`), `NVFP4` (`93.1%`), and `MXFP4` (`94.3%`) are nearly tied, and every precision proves `98/98`.
- **Medium (`11–30/40`, `n = 49`):** `BF16` (`59.9%`) and `FP8` (`57.1%`) pull cleanly away from `NVFP4` (`50.5%`), `MXFP4` (`47.4%`), and `MXFP4-H32` (`44.6%`).
- **Hard (`1–10/40`, `n = 35`):** `BF16` proves `27/35` and `FP8` proves `25/35`, while `NVFP4` (`15/35`), `MXFP4` (`18/35`), and `MXFP4-H32` (`17/35`) lose roughly a third to nearly half of the hardest solvable theorems. The same split appears by exogenous competition tier: `MATH-D` (`n = 130`) drops `2.0–3.1 pp` under `NVFP4`/`MXFP4`, while `AMC 12` (`n = 45`) drops ~`8 pp` (`28.6% → 20.6%–20.8%`).

## Practical Takeaway

If you are running an 8B formal prover under a wall-clock budget, **run `FP8`, not `BF16` and not 4-bit**. `FP8` preserves `BF16`'s reasoning depth on medium and hard theorems (`-0.05 pp` `pass@1`), cuts weight memory by `41%`, and solves more theorems per minute at every budget up to `30s`. Save 4-bit (`MXFP4` or `NVFP4`) strictly for when VRAM is the hard constraint, accepting that the cost is not malformed Lean syntax, but `3–5 pp` of extra meandering and abandoned proofs on the hardest problems.

## References

1. Yong Lin, Shange Tang, Bohan Lyu, et al. (2025). *Goedel-Prover-V2: Scaling Formal Theorem Proving with Scaffolded Data Synthesis and Self-Correction.* [arXiv:2508.03613](https://arxiv.org/abs/2508.03613).
2. Kunhao Zheng, Jesse Michael Han, and Stanislas Polu (2022). *miniF2F: a cross-system benchmark for formal Olympiad-level mathematics.* ICLR 2022. [arXiv:2109.00110](https://arxiv.org/abs/2109.00110).
3. Bita Darvish Rouhani, Ritchie Zhao, Ankit More, et al. (2023). *Microscaling Data Formats for Deep Learning.* [arXiv:2310.10537](https://arxiv.org/abs/2310.10537).
4. Saleh Ashkboos, Amirkeivan Mohtashami, Maximilian L. Croci, et al. (2024). *QuaRot: Outlier-Free 4-Bit Inference in Rotated LLMs.* NeurIPS 2024. [arXiv:2404.00456](https://arxiv.org/abs/2404.00456).
