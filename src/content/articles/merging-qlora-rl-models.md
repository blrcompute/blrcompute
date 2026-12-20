---
title: "Why Merging a 4-Bit QLoRA RL Model Back to 4-Bit Fails"
description: "Merging a 4-bit QLoRA RL adapter back into its 4-bit base collapses accuracy from 69.9% to 2.6%. Merging into BF16 and re-quantising to 4-bit preserves 75.1%—while quantising to 8-bit drops it to 24.6%."
author: "blrcompute"
pubDate: 2026-12-20
displayDate: "December 2026"
subject: "Local AI & Quantisation"
readingTime: "3 min"
draft: false
---

Reinforcement learning barely moves a model's weights. When we post-trained a 14B model with verifiable physics rewards on a single 48 GB Mac, the RL stage changed weights by only `~0.04%` (`4.2%` of the combined SFT+RL adapter)—just four weights in ten million moved by half a 4-bit quantisation step.

Naturally, merging that 102 MB adapter back into its 4-bit base wiped out test accuracy, dropping it from **`69.9%` to `2.6%`**. It looked like 4-bit rounding had erased RL.

**It hadn't.** Merging the exact same adapter into the full-precision BF16 base and quantising *back to 4-bit* kept **`75.1%`**—preserving the full RL gain over SFT (`45.7% → 75.1%`). Yet quantising that same BF16 merge to *higher-precision 8-bit* cut accuracy to **`24.6%`**, three times worse than 4-bit.

The bottleneck is not 4-bit precision. It is **how** the adapter is merged.

## How We Measured It

We trained a BF16 LoRA adapter (`rank=32`, top 16 layers, `112` modules, `102 MB`) on `Qwen3-14B` in 4-bit affine MLX format (`group_size=64`) on an Apple M4 Pro. Following [RLVP](https://arxiv.org/abs/2607.10474), the model writes Python solvers for 8 partial differential equations (advection, Burgers, 1D/2D reaction–diffusion, diffusion–sorption, Darcy flow, shallow water, and 2D incompressible Navier–Stokes). Each solver runs in an isolated sandbox and passes if its range-normalised RMSE against a verified numerical reference is `<= 1%`. No LLM judges the output.

We compared SFT alone against SFT followed by 80 steps of GRPO (4.9 hours) on a held-out test split: **8 PDEs × 16 sampled solvers × 8 hidden test cases (`1,024` runs per condition; `8,192` total)** at `temperature=0.7` and `max_tokens=2048`. Untuned `Qwen3-14B-4bit` scores `0%` on validation.

## Results

| Adapter | Merge Path | Shift from 4-Bit Base | Update Kept (`all` / `RL`) | Valid | `pass@1` (`<= 1%`) | `pass@1` (`<= 0.1%`) |
| :--- | :--- | :-: | :-: | :-: | :-: | :-: |
| SFT | Unfused BF16 LoRA (`+102 MB`) | `0.0%` | `100%` | `64.4%` | `52.8%` | `42.2%` |
| SFT | `4-bit base + LoRA → 4-bit` | `3.4%` | `17%` | `19.0%` | **`2.5%`** | `2.3%` |
| SFT | `BF16 base + LoRA → 4-bit` | `0.3%` | `99.7%` | `62.6%` | `45.7%` | `34.8%` |
| SFT + RL | Unfused BF16 LoRA (`+102 MB`) | `0.0%` | `100% / 100%` | `78.0%` | **`69.9%`** | `56.2%` |
| SFT + RL | `4-bit base + LoRA → 4-bit` | `3.4%` | `16.9% / 15.8%` | `24.2%` | **`2.6%`** | `1.9%` |
| SFT + RL | `4-bit base + LoRA → 8-bit` | `0.4%` | `96.8% / 98.0%` | `79.3%` | **`73.9%`** | `61.0%` |
| SFT + RL | `BF16 base + LoRA → 4-bit` | `0.3%` | `99.7% / 99.6%` | `80.2%` | **`75.1%`** | `59.1%` |
| SFT + RL | `BF16 base + LoRA → 8-bit` | `9.4%` | `99.99% / 99.98%` | `47.5%` | **`24.6%`** | `22.7%` |

*(Update kept is the weight-space projection $\langle \Delta W_{\text{merged}}, \Delta W \rangle / \|\Delta W\|_F^2$ across all 112 LoRA layers. Shift is $\|B_{\text{merge}} - B_{\text{train}}\|_F / \|W_{\text{BF16}}\|_F$.)*

## Why This Happens

1. **Dead-zone collapse (`4-bit → 4-bit`: `2.6%`).** On a 4-bit base, every weight starts at the exact centre of its quantisation bin. Almost every LoRA delta is smaller than half a step, so rounding back snaps `99.99996%` of weights to where they started (`16.9%` of the update survives; `15.8%` of RL). Both SFT and RL vanish.

2. **Natural dithering (`BF16 → 4-bit`: `75.1%`).** Continuous BF16 weights sit roughly uniformly across each 4-bit bin $[-s/2, s/2]$. Adding a tiny $\Delta w$ tips a fraction $|\Delta w|/s$ of weights across a bin boundary by $\pm s$, making rounding unbiased in expectation:

   $$\mathbb{E}\big[Q_4(w + \Delta w) - Q_4(w)\big] = \Delta w$$

   Empirically, `99.7%` of the full update and `99.6%` of the tiny RL delta survive in projection. Even though per-weight rounding noise is `25×` larger than the RL update, it is zero-mean and averages out across wide dot products (`d = 5120`), while `Q_4(BF16)` lands within `0.34%` of the 4-bit training base. The full RL lift over SFT survives (`45.7% → 75.1%`).

3. **Co-adaptation mismatch (`BF16 → 8-bit`: `24.6%`).** More bits can hurt. Although 8-bit preserves `99.99%` of $\Delta W$, `Q_8(BF16)` differs from the 4-bit training base by `9.38%`—over `10×` the norm of the entire adapter. Moving a 4-bit-trained QLoRA adapter onto an 8-bit base breaks its co-adaptation to 4-bit quantisation residuals (1D Burgers and 2D Navier–Stokes both fall to `0%`). Upcasting *only* the 112 merged LoRA layers on the 4-bit base (`4-bit → 8-bit`) keeps the base aligned (`0.4%` shift) and retains `73.9%`.

## Practical Takeaway

When shipping a 4-bit QLoRA RL model:

- **Avoid** fusing onto the 4-bit base (`2.6%`) or merging into BF16 and serving at 8-bit (`24.6%`).
- **Use** one of three safe options: merge into the BF16 base and quantise *back to 4-bit* (`75.1%`, single file, zero size overhead), upcast only the merged LoRA layers on the 4-bit base (`73.9%`), or keep the `102 MB` BF16 adapter unfused (`69.9%`).

**Scope.** These results cover one 14B model family, affine group-64 quantisation, and in-distribution PDE families. Whether out-of-distribution generalisation is more sensitive to `25×` zero-mean dithering noise—and how full-BF16 RL checkpoints behave under post-training quantisation—remains open.
