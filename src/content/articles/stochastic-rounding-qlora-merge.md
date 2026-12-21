---
title: "Fixing 4-Bit QLoRA Merging Without BF16 Weights"
description: "Five lines of stochastic rounding directly on the 4-bit quantisation grid rescue a merged QLoRA RL model from 0.1% to 69.9% mean pass@1 (75.3% / 64.5% across two seeds)—matching unfused accuracy without downloading the 30 GB BF16 base."
author: "blrcompute"
pubDate: 2026-12-21
displayDate: "December 2026"
subject: "Local AI & Quantisation"
readingTime: "3 min"
draft: false
---

In [our previous note](/articles/merging-qlora-rl-models/), we showed that merging a 4-bit QLoRA RL adapter back into its 4-bit base collapses accuracy from **`69.9%` to `2.6%`**, whereas merging into the 30 GB BF16 base and quantising back to 4-bit preserves **`75.1%`**.

The reason was geometric: continuous BF16 weights sit unevenly inside each 4-bit rounding bin and act as natural dithering, whereas already-quantised 4-bit weights sit at the dead centre of every bin and snap sub-step updates straight back to zero.

That immediately suggests a direct fix: **what if we supply the dithering explicitly on the 4-bit grid via stochastic rounding—without ever touching the BF16 base weights?**

## The 5-Line Algorithm

In affine 4-bit quantisation (`group_size=64`), every weight $w_i$ is stored as an integer $q_i \in \{0, \dots, 15\}$ with group scale $s_g$ and bias $b_g$: $w_i = b_g + s_g q_i$.

Instead of dequantising to floats and re-fitting $(s_g, b_g)$ (which alone shifts weights by `3.4%` even at $\Delta W = 0$), keep the base model's `(scales, biases)` completely fixed and apply the LoRA delta $\Delta W = \alpha B A$ directly in integer grid units:

```python
q_cont = clip(q + delta / scales_full, 0.0, 15.0)
q_lo   = floor(q_cont)
prob   = q_cont - q_lo
q_new  = q_lo + (uniform_0_1(q_cont.shape) < prob)
```

For every interior bin, $\mathbb{E}[s_g(q_{\text{new}} - q)] = \Delta w_i$ **exactly**. Only weights with non-zero $|\Delta w_i|/s_g$ have any chance of flipping; every unadapted layer, every group scale, and `97.8%` of integers inside the LoRA layers remain bit-for-bit untouched. Merging all 112 LoRA layers of a 14B model takes under two seconds on a laptop and requires zero BF16 weights.

## Held-Out Test Results

We tested this on the exact same `Qwen3-14B` (`4-bit` affine, `102 MB` BF16 LoRA) verifiable-physics benchmark from our previous note: **8 PDEs × 16 sampled solvers × 8 hidden test cases (`1,024` sandbox runs per condition)**, passing at range-normalised RMSE `<= 1%`.

| Adapter | Merge Method | BF16 Base? | Weights Flipped | Update Kept (`all` / `RL`) | Valid | `pass@1` (`<= 1%`) | `pass@1` (`<= 0.1%`) |
| :--- | :--- | :-: | :-: | :-: | :-: | :-: | :-: |
| SFT | Unfused BF16 LoRA (`+102 MB`) | No | — | `100%` | `64.4%` | `52.8%` | `42.2%` |
| SFT | `BF16 → 4-bit` (previous note) | Yes (`30 GB`) | — | `99.7%` | `62.6%` | `45.7%` | `34.8%` |
| SFT | **Fixed-grid stochastic `4-bit`** (`seed=2026`) | **No** | `2.18%` | `97.8%` | `56.9%` | **`44.0%`** | `34.5%` |
| SFT + RL | Unfused BF16 LoRA (`+102 MB`) | No | — | `100% / 100%` | `78.0%` | **`69.9%`** | `56.2%` |
| SFT + RL | Requantise `4-bit → 4-bit` | No | — | `16.9% / 15.8%` | `24.2%` | `2.6%` | `1.9%` |
| SFT + RL | **Fixed-grid nearest `4-bit`** *(control)* | No | `0.00004%` | `0.0% / 0.01%` | `25.6%` | **`0.1%`** | `0.0%` |
| SFT + RL | `BF16 → 4-bit` (previous note) | Yes (`30 GB`) | — | `99.7% / 99.6%` | `80.2%` | **`75.1%`** | `59.1%` |
| SFT + RL | **Fixed-grid stochastic `4-bit`** (`seed=2026`) | **No** | **`2.18%`** | **`97.8% / 97.9%`** | **`78.3%`** | **`75.3%`** | **`60.3%`** |
| SFT + RL | **Fixed-grid stochastic `4-bit`** (`seed=2027`) | **No** | **`2.18%`** | `97.8% / 97.9%` | `73.6%` | **`64.5%`** | `53.5%` |

## What the Numbers Show

1. **Deterministic fixed-grid merging is a total dead zone (`0.1%`).** Holding `(scales, biases)` fixed and rounding to nearest flips just `4` weights in `10 million` (`0.00004%`), retains `0.00%` of the update, and drops `pass@1` to **`0.1%`** (`pass@16 = 1.6%`). This confirms the `2.6%` seen under standard 4-bit requantisation was merely accidental dithering from scale-refit jitter.
2. **Stochastic rounding recovers full unfused accuracy directly on the 4-bit weights.** Flipping `2.18%` of integers retains **`97.8%`** of the combined update and **`97.9%`** of the RL delta (the remaining `~2.1%` is boundary clipping at `q = 0` and `q = 15`), with `4.81×` rounding error—slightly *lower* than `BF16 → 4-bit`'s `5.12×`. Across two independent rounding seeds, `pass@1` averages **`69.9%`** (`75.3%` and `64.5%`; `56.9%` strict `<= 0.1%`), matching the unfused BF16 adapter (`69.9%` / `56.2%`).
3. **The RL gain over SFT survives intact.** Under the same `seed=2026` stochastic merge, SFT alone scores `44.0%` (nearly identical to `BF16 → 4-bit`'s `45.7%`), while SFT + RL jumps to `75.3%` (`+31.3 pp`, or `+25.9 pp` against the two-seed RL mean).
4. **Rounding-seed variance is real.** The two random seeds differed by `10.8 pp` (`75.3%` vs `64.5%`, driven mostly by one equation, 1D diffusion–sorption: `94%` vs `38%`), because each draw permanently freezes a `4.8×` (`23.6×` on the RL part) zero-mean noise pattern into the 4-bit weights.

## Practical Takeaway

If you fine-tuned a 4-bit QLoRA model with RL and want a single standalone 4-bit checkpoint **without downloading or storing BF16 base weights**, replace round-to-nearest with fixed-grid stochastic rounding. Because the merge takes under two seconds, you can sample 2–3 rounding seeds and pick the best one on a small validation set—recovering full unfused accuracy at zero extra memory or disk cost.
