---
title: "Why Merging a 4-Bit QLoRA RL Model Back to 4-Bit Fails"
description: "An investigation on an Apple M4 Pro: merging a 102 MB physics-RL adapter into its 4-bit base collapsed test pass@1 from 69.9% to 2.6%, merging into BF16 and re-quantising to 4-bit kept 75.1%, and quantising to 8-bit dropped it to 24.6%."
author: "BLR Compute"
pubDate: 2026-12-20
displayDate: "December 2026"
subject: "Local AI & Quantisation"
memoNumber: "01"
programme: scientific-computing
secondaryProgrammes:
  - efficient-intelligence
readingTime: "4 min"
draft: false
---

While post-training [`Qwen3-14B`](https://arxiv.org/abs/2505.09388) (`mlx-community/Qwen3-14B-4bit`, affine `group_size=64`) with verifiable physics rewards on an Apple M4 Pro (48 GB, macOS 26.1, `mlx 0.32.5`, `mlx-lm 0.32.2`), exporting a single merged checkpoint ran into an unexpected failure mode.

The setup followed [RLVP](https://arxiv.org/abs/2607.10474): a BF16 [QLoRA](https://arxiv.org/abs/2305.14314) adapter (`rank=32`, top 16 transformer layers, `112` linear modules, `102 MB` on disk) trained first with supervised fine-tuning (`sft-adapter-v2`) and then 80 steps of on-policy [GRPO](https://arxiv.org/abs/2402.03300) (4.9 hours) to write NumPy/SciPy solvers for 8 partial differential equations from [PDEBench](https://arxiv.org/abs/2210.07182): 1D advection, Burgers, 1D/2D reaction–diffusion, diffusion–sorption, 2D Darcy flow, shallow water, and 2D incompressible Navier–Stokes. Each generated program runs in an isolated subprocess and passes if its range-normalised RMSE against a verified reference is `<= 1%`.

Untuned `Qwen3-14B-4bit` scored `0%` on validation. After SFT and RL, the unfused adapter reached `69.9%` `pass@1` on a held-out test split (8 PDEs × 16 sampled solvers × 8 hidden cases = `1,024` sandbox runs per condition, `temperature=0.7`, `max_tokens=2048`; roughly 19–29 minutes per full pass).

Merging the adapter back into the 4-bit base weights (`4-bit + LoRA → 4-bit`) collapsed test accuracy from **`69.9%` to `2.6%`**.

## First Assumption, and Why It Broke

The obvious first hypothesis was straightforward: RL barely moves weights, so 4-bit rounding must have wiped the RL signal out. Measuring the adapter norm across all 112 layers seemed to confirm it: the combined SFT+RL delta had a relative Frobenius norm of `0.92%` against the base weights, the RL portion alone was `4.2%` of that (`~0.04%` of base norm), and only `4.18 × 10⁻⁷` of weights moved by half a 4-bit step or more. After merging back to 4 bits, only `16.9%` of the update (`15.8%` of the RL part) remained in projection.

Then a 3-line sanity check complicated the story. Re-quantising `mlx-community/Qwen3-14B-4bit` with **no adapter at all** ($\Delta W = 0$) moved the weights by `3.43%` relative norm (`3.74×` larger than the entire SFT+RL update), whereas a second re-quantisation pass drifted `0.0%`. The collapse was not clean 4-bit rounding; it was double-quantisation on a pre-quantised grid.

To isolate single-pass quantisation, the 29.5 GB BF16 `Qwen/Qwen3-14B` weights were loaded, the exact same 102 MB LoRA adapter was fused in BF16 layer-by-layer, and the full model (`282` layers) was quantised once to 4-bit, and also to 8-bit under the expectation that higher precision would be strictly better.

The 4-bit run came back at **`75.1%` `pass@1`**. The 8-bit run (more bits, same adapter) crashed to **`24.6%`**:

```text
Applied quantised merge: bits=8 scope=all lora_layers=112 total_quantised=282
[test] advection1d              | valid=0.94 | p@1=0.26 | p@16=1.00 | gen=91.8s
[test] burgers1d                | valid=0.38 | p@1=0.00 | p@16=0.00 | gen=123.5s
[test] diffusion_sorption1d     | valid=0.45 | p@1=0.06 | p@16=1.00 | gen=126.0s
[test] incompressible_ns2d      | valid=0.00 | p@1=0.00 | p@16=0.00 | gen=279.7s
```

Inspecting the saved `BF16 → 8-bit` completions showed the model had not collapsed into gibberish; it still wrote fluent `<analysis>` blocks, then slipped into elementary array bugs (`ValueError: operands could not be broadcast together with shapes (2,64) (2,33)` on `burgers1d`, mixing `rfft` wavenumbers with real-space grids).

## Full Held-Out Test Matrix (`8,192` Runs)

To separate SFT retention from RL-delta retention, the same merge paths were evaluated on `sft-adapter-v2` as well:

| Adapter | Merge Path | Base Shift vs 4-Bit Train Base | Update Kept (`all` / `RL`) | Valid | `pass@1` (`<= 1%`) | `pass@1` (`<= 0.1%`) | Wall Time |
| :--- | :--- | :-: | :-: | :-: | :-: | :-: | :-: |
| SFT | Unfused BF16 LoRA (`+102 MB`) | `0.0%` | `100%` | `64.4%` | `52.8%` | `42.2%` | `25m 15s` |
| SFT | `4-bit base + LoRA → 4-bit` | `3.4%` | `17%` | `19.0%` | **`2.5%`** | `2.3%` | `22m 28s` |
| SFT | `BF16 base + LoRA → 4-bit` | `0.3%` | `99.7%` | `62.6%` | `45.7%` | `34.8%` | `28m 49s` |
| SFT + RL | Unfused BF16 LoRA (`+102 MB`) | `0.0%` | `100% / 100%` | `78.0%` | **`69.9%`** | `56.2%` | `23m 16s` |
| SFT + RL | `4-bit base + LoRA → 4-bit` | `3.4%` | `16.9% / 15.8%` | `24.2%` | **`2.6%`** | `1.9%` | `19m 22s` |
| SFT + RL | `4-bit base + LoRA → 8-bit` | `0.4%` | `96.8% / 98.0%` | `79.3%` | **`73.9%`** | `61.0%` | `19m 29s` |
| SFT + RL | `BF16 base + LoRA → 4-bit` | `0.3%` | `99.7% / 99.6%` | `80.2%` | **`75.1%`** | `59.1%` | `19m 50s` |
| SFT + RL | `BF16 base + LoRA → 8-bit` | `9.4%` | `99.99% / 99.98%` | `47.5%` | **`24.6%`** | `22.7%` | `22m 49s` |

*(Update kept is the projection $\langle \Delta W_{\text{merged}}, \Delta W \rangle / \|\Delta W\|_F^2$ across all 112 LoRA layers.)*

<figure>
<svg viewBox="0 0 640 318" width="640" height="318" role="img" aria-label="Per-PDE pass@1 accuracy across four merge paths on the held-out test split" xmlns="http://www.w3.org/2000/svg">
  <style>
    .lbl { font: 11.5px "IBM Plex Mono", ui-monospace, monospace; fill: #24241f; }
    .ax  { font: 10px "IBM Plex Mono", ui-monospace, monospace; fill: #5c5a52; }
    .leg { font: 10.5px "IBM Plex Mono", ui-monospace, monospace; fill: #24241f; }
  </style>
  <circle cx="64" cy="16.5" r="4.2" fill="#f8f6ef" stroke="#24241f" stroke-width="1.5"/>
  <text x="74" y="20" class="leg">Unfused (69.9%)</text>
  <circle cx="206" cy="16.5" r="4.2" fill="#244e45"/>
  <text x="216" y="20" class="leg">BF16→4b (75.1%)</text>
  <rect x="348" y="13" width="7" height="7" fill="#a66a24"/>
  <text x="360" y="20" class="leg">BF16→8b (24.6%)</text>
  <path d="M492,13 L499,20 M499,13 L492,20" stroke="#9e3e2e" stroke-width="1.7"/>
  <text x="504" y="20" class="leg">4b→4b (2.6%)</text>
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
  <text x="392.0" y="300" text-anchor="middle" class="ax">pass@1 at nRMSE ≤ 1% (16 solvers × 8 test cases per PDE)</text>
  <line x1="168" y1="56" x2="616" y2="56" stroke="#e7e3d7" stroke-width="1"/>
  <text x="158" y="60" text-anchor="end" class="lbl">1D advection</text>
  <line x1="283.5" y1="56" x2="570.5" y2="56" stroke="#c9c2b2" stroke-width="2"/>
  <path d="M210.0,52.5 L217.0,59.5 M217.0,52.5 L210.0,59.5" stroke="#9e3e2e" stroke-width="1.6"/>
  <rect x="280.0" y="52.5" width="7" height="7" fill="#a66a24"/>
  <circle cx="588.0" cy="56.0" r="4.3" fill="#f8f6ef" stroke="#24241f" stroke-width="1.5"/>
  <circle cx="570.5" cy="56.0" r="3.8" fill="#244e45"/>
  <line x1="168" y1="84" x2="616" y2="84" stroke="#e7e3d7" stroke-width="1"/>
  <text x="158" y="88" text-anchor="end" class="lbl">1D diffusion–sorption</text>
  <line x1="196.0" y1="84" x2="560.0" y2="84" stroke="#c9c2b2" stroke-width="2"/>
  <path d="M164.5,80.5 L171.5,87.5 M171.5,80.5 L164.5,87.5" stroke="#9e3e2e" stroke-width="1.6"/>
  <rect x="192.5" y="80.5" width="7" height="7" fill="#a66a24"/>
  <circle cx="560.0" cy="84.0" r="4.3" fill="#f8f6ef" stroke="#24241f" stroke-width="1.5"/>
  <circle cx="560.0" cy="84.0" r="3.8" fill="#244e45"/>
  <line x1="168" y1="112" x2="616" y2="112" stroke="#e7e3d7" stroke-width="1"/>
  <text x="158" y="116" text-anchor="end" class="lbl">2D reaction–diffusion</text>
  <line x1="486.5" y1="112" x2="553.0" y2="112" stroke="#c9c2b2" stroke-width="2"/>
  <path d="M168.0,108.5 L175.0,115.5 M175.0,108.5 L168.0,115.5" stroke="#9e3e2e" stroke-width="1.6"/>
  <rect x="483.0" y="108.5" width="7" height="7" fill="#a66a24"/>
  <circle cx="525.0" cy="112.0" r="4.3" fill="#f8f6ef" stroke="#24241f" stroke-width="1.5"/>
  <circle cx="553.0" cy="112.0" r="3.8" fill="#244e45"/>
  <line x1="168" y1="140" x2="616" y2="140" stroke="#e7e3d7" stroke-width="1"/>
  <text x="158" y="144" text-anchor="end" class="lbl">2D Darcy flow</text>
  <line x1="280.0" y1="140" x2="504.0" y2="140" stroke="#c9c2b2" stroke-width="2"/>
  <path d="M164.5,136.5 L171.5,143.5 M171.5,136.5 L164.5,143.5" stroke="#9e3e2e" stroke-width="1.6"/>
  <rect x="276.5" y="136.5" width="7" height="7" fill="#a66a24"/>
  <circle cx="532.0" cy="140.0" r="4.3" fill="#f8f6ef" stroke="#24241f" stroke-width="1.5"/>
  <circle cx="504.0" cy="140.0" r="3.8" fill="#244e45"/>
  <line x1="168" y1="168" x2="616" y2="168" stroke="#e7e3d7" stroke-width="1"/>
  <text x="158" y="172" text-anchor="end" class="lbl">1D Burgers</text>
  <line x1="168.0" y1="168" x2="462.0" y2="168" stroke="#c9c2b2" stroke-width="2"/>
  <path d="M164.5,164.5 L171.5,171.5 M171.5,164.5 L164.5,171.5" stroke="#9e3e2e" stroke-width="1.6"/>
  <rect x="164.5" y="164.5" width="7" height="7" fill="#a66a24"/>
  <circle cx="486.5" cy="168.0" r="4.3" fill="#f8f6ef" stroke="#24241f" stroke-width="1.5"/>
  <circle cx="462.0" cy="168.0" r="3.8" fill="#244e45"/>
  <line x1="168" y1="196" x2="616" y2="196" stroke="#e7e3d7" stroke-width="1"/>
  <text x="158" y="200" text-anchor="end" class="lbl">2D Navier–Stokes</text>
  <line x1="168.0" y1="196" x2="392.0" y2="196" stroke="#c9c2b2" stroke-width="2"/>
  <path d="M164.5,192.5 L171.5,199.5 M171.5,192.5 L164.5,199.5" stroke="#9e3e2e" stroke-width="1.6"/>
  <rect x="164.5" y="192.5" width="7" height="7" fill="#a66a24"/>
  <circle cx="448.0" cy="196.0" r="4.3" fill="#f8f6ef" stroke="#24241f" stroke-width="1.5"/>
  <circle cx="392.0" cy="196.0" r="3.8" fill="#244e45"/>
  <line x1="168" y1="224" x2="616" y2="224" stroke="#e7e3d7" stroke-width="1"/>
  <text x="158" y="228" text-anchor="end" class="lbl">1D reaction–diffusion</text>
  <line x1="420.0" y1="224" x2="574.0" y2="224" stroke="#c9c2b2" stroke-width="2"/>
  <path d="M210.0,220.5 L217.0,227.5 M217.0,220.5 L210.0,227.5" stroke="#9e3e2e" stroke-width="1.6"/>
  <rect x="416.5" y="220.5" width="7" height="7" fill="#a66a24"/>
  <circle cx="374.5" cy="224.0" r="4.3" fill="#f8f6ef" stroke="#24241f" stroke-width="1.5"/>
  <circle cx="574.0" cy="224.0" r="3.8" fill="#244e45"/>
  <line x1="168" y1="252" x2="616" y2="252" stroke="#e7e3d7" stroke-width="1"/>
  <text x="158" y="256" text-anchor="end" class="lbl">2D shallow water</text>
  <line x1="224.0" y1="252" x2="420.0" y2="252" stroke="#c9c2b2" stroke-width="2"/>
  <path d="M164.5,248.5 L171.5,255.5 M171.5,248.5 L164.5,255.5" stroke="#9e3e2e" stroke-width="1.6"/>
  <rect x="220.5" y="248.5" width="7" height="7" fill="#a66a24"/>
  <circle cx="336.0" cy="252.0" r="4.3" fill="#f8f6ef" stroke="#24241f" stroke-width="1.5"/>
  <circle cx="420.0" cy="252.0" r="3.8" fill="#244e45"/>
</svg>
<figcaption>Figure 1. Per-PDE test pass@1 for the SFT+RL checkpoint across four merge paths (1,024 solver runs per path). Bars highlight the drop from BF16→4-bit to BF16→8-bit; 4-bit→4-bit collapses to ≤10% on every equation.</figcaption>
</figure>

## What Actually Happened

Checking layer 24's `q_proj` directly against the downloaded BF16 weights explained both surprises in three lines:

```text
||Q4(BF16) - HF_4bit|| / ||BF16||: 0.0034
||Q8(BF16) - HF_4bit|| / ||BF16||: 0.0938
||BF16     - HF_4bit|| / ||BF16||: 0.0937
```

Two separate effects were crossing each other:

- **Dead zone vs. natural dithering.** On a pre-quantised 4-bit base, every weight sits at the exact centre of its rounding bin, so a sub-step update $|\Delta w| \ll s/2$ snaps right back (`16.9%` kept). Continuous BF16 weights have roughly uniform fractional remainders inside $[-s/2, s/2]$. Adding $\Delta w$ flips a fraction $|\Delta w|/s$ of weights across a bin boundary by $\pm s$, making the expected change unbiased: $\mathbb{E}[Q_4(w + \Delta w) - Q_4(w)] = \Delta w$. Across all 112 layers, `99.7%` of the combined update and `99.6%` of the tiny RL delta survive in projection. Even though per-weight rounding noise is `25.1×` larger than the RL delta, it is zero-mean and cancels across `d = 5120` dot products. Under `BF16 → 4-bit`, the full RL gain over SFT survives (`45.7% → 75.1%`).
- **Base-precision co-adaptation.** Why did `BF16 → 8-bit` (`99.99%` update kept) score three times worse than `BF16 → 4-bit`? Because `Q_4(BF16)` lands within `0.34%` of the 4-bit base the adapter trained on, while `Q_8(BF16)` sits `9.38%` away, more than `10×` the norm of the entire LoRA update. The QLoRA adapter had co-adapted to the 4-bit base's quantisation residuals; moving it onto a higher-precision base broke that alignment. Upcasting *only* the 112 fused LoRA layers on the 4-bit base (`4-bit → 8-bit`) kept the base shift to `0.4%` and retained `73.9%`.

## Open Questions

If you train a 4-bit QLoRA RL model, fusing straight back onto the 4-bit weights (`2.6%`) and exporting into a higher-precision BF16/8-bit base (`24.6%`) both fail silently. Merging into BF16 and quantising *back* to 4-bit (`75.1%`), upcasting only the merged LoRA layers (`73.9%`), or serving the `102 MB` adapter unfused (`69.9%`) all work.

Two things remain open here. First, all `8,192` runs above are on in-distribution PDE families; out-of-distribution generalisation under `25×` zero-mean dithering noise has not yet been tested. Second, downloading a 29.5 GB BF16 checkpoint just to merge a 102 MB adapter is wasteful, which led directly to [testing explicit stochastic rounding on the 4-bit grid itself](/articles/stochastic-rounding-qlora-merge/).

## References

1. Pengfei Cai, Utkarsh, Alan Edelman, Christopher Vincent Rackauckas, and Rafael Gomez-Bombarelli (2026). *Reinforcement Learning with Verifiable Physics: Post-training LLMs with Continuous Rewards.* [arXiv:2607.10474](https://arxiv.org/abs/2607.10474).
2. Tim Dettmers, Artidoro Pagnoni, Ari Holtzman, and Luke Zettlemoyer (2023). *QLoRA: Efficient Finetuning of Quantized LLMs.* NeurIPS 2023. [arXiv:2305.14314](https://arxiv.org/abs/2305.14314).
3. Zhihong Shao, Peiyi Wang, Qihao Zhu, et al. (2024). *DeepSeekMath: Pushing the Limits of Mathematical Reasoning in Open Language Models.* [arXiv:2402.03300](https://arxiv.org/abs/2402.03300).
4. Makoto Takamoto, Timothy Praditia, Raphael Leiteritz, et al. (2022). *PDEBench: An Extensive Benchmark for Scientific Machine Learning.* NeurIPS 2022. [arXiv:2210.07182](https://arxiv.org/abs/2210.07182).
5. Qwen Team (2025). *Qwen3 Technical Report.* [arXiv:2505.09388](https://arxiv.org/abs/2505.09388).
