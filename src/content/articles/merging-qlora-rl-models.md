---
title: "Why Merging a 4-Bit QLoRA RL Model Back to 4-Bit Fails"
description: "Merging a 102 MB verifiable-physics RL adapter back into its 4-bit base drops test accuracy from 69.9% to 2.6%. Merging the same adapter into BF16 and quantising back to 4-bit preserves 75.1%—while quantising to 8-bit drops it to 24.6%."
author: "blrcompute"
pubDate: 2026-12-20
displayDate: "December 2026"
subject: "Local AI & Quantisation"
readingTime: "4 min"
draft: false
---

Reinforcement learning changes a language model's weights only slightly. When we post-trained a 14B model with verifiable physics rewards on a single 48 GB Mac, the combined SFT+RL LoRA adapter had a relative norm of `0.92%` against the base weights, and the RL stage accounted for only `4.2%` of that update (`~0.04%` of base weight norm). Only four weights in ten million moved by half a 4-bit quantisation step or more.

This raises a practical question for local AI: **does rounding weights to 4 or 8 bits erase what RL taught the model?**

Testing five deployment paths against a deterministic physics verifier gives an answer that is sharper—and less intuitive—than "4-bit is too coarse."

## Experimental Setup

We started from `Qwen3-14B` in 4-bit affine MLX format (`group_size=64`) on an Apple M4 Pro (48 GB) and trained a BF16 LoRA adapter (`rank=32`, top 16 transformer layers, `112` linear modules, `102 MB` on disk). Following [RLVP](https://arxiv.org/abs/2607.10474), the model is given a partial differential equation and must write a Python solver. No LLM grades the output: each generated program runs in an isolated subprocess and is scored against verified numerical reference trajectories across 8 PDE families (1D advection, viscous Burgers, 1D/2D reaction–diffusion, diffusion–sorption, 2D Darcy flow, 2D shallow water, and 2D incompressible Navier–Stokes).

- **SFT (`sft-adapter-v2`):** supervised fine-tuning on curated multi-scheme teacher solvers.
- **SFT + RL:** 80 steps of on-policy GRPO (4.9 hours) with continuous trajectory rewards, keeping the 102 MB BF16 SFT adapter snapshot as an exact $\pi_{\text{ref}}$ KL anchor.

All numbers below come from a held-out test split: **8 PDEs × 16 sampled solvers × 8 hidden test cases (`1,024` solver evaluations per condition)** at temperature `0.7` and `max_tokens=2048`. A run passes when range-normalised RMSE is at most `1%` (`<= 1e-2`).

## Results

Untuned `Qwen3-14B-4bit` scores `0%` `pass@1` on validation. On the held-out test split, merging the exact same 102 MB LoRA adapter in different ways produces a striking four-corner split:

| Adapter | Merge Path | Base Shift vs 4-Bit Train Base | Update Kept (`all` / `RL`) | Valid Code | `pass@1` (`1e-2`) | `pass@1` (`1e-3`) |
| :--- | :--- | :-: | :-: | :-: | :-: | :-: |
| SFT | Unfused BF16 LoRA (`+102 MB`) | `0.0%` | `100%` | `64.4%` | `52.8%` | `42.2%` |
| SFT | `4-bit base + LoRA → 4-bit` | `3.4%` | `17%` | `19.0%` | **`2.5%`** | `2.3%` |
| SFT | `BF16 base + LoRA → 4-bit` | `0.3%` | `99.7%` | `62.6%` | `45.7%` | `34.8%` |
| SFT + RL | Unfused BF16 LoRA (`+102 MB`) | `0.0%` | `100% / 100%` | `78.0%` | **`69.9%`** | `56.2%` |
| SFT + RL | `4-bit base + LoRA → 4-bit` | `3.4%` | `16.9% / 15.8%` | `24.2%` | **`2.6%`** | `1.9%` |
| SFT + RL | `4-bit base + LoRA → 8-bit` | `0.4%` | `96.8% / 98.0%` | `79.3%` | **`73.9%`** | `61.0%` |
| SFT + RL | `BF16 base + LoRA → 4-bit` | `0.3%` | `99.7% / 99.6%` | `80.2%` | **`75.1%`** | `59.1%` |
| SFT + RL | `BF16 base + LoRA → 8-bit` | `9.4%` | `99.99% / 99.98%` | `47.5%` | **`24.6%`** | `22.7%` |

*(Update kept is the weight-space projection $\langle \Delta W_{\text{merged}}, \Delta W \rangle / \|\Delta W\|_F^2$ across all 112 LoRA layers. Base shift is $\|B_{\text{merge}} - B_{\text{train}}\|_F / \|W_{\text{BF16}}\|_F$.)*

## Three Mechanisms Behind the Numbers

### 1. Dead-zone collapse (`4-bit + LoRA → 4-bit`: `2.6%`)

On a pre-quantised 4-bit base, every weight starts at the exact centre of its quantisation bin. Adding a sub-step update $|\Delta w| \ll s/2$ rarely crosses a bin boundary, so rounding back to 4 bits snaps `99.99996%` of weights back to where they started (`16.9%` of the update survives; `15.8%` of the RL part). Both SFT (`2.5%`) and RL (`2.6%`) are erased.

### 2. Natural dithering (`BF16 + LoRA → 4-bit`: `75.1%`)

Merging the exact same adapter into the continuous BF16 `Qwen3-14B` weights and quantising once to 4 bits reverses the outcome completely. Continuous BF16 weights have roughly uniform fractional remainders inside each 4-bit bin $[-s/2, s/2]$. That remainder acts as natural dithering: a small update $\Delta w$ pushes a fraction $|\Delta w|/s$ of weights across a bin boundary by $\pm s$, giving an unbiased change in expectation:

$$\mathbb{E}\big[Q_4(w + \Delta w) - Q_4(w)\big] = \operatorname{sign}(\Delta w)\cdot s \cdot \frac{|\Delta w|}{s} = \Delta w$$

Empirically, `99.7%` of the full update and `99.6%` of the tiny RL delta survive in projection. Although element-wise rounding noise is `25.1×` larger than the RL delta, it is zero-mean and averages out across wide matrix multiplications (`d = 5120`). Crucially, the RL gain over SFT survives intact: `45.7% → 75.1%` (`+29.4 pp`), matching unfused performance (`69.9%` within sampling noise) with zero extra file size.

### 3. Co-adaptation mismatch (`BF16 + LoRA → 8-bit`: `24.6%`)

The most counter-intuitive row is the last one: merging into BF16 and quantising to *higher-precision* 8 bits cuts accuracy by two-thirds (`75.1% → 24.6%`), collapsing 1D Burgers and 2D Navier–Stokes to `0%`.

The reason is base-precision mismatch. `Q_4(W_BF16)` lands within `0.34%` of the 4-bit base the adapter was trained on, whereas `Q_8(W_BF16)` differs from that 4-bit training base by **`9.38%`**—more than `10×` the norm of the entire LoRA update. A QLoRA adapter co-adapts to the quantisation residuals of its 4-bit base; moving it onto a higher-precision base breaks that co-adaptation even though `99.99%` of $\Delta W$ is preserved. By contrast, upcasting only the 112 merged LoRA layers on top of the 4-bit base (`4-bit → 8-bit`) keeps the base matched (`0.4%` shift) and retains `73.9%`.

## Practical Rule & Scope

For deploying a 4-bit QLoRA RL model:

- **Do not** fuse directly onto the 4-bit base (`4-bit → 4-bit`, `2.6%`).
- **Do not** merge a 4-bit-trained adapter into BF16 and serve it at 8-bit or BF16 expecting higher accuracy (`24.6%`).
- **Do** one of three things: keep the `102 MB` BF16 adapter unfused (`69.9%`), upcast only the merged LoRA layers on the 4-bit base (`73.9%`), or merge into the BF16 base and quantise *back to the 4-bit training precision* (`75.1%`).

**Caveats.** These measurements cover one 14B model family, affine group-64 quantisation, and in-distribution PDE families where RL yielded a `+17 pp` gain over SFT. Whether out-of-distribution generalisation is more sensitive to the `25×` zero-mean dithering noise—and how full-BF16 RL adapters behave under post-training quantisation—remains open for follow-up work.
