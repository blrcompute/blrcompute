---
title: "Fixing 4-Bit QLoRA Merging Without BF16 Weights"
description: "Testing fixed-grid stochastic rounding directly on MLX 4-bit weights: a 20-line merge rescues test pass@1 from 0.1% to 69.9% mean across two seeds (75.3% / 64.5%), exposing real per-equation seed variance."
author: "BLR Compute"
pubDate: 2026-12-21
displayDate: "December 2026"
subject: "Local AI & Quantisation"
memoNumber: "02"
programme: efficient-intelligence
secondaryProgrammes:
  - scientific-computing
featured: true
featuredRank: 3
featuredSummary: "Applying unbiased stochastic rounding directly to packed 4-bit MLX weights recovers QLoRA RL test pass@1 on eight PDE solver tasks from 0.1% (nearest rounding) to 69.9% mean across two seeds (75.3% / 64.5%) in under two seconds, without BF16 base weights. Per-equation seed variance remains open."
readingTime: "4 min"
draft: false
---

In [the previous note](/articles/merging-qlora-rl-models/), merging a 102 MB [QLoRA](https://arxiv.org/abs/2305.14314) RL adapter into the 29.5 GB BF16 `Qwen3-14B` weights and quantising back to 4-bit rescued test accuracy from `2.6%` to `75.1%`. The mechanism was purely geometric: continuous BF16 weights sit unevenly across each 4-bit rounding bin and act as natural dithering.

Pulling down 30 GB of BF16 weights just to supply random sub-bin remainders for a 102 MB adapter felt backwards. If dithering is all BF16 was contributing, explicit [stochastic rounding](https://arxiv.org/abs/1502.02551) directly on the 4-bit integer grid should do the same job in seconds with zero BF16 weights.

## The Control That Confirmed the Dead Zone

Before trying stochastic rounding, one loose end from the previous run was checked: standard `4-bit → 4-bit` merging refits `(scales, biases)` per group, shifting the base weights by `3.4%` even at $\Delta W = 0$. What happens if the base checkpoint's `(scales, biases)` remain completely frozen, $\Delta W / s_g$ is added directly in integer grid units `{0..15}`, and the result is rounded to nearest?

It didn't help; it wiped the model out even more completely. Across all 112 LoRA layers, only `0.00004%` of integers flipped (4 in 10 million), `0.00%` of the update survived, and held-out test `pass@1` dropped to **`0.1%`** (`pass@16 = 1.6%`, `24m 30s`). Even the `2.6%` under standard 4-bit requantisation had just been accidental dithering from scale-refit jitter.

## Fixed-Grid Stochastic Rounding in MLX

Replacing `mx.round` with unbiased stochastic rounding on the packed 4-bit nibbles takes about twenty lines of MLX (`mlx 0.32.5`) and runs on any affine 4-bit `QuantizedLinear` layer with a LoRA adapter attached:

```python
import mlx.core as mx
import mlx.nn as nn

def unpack_u4(w_u32: mx.array) -> mx.array:
    shifts = mx.arange(0, 32, 4, dtype=mx.uint32)
    return ((w_u32[..., None] >> shifts) & 0xF).reshape(*w_u32.shape[:-1], -1)

def pack_u4(q: mx.array) -> mx.array:
    shifts = mx.arange(0, 32, 4, dtype=mx.uint32)
    return mx.sum((q.astype(mx.uint32) & 0xF).reshape(*q.shape[:-1], -1, 8) << shifts, axis=-1)

def merge_4bit_stochastic(mod, rng_key: mx.array) -> tuple[nn.QuantizedLinear, float]:
    base = mod.linear  # affine 4-bit QuantizedLinear
    q = unpack_u4(base.weight)
    scales = mx.repeat(base.scales.astype(mx.float32), base.group_size, axis=-1)
    delta = (mod.scale * (mod.lora_b.T @ mod.lora_a.T)).astype(mx.float32)

    safe_s = mx.where(mx.abs(scales) > 1e-12, scales, 1.0)
    q_cont = mx.clip(q.astype(mx.float32) + mx.where(mx.abs(scales) > 1e-12, delta / safe_s, 0.0), 0.0, 15.0)
    q_lo = mx.floor(q_cont)
    q_new = (q_lo + (mx.random.uniform(shape=q_cont.shape, key=rng_key) < (q_cont - q_lo))).astype(mx.uint32)

    out_dim, packed_in = base.weight.shape
    merged = nn.QuantizedLinear(packed_in * 8, out_dim, bias=("bias" in base),
                                group_size=base.group_size, bits=4, mode="affine")
    merged.weight, merged.scales, merged.biases = pack_u4(q_new), base.scales, base.biases
    if "bias" in base:
        merged.bias = base.bias
    return merged, float(mx.mean(q_new != q).item())
```

Every unadapted layer, every group scale and bias, and `97.82%` of the integers inside the 112 LoRA layers stay bit-for-bit identical. Merging all 112 layers of `Qwen3-14B-4bit` takes under two seconds on an M4 Pro. Weight-space projection across all 112 layers kept `97.8%` of the combined update and `97.9%` of the RL delta (the missing `~2.1%` is boundary clipping at `q = 0` and `q = 15`), with `4.81×` relative rounding error (`23.6×` on the RL part), slightly tighter than `BF16 → 4-bit`'s `5.12×`.

## Held-Out Test Results (`n = 16`, `1,024` Runs per Condition)

Evaluated on the same 8 PDE test split (16 sampled solvers × 8 hidden cases, `temperature=0.7`, `max_tokens=2048`):

| Adapter | Merge Method | BF16 Base? | Weights Flipped | Update Kept (`all` / `RL`) | Valid | `pass@1` (`<= 1%`) | `pass@1` (`<= 0.1%`) | Wall Time |
| :--- | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| SFT | Unfused BF16 LoRA (`+102 MB`) | No | - | `100%` | `64.4%` | `52.8%` | `42.2%` | `25m 15s` |
| SFT | `BF16 → 4-bit` (previous note) | Yes (`30 GB`) | - | `99.7%` | `62.6%` | `45.7%` | `34.8%` | `28m 49s` |
| SFT | Fixed-grid stochastic `4-bit` (`seed=2026`) | **No** | `2.18%` | `97.8%` | `56.9%` | **`44.0%`** | `34.5%` | `26m 08s` |
| SFT + RL | Unfused BF16 LoRA (`+102 MB`) | No | - | `100% / 100%` | `78.0%` | **`69.9%`** | `56.2%` | `23m 16s` |
| SFT + RL | Requantise `4-bit → 4-bit` | No | - | `16.9% / 15.8%` | `24.2%` | `2.6%` | `1.9%` | `19m 22s` |
| SFT + RL | Fixed-grid nearest `4-bit` *(control)* | No | `0.00004%` | `0.0% / 0.01%` | `25.6%` | **`0.1%`** | `0.0%` | `24m 30s` |
| SFT + RL | `BF16 → 4-bit` (previous note) | Yes (`30 GB`) | - | `99.7% / 99.6%` | `80.2%` | **`75.1%`** | `59.1%` | `19m 50s` |
| SFT + RL | Fixed-grid stochastic `4-bit` (`seed=2026`) | **No** | **`2.18%`** | **`97.8% / 97.9%`** | **`78.3%`** | **`75.3%`** | **`60.3%`** | `23m 37s` |
| SFT + RL | Fixed-grid stochastic `4-bit` (`seed=2027`) | **No** | **`2.18%`** | `97.8% / 97.9%` | `73.6%` | **`64.5%`** | `53.5%` | `25m 40s` |

Across the two independent rounding seeds, SFT+RL averaged **`69.9%`** `pass@1` (`56.9%` strict `<= 0.1%`), right on top of the unfused BF16 adapter (`69.9%` / `56.2%`). Under the same `seed=2026` merge, SFT alone scored `44.0%` while SFT+RL reached `75.3%`, confirming the RL lift survives without touching BF16 weights.

<figure>
<svg viewBox="0 0 640 318" width="640" height="318" role="img" aria-label="Per-PDE pass@1 comparing fixed-grid nearest rounding against two stochastic rounding seeds" xmlns="http://www.w3.org/2000/svg">
  <style>
    .lbl { font: 11.5px "IBM Plex Mono", ui-monospace, monospace; fill: #24241f; }
    .ax  { font: 10px "IBM Plex Mono", ui-monospace, monospace; fill: #5c5a52; }
    .leg { font: 10.5px "IBM Plex Mono", ui-monospace, monospace; fill: #24241f; }
  </style>
  <circle cx="52" cy="16.5" r="4.2" fill="#f8f6ef" stroke="#24241f" stroke-width="1.5"/>
  <text x="62" y="20" class="leg">Unfused (69.9%)</text>
  <circle cx="192" cy="16.5" r="4.2" fill="#244e45"/>
  <text x="202" y="20" class="leg">Seed 2026 (75.3%)</text>
  <circle cx="348" cy="16.5" r="4.2" fill="#5e8c7f"/>
  <text x="358" y="20" class="leg">Seed 2027 (64.5%)</text>
  <path d="M500,13 L507,20 M507,13 L500,20" stroke="#9e3e2e" stroke-width="1.7"/>
  <text x="512" y="20" class="leg">Nearest (0.1%)</text>
  <line x1="168.0" y1="42" x2="168.0" y2="266" stroke="#b8b2a2" stroke-width="1" stroke-dasharray="none"/>
  <text x="168.0" y="282" text-anchor="middle" class="ax">0%</text>
  <line x1="280.0" y1="42" x2="280.0" y2="266" stroke="#dcd7ca" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="280.0" y="282" text-anchor="middle" class="ax">25%</text>
  <line x1="392.0" y1="42" x2="392.0" y2="266" stroke="#dcd7ca" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="392.0" y="282" text-anchor="middle" class="ax">50%</text>
  <line x1="504.0" y1="42" x2="504.0" y2="266" stroke="#dcd7ca" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="504.0" y="282" text-anchor="middle" class="ax">75%</text>
  <line x1="616.0" y1="42" x2="616.0" y2="266" stroke="#dcd7ca" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="616.0" y="282" text-anchor="middle" class="ax">100%</text>
  <text x="392.0" y="300" text-anchor="middle" class="ax">pass@1 at nRMSE ≤ 1% (connecting bar shows seed-to-seed spread)</text>
  <line x1="168" y1="56" x2="616" y2="56" stroke="#e7e3d7" stroke-width="1"/>
  <text x="158" y="60" text-anchor="end" class="lbl">1D advection</text>
  <line x1="560.0" y1="56" x2="605.5" y2="56" stroke="#244e45" stroke-width="2.2" opacity="0.45"/>
  <path d="M164.5,52.5 L171.5,59.5 M171.5,52.5 L164.5,59.5" stroke="#9e3e2e" stroke-width="1.6"/>
  <circle cx="588.0" cy="56.0" r="4.5" fill="#f8f6ef" stroke="#24241f" stroke-width="1.5"/>
  <circle cx="560.0" cy="56.0" r="3.9" fill="#5e8c7f"/>
  <circle cx="605.5" cy="56.0" r="3.9" fill="#244e45"/>
  <line x1="168" y1="84" x2="616" y2="84" stroke="#e7e3d7" stroke-width="1"/>
  <text x="158" y="88" text-anchor="end" class="lbl">1D diffusion–sorption</text>
  <line x1="336.0" y1="84" x2="588.0" y2="84" stroke="#244e45" stroke-width="2.2" opacity="0.45"/>
  <path d="M164.5,80.5 L171.5,87.5 M171.5,80.5 L164.5,87.5" stroke="#9e3e2e" stroke-width="1.6"/>
  <circle cx="560.0" cy="84.0" r="4.5" fill="#f8f6ef" stroke="#24241f" stroke-width="1.5"/>
  <circle cx="336.0" cy="84.0" r="3.9" fill="#5e8c7f"/>
  <circle cx="588.0" cy="84.0" r="3.9" fill="#244e45"/>
  <line x1="168" y1="112" x2="616" y2="112" stroke="#e7e3d7" stroke-width="1"/>
  <text x="158" y="116" text-anchor="end" class="lbl">2D reaction–diffusion</text>
  <line x1="581.0" y1="112" x2="602.0" y2="112" stroke="#244e45" stroke-width="2.2" opacity="0.45"/>
  <path d="M164.5,108.5 L171.5,115.5 M171.5,108.5 L164.5,115.5" stroke="#9e3e2e" stroke-width="1.6"/>
  <circle cx="525.0" cy="112.0" r="4.5" fill="#f8f6ef" stroke="#24241f" stroke-width="1.5"/>
  <circle cx="581.0" cy="112.0" r="3.9" fill="#5e8c7f"/>
  <circle cx="602.0" cy="112.0" r="3.9" fill="#244e45"/>
  <line x1="168" y1="140" x2="616" y2="140" stroke="#e7e3d7" stroke-width="1"/>
  <text x="158" y="144" text-anchor="end" class="lbl">2D Darcy flow</text>
  <line x1="476.0" y1="140" x2="504.0" y2="140" stroke="#244e45" stroke-width="2.2" opacity="0.45"/>
  <path d="M164.5,136.5 L171.5,143.5 M171.5,136.5 L164.5,143.5" stroke="#9e3e2e" stroke-width="1.6"/>
  <circle cx="532.0" cy="140.0" r="4.5" fill="#f8f6ef" stroke="#24241f" stroke-width="1.5"/>
  <circle cx="476.0" cy="140.0" r="3.9" fill="#5e8c7f"/>
  <circle cx="504.0" cy="140.0" r="3.9" fill="#244e45"/>
  <line x1="168" y1="168" x2="616" y2="168" stroke="#e7e3d7" stroke-width="1"/>
  <text x="158" y="172" text-anchor="end" class="lbl">1D Burgers</text>
  <line x1="455.0" y1="168" x2="553.0" y2="168" stroke="#244e45" stroke-width="2.2" opacity="0.45"/>
  <path d="M164.5,164.5 L171.5,171.5 M171.5,164.5 L164.5,171.5" stroke="#9e3e2e" stroke-width="1.6"/>
  <circle cx="486.5" cy="168.0" r="4.5" fill="#f8f6ef" stroke="#24241f" stroke-width="1.5"/>
  <circle cx="553.0" cy="168.0" r="3.9" fill="#5e8c7f"/>
  <circle cx="455.0" cy="168.0" r="3.9" fill="#244e45"/>
  <line x1="168" y1="196" x2="616" y2="196" stroke="#e7e3d7" stroke-width="1"/>
  <text x="158" y="200" text-anchor="end" class="lbl">2D Navier–Stokes</text>
  <line x1="392.0" y1="196" x2="476.0" y2="196" stroke="#244e45" stroke-width="2.2" opacity="0.45"/>
  <path d="M164.5,192.5 L171.5,199.5 M171.5,192.5 L164.5,199.5" stroke="#9e3e2e" stroke-width="1.6"/>
  <circle cx="448.0" cy="196.0" r="4.5" fill="#f8f6ef" stroke="#24241f" stroke-width="1.5"/>
  <circle cx="392.0" cy="196.0" r="3.9" fill="#5e8c7f"/>
  <circle cx="476.0" cy="196.0" r="3.9" fill="#244e45"/>
  <line x1="168" y1="224" x2="616" y2="224" stroke="#e7e3d7" stroke-width="1"/>
  <text x="158" y="228" text-anchor="end" class="lbl">1D reaction–diffusion</text>
  <line x1="476.0" y1="224" x2="476.0" y2="224" stroke="#244e45" stroke-width="2.2" opacity="0.45"/>
  <path d="M168.0,220.5 L175.0,227.5 M175.0,220.5 L168.0,227.5" stroke="#9e3e2e" stroke-width="1.6"/>
  <circle cx="374.5" cy="224.0" r="4.5" fill="#f8f6ef" stroke="#24241f" stroke-width="1.5"/>
  <circle cx="476.0" cy="224.0" r="3.9" fill="#5e8c7f"/>
  <circle cx="476.0" cy="224.0" r="3.9" fill="#244e45"/>
  <line x1="168" y1="252" x2="616" y2="252" stroke="#e7e3d7" stroke-width="1"/>
  <text x="158" y="256" text-anchor="end" class="lbl">2D shallow water</text>
  <line x1="280.0" y1="252" x2="336.0" y2="252" stroke="#244e45" stroke-width="2.2" opacity="0.45"/>
  <path d="M164.5,248.5 L171.5,255.5 M171.5,248.5 L164.5,255.5" stroke="#9e3e2e" stroke-width="1.6"/>
  <circle cx="336.0" cy="252.0" r="4.5" fill="#f8f6ef" stroke="#24241f" stroke-width="1.5"/>
  <circle cx="280.0" cy="252.0" r="3.9" fill="#5e8c7f"/>
  <circle cx="336.0" cy="252.0" r="3.9" fill="#244e45"/>
</svg>
<figcaption>Figure 1. Per-PDE test pass@1 for fixed-grid nearest rounding (0.1%) versus two stochastic rounding seeds (75.3% and 64.5%). Seed 2027 dropped 56 points on 1D diffusion–sorption yet outperformed seed 2026 by 22 points on 1D Burgers.</figcaption>
</figure>

## What Still Isn't Explained: Seed Variance

The `10.8 pp` gap between `seed=2026` (`75.3%`) and `seed=2027` (`64.5%`) stood out once broken down per equation. It was not a globally "good" seed versus a "bad" seed: `seed=2027` actually *beat* `seed=2026` on `burgers1d` (`86%` vs `64%`, zero runtime crashes), while losing `56 pp` on `diffusion_sorption1d` (`38%` vs `94%`).

Checking the failing `diffusion_sorption1d` runs under `seed=2027` showed the same borderline off-by-one interior slicing bug that occasionally appeared even in the unfused model:

```text
ValueError: operands could not be broadcast together with shapes (62,) (61,)
ValueError: scipy sparse array classes do not support instantiation from a scalar
```

Stochastic rounding permanently freezes one `4.8×` (`23.6×` on the RL part) zero-mean noise draw into the weights. Even when the layer-wide projection is `97.8%` unbiased, a particular draw can nudge logit margins near a fragile token boundary (like slicing `62` vs `61` interior nodes) one way on one equation and the opposite way on another.

Practically, because the merge runs in under two seconds and touches zero BF16 weights, sampling 2–3 seeds and picking the best draw on a small validation set is cheap. Whether error-diffusion across columns (or an activation-weighted rounding objective like [GPTQ](https://arxiv.org/abs/2210.17323) applied only to the `2.2%` boundary weights) can eliminate that seed spread without a validation pass is still open.

## References

1. Suyog Gupta, Ankur Agrawal, Kailash Gopalakrishnan, and Pritish Narayanan (2015). *Deep Learning with Limited Numerical Precision.* ICML 2015. [arXiv:1502.02551](https://arxiv.org/abs/1502.02551).
2. Elias Frantar, Saleh Ashkboos, Torsten Hoefler, and Dan Alistarh (2023). *GPTQ: Accurate Post-Training Quantization for Generative Pre-trained Transformers.* ICLR 2023. [arXiv:2210.17323](https://arxiv.org/abs/2210.17323).
3. Tim Dettmers, Artidoro Pagnoni, Ari Holtzman, and Luke Zettlemoyer (2023). *QLoRA: Efficient Finetuning of Quantized LLMs.* NeurIPS 2023. [arXiv:2305.14314](https://arxiv.org/abs/2305.14314).
