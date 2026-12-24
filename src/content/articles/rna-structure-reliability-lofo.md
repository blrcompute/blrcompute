---
title: "Knowing When RNA Structure Models Are Wrong: Physics-Informed Reliability Under Family Shift"
description: "Under strict Leave-One-Family-Out evaluation across 3,850 ArchiveII RNAs, RiNALMo-150M loses 31.8 macro-F1 points from its random-split score (0.912 to 0.594) and trails ViennaRNA on three unseen families. Pairing neural confidence with thermodynamic disagreement predicts unseen-family failure at 0.960 AUROC, cuts base-pair calibration error 3.5x (ECE 0.102 to 0.029), and routes predictions to ViennaRNA for +8.2 macro-F1 points (0.594 to 0.676), capturing 80.4% of the oracle router ceiling."
author: "BLR Compute"
pubDate: 2026-12-24T10:00:00Z
displayDate: "December 2026"
subject: "Computational Biology & Uncertainty"
memoNumber: "08"
programme: scientific-computing
secondaryProgrammes:
  - efficient-intelligence
featured: true
featuredRank: 2
featuredCategory: "Computational Biology & Uncertainty"
featuredSummary: "Across 3,850 RNA sequences and eight held-out RNA families, physics-informed routing between neural structure prediction and thermodynamic folding improves macro-family F1 from 0.594 to 0.676. Incorporating thermodynamic probabilities and model disagreement reduces base-pair calibration error from 0.102 to 0.029."
readingTime: "6 min"
draft: false
---

Neural RNA secondary-structure predictors routinely report `F1 > 0.90` on standard random splits, yet their accuracy drops sharply when evaluated on RNA families absent from the training set ([Szikszai et al., 2022](https://doi.org/10.1093/bioinformatics/btac415); [Chen et al., 2026](https://arxiv.org/abs/2603.22330)). Meanwhile, classical nearest-neighbor thermodynamic solvers such as [`ViennaRNA`](https://doi.org/10.1186/1748-7188-6-26) cannot fold pseudoknots and score lower in distribution, but rely on physical free-energy parameters that do not collapse on unfamiliar sequence families.

Rather than chasing a marginal gain in average benchmark accuracy, this memo studies **reliability under structural distribution shift**:

1. Can a lightweight predictor tell when a foundation-model RNA structure prediction will fail (`F1 < 0.50`) on a **completely unseen RNA family**?
2. Can combining neural confidence with **physics-neural disagreement** against [McCaskill (1990)](https://doi.org/10.1002/bip.360290621) equilibrium base-pair probabilities $P_{\text{thermo}}(i, j)$ decide *when to trust the neural model* and *when to fall back to thermodynamics*?
3. Does thermodynamic disagreement expose **"confidently wrong"** predicted base pairs (`p_neural >= 0.90`) and calibrate base-pair probabilities across unseen families?

## Strict Leave-One-Family-Out Setup (`ArchiveII`, `3,850` RNAs)

All experiments use [`ArchiveII`](https://doi.org/10.1261/rna.053694.115) filtered to sequences of length $L \le 512$ (`3,865` RNAs total, `3,850` across the `8` families with $n \ge 30$: `5S_rRNA`, `SRP`, `tRNA`, `tmRNA`, `RNaseP`, `group_I_intron`, `16S_rRNA`, and `telomerase`). For every sequence, `ViennaRNA 2.7` computes the minimum free-energy (MFE) structure, the full McCaskill equilibrium base-pair probability matrix $P_{\text{thermo}}(i, j)$, ensemble diversity, centroid agreement, and positional Shannon entropy.

Frozen token-level representations are extracted from two pretrained RNA language models in the [`RiNALMo`](https://arxiv.org/abs/2403.00043) family: **`RiNALMo-Mega` (`150M`)** and **`RiNALMo-Micro` (`30M`)**. For every split, a lightweight pairwise 2D-ResNet contact-map head (`64` projection channels, dilated residual convolutions, symmetric logits, canonical Watson-Crick + GU greedy non-overlapping decoding) is trained from scratch for `8` epochs (`bfloat16`, `AdamW`, cosine schedule):

- **In-distribution baseline (`Random 80/20`, `n_test = 773`):** `RiNALMo-150M` reaches **`0.9121` F1** against **`0.5788` F1** for `ViennaRNA MFE` (`+0.3332`).
- **Out-of-distribution protocol (`Strict LOFO`, `8` folds, `3,850` RNAs):** Every RNA family is held out completely during contact-head training, and **every uncertainty predictor, fallback router, and base-pair calibrator is also fit strictly via Leave-One-Family-Out cross-validation** so that zero sequences from the target family appear in either structure training or reliability fitting.

## 1. Family-Disjoint Splits Flip the Leaderboard

Under strict LOFO evaluation, `RiNALMo-150M` drops **31.8 F1 points** on macro-family average (`0.9121` to `0.5937`, micro-average `0.6877`), narrowing its lead over `ViennaRNA MFE` (`0.5461` macro, `0.5802` micro) to `+0.0476`. `RiNALMo-30M` (`0.4294` macro, `0.4620` micro) loses outright to thermodynamics.

More importantly, **neither paradigm dominates across unseen families**:

| Split / Held-Out Family | `n` | `ViennaRNA MFE` | `RiNALMo-30M` | `RiNALMo-150M` | Neural Fail (`<0.5`) | **Hybrid Router (LOFO)** | Neural Routed `%` | Oracle Router |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| *ID Random 80/20* | `773` | `0.5788` | — | **`0.9121`** | — | — | — | — |
| `tRNA` | `557` | `0.6774` | `0.8943` | `0.9020` | `2.3%` | **`0.9081`** (`+0.006`) | `74.0%` | `0.9209` |
| `tmRNA` (`99.4%` PK) | `462` | `0.4188` | `0.4849` | **`0.7568`** | `4.1%` | `0.7505` (`-0.006`) | `89.4%` | `0.7593` |
| `5S_rRNA` | `1,283` | `0.6137` | `0.4080` | `0.7120` | `5.3%` | **`0.7355`** (`+0.024`) | `86.0%` | `0.7815` |
| `RNaseP` | `454` | `0.5274` | `0.4703` | `0.6814` | `14.3%` | **`0.6957`** (`+0.014`) | `64.5%` | `0.7137` |
| `16S_rRNA` | `67` | `0.5341` | `0.4788` | `0.6386` | `22.4%` | **`0.6393`** (`+0.001`) | `58.2%` | `0.6737` |
| `SRP` *(flip)* | `918` | `0.5930` | `0.2867` | `0.5400` | `45.0%` | **`0.6743`** (`+0.134`) | `49.9%` | `0.7004` |
| `group_I_intron` *(flip)* | `74` | `0.5397` | `0.2575` | `0.4134` | `62.2%` | **`0.5405`** (`+0.127`) | `13.5%` | `0.5554` |
| `telomerase` *(flip)* | `35` | `0.4649` | `0.1551` | `0.1051` | `100.0%` | **`0.4649`** (`+0.360`) | `0.0%` | `0.4649` |
| **LOFO Micro Average** | **`3,850`** | `0.5802` | `0.4620` | `0.6877` | `17.5%` | **`0.7351`** (`+0.047`) | `70.9%` | `0.7626` |
| **LOFO Macro Average** | **`8 fam`** | `0.5461` | `0.4294` | `0.5937` | — | **`0.6761`** (`+0.082`) | — | `0.6962` |

`RiNALMo-150M` retains a large advantage on conserved `tRNA` (`0.9020` vs `0.6774`) and pseudoknotted `tmRNA` (`0.7568` vs `0.4188`, where `99.4%` of structures contain pseudoknots inaccessible to standard MFE dynamic programming). Conversely, **thermodynamics flips the leaderboard on three unseen families**: `SRP` (`0.5930` vs `0.5400`, `45.0%` neural failure), `group_I_intron` (`0.5397` vs `0.4134`, `62.2%` failure), and `telomerase` (`0.4649` vs `0.1051`, `100.0%` failure).

<figure>
<svg viewBox="0 0 640 330" width="640" height="330" role="img" aria-label="Per-family Leave-One-Family-Out F1 for ViennaRNA MFE, RiNALMo-150M, and strict-LOFO Physics-Informed Hybrid Router" xmlns="http://www.w3.org/2000/svg">
  <style>
    .lbl { font: 10px "IBM Plex Mono", ui-monospace, monospace; fill: #171716; }
    .lblb { font: 600 10px "IBM Plex Mono", ui-monospace, monospace; fill: #171716; }
    .ax  { font: 9.5px "IBM Plex Mono", ui-monospace, monospace; fill: #555555; }
    .leg { font: 9.5px "IBM Plex Mono", ui-monospace, monospace; fill: #171716; }
    .val { font: 600 9px "IBM Plex Mono", ui-monospace, monospace; fill: #1a3e7a; }
  </style>
  <circle cx="152" cy="14" r="3.8" fill="#ffffff" stroke="#666666" stroke-width="1.6"/>
  <text x="161" y="17.5" class="leg">ViennaRNA MFE</text>
  <rect x="260" y="10.5" width="7" height="7" fill="#8b3a2a"/>
  <text x="272" y="17.5" class="leg">RiNALMo-150M</text>
  <circle cx="368" cy="14" r="4.2" fill="#1a3e7a"/>
  <text x="377" y="17.5" class="leg">Hybrid Router (LOFO)</text>
  <line x1="514" y1="10" x2="514" y2="18" stroke="#2d6a4f" stroke-width="1.8"/>
  <text x="521" y="17.5" class="leg">Oracle</text>
  <line x1="148.0" y1="34.0" x2="148.0" y2="286.0" stroke="#999999" stroke-width="1"/>
  <text x="148.0" y="301.0" text-anchor="middle" class="ax">0.0</text>
  <line x1="227.2" y1="34.0" x2="227.2" y2="286.0" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="227.2" y="301.0" text-anchor="middle" class="ax">0.2</text>
  <line x1="306.4" y1="34.0" x2="306.4" y2="286.0" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="306.4" y="301.0" text-anchor="middle" class="ax">0.4</text>
  <line x1="385.6" y1="34.0" x2="385.6" y2="286.0" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="385.6" y="301.0" text-anchor="middle" class="ax">0.6</text>
  <line x1="464.8" y1="34.0" x2="464.8" y2="286.0" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="464.8" y="301.0" text-anchor="middle" class="ax">0.8</text>
  <line x1="544.0" y1="34.0" x2="544.0" y2="286.0" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="544.0" y="301.0" text-anchor="middle" class="ax">1.0</text>
  <text x="346.0" y="319.0" text-anchor="middle" class="ax">Base-pair F1 score (0.0 to 1.0, full scale)</text>
  <line x1="20" y1="61" x2="625" y2="61" stroke="#d4d0c8" stroke-width="1"/>
  <line x1="20" y1="259" x2="625" y2="259" stroke="#d4d0c8" stroke-width="1"/>
  <text x="140" y="49.5" text-anchor="end" class="lblb">ID Random (n=773)</text>
  <line x1="377.2" y1="46.0" x2="509.2" y2="46.0" stroke="#bdb8ae" stroke-width="1.4"/>
  <circle cx="377.2" cy="46.0" r="3.8" fill="#ffffff" stroke="#666666" stroke-width="1.6"/>
  <rect x="505.7" y="42.5" width="7" height="7" fill="#8b3a2a"/>
  <text x="552" y="49.2" class="ax">0.912 vs 0.579</text>
  <text x="140" y="79.5" text-anchor="end" class="lbl">tRNA (n=557)</text>
  <line x1="416.3" y1="76.0" x2="507.6" y2="76.0" stroke="#bdb8ae" stroke-width="1.4"/>
  <line x1="512.7" y1="70.5" x2="512.7" y2="81.5" stroke="#2d6a4f" stroke-width="1.8"/>
  <circle cx="416.3" cy="76.0" r="3.8" fill="#ffffff" stroke="#666666" stroke-width="1.6"/>
  <rect x="501.7" y="72.5" width="7" height="7" fill="#8b3a2a"/>
  <circle cx="507.6" cy="76.0" r="4.3" fill="#1a3e7a"/>
  <text x="552" y="79.2" class="val">0.908 (+0.006)</text>
  <text x="140" y="103.5" text-anchor="end" class="lbl">tmRNA (n=462)</text>
  <line x1="313.8" y1="100.0" x2="447.7" y2="100.0" stroke="#bdb8ae" stroke-width="1.4"/>
  <line x1="448.7" y1="94.5" x2="448.7" y2="105.5" stroke="#2d6a4f" stroke-width="1.8"/>
  <circle cx="313.8" cy="100.0" r="3.8" fill="#ffffff" stroke="#666666" stroke-width="1.6"/>
  <rect x="444.2" y="96.5" width="7" height="7" fill="#8b3a2a"/>
  <circle cx="445.2" cy="100.0" r="4.3" fill="#1a3e7a"/>
  <text x="552" y="103.2" class="val">0.751 (-0.006)</text>
  <text x="140" y="127.5" text-anchor="end" class="lbl">5S_rRNA (n=1283)</text>
  <line x1="391.0" y1="124.0" x2="439.3" y2="124.0" stroke="#bdb8ae" stroke-width="1.4"/>
  <line x1="457.5" y1="118.5" x2="457.5" y2="129.5" stroke="#2d6a4f" stroke-width="1.8"/>
  <circle cx="391.0" cy="124.0" r="3.8" fill="#ffffff" stroke="#666666" stroke-width="1.6"/>
  <rect x="426.5" y="120.5" width="7" height="7" fill="#8b3a2a"/>
  <circle cx="439.3" cy="124.0" r="4.3" fill="#1a3e7a"/>
  <text x="552" y="127.2" class="val">0.736 (+0.024)</text>
  <text x="140" y="151.5" text-anchor="end" class="lbl">RNaseP (n=454)</text>
  <line x1="356.9" y1="148.0" x2="423.5" y2="148.0" stroke="#bdb8ae" stroke-width="1.4"/>
  <line x1="430.6" y1="142.5" x2="430.6" y2="153.5" stroke="#2d6a4f" stroke-width="1.8"/>
  <circle cx="356.9" cy="148.0" r="3.8" fill="#ffffff" stroke="#666666" stroke-width="1.6"/>
  <rect x="414.3" y="144.5" width="7" height="7" fill="#8b3a2a"/>
  <circle cx="423.5" cy="148.0" r="4.3" fill="#1a3e7a"/>
  <text x="552" y="151.2" class="val">0.696 (+0.014)</text>
  <text x="140" y="175.5" text-anchor="end" class="lbl">16S_rRNA (n=67)</text>
  <line x1="359.5" y1="172.0" x2="401.2" y2="172.0" stroke="#bdb8ae" stroke-width="1.4"/>
  <line x1="414.8" y1="166.5" x2="414.8" y2="177.5" stroke="#2d6a4f" stroke-width="1.8"/>
  <circle cx="359.5" cy="172.0" r="3.8" fill="#ffffff" stroke="#666666" stroke-width="1.6"/>
  <rect x="397.4" y="168.5" width="7" height="7" fill="#8b3a2a"/>
  <circle cx="401.2" cy="172.0" r="4.3" fill="#1a3e7a"/>
  <text x="552" y="175.2" class="val">0.639 (+0.001)</text>
  <text x="140" y="199.5" text-anchor="end" class="lbl">SRP (n=918)</text>
  <line x1="361.8" y1="196.0" x2="415.0" y2="196.0" stroke="#bdb8ae" stroke-width="1.4"/>
  <line x1="425.4" y1="190.5" x2="425.4" y2="201.5" stroke="#2d6a4f" stroke-width="1.8"/>
  <circle cx="382.8" cy="196.0" r="3.8" fill="#ffffff" stroke="#666666" stroke-width="1.6"/>
  <rect x="358.3" y="192.5" width="7" height="7" fill="#8b3a2a"/>
  <circle cx="415.0" cy="196.0" r="4.3" fill="#1a3e7a"/>
  <text x="552" y="199.2" class="val">0.674 (+0.134)</text>
  <text x="140" y="223.5" text-anchor="end" class="lbl">group_I (n=74)</text>
  <line x1="311.7" y1="220.0" x2="362.0" y2="220.0" stroke="#bdb8ae" stroke-width="1.4"/>
  <line x1="367.9" y1="214.5" x2="367.9" y2="225.5" stroke="#2d6a4f" stroke-width="1.8"/>
  <circle cx="361.7" cy="220.0" r="3.8" fill="#ffffff" stroke="#666666" stroke-width="1.6"/>
  <rect x="308.2" y="216.5" width="7" height="7" fill="#8b3a2a"/>
  <circle cx="362.0" cy="220.0" r="4.3" fill="#1a3e7a"/>
  <text x="552" y="223.2" class="val">0.541 (+0.127)</text>
  <text x="140" y="247.5" text-anchor="end" class="lbl">telomerase (n=35)</text>
  <line x1="189.6" y1="244.0" x2="332.1" y2="244.0" stroke="#bdb8ae" stroke-width="1.4"/>
  <line x1="332.1" y1="238.5" x2="332.1" y2="249.5" stroke="#2d6a4f" stroke-width="1.8"/>
  <circle cx="332.1" cy="244.0" r="3.8" fill="#ffffff" stroke="#666666" stroke-width="1.6"/>
  <rect x="186.1" y="240.5" width="7" height="7" fill="#8b3a2a"/>
  <circle cx="332.1" cy="244.0" r="4.3" fill="#1a3e7a"/>
  <text x="552" y="247.2" class="val">0.465 (+0.360)</text>
  <text x="140" y="277.5" text-anchor="end" class="lblb">LOFO Macro (8 fam)</text>
  <line x1="364.3" y1="274.0" x2="415.7" y2="274.0" stroke="#bdb8ae" stroke-width="1.4"/>
  <line x1="423.7" y1="268.5" x2="423.7" y2="279.5" stroke="#2d6a4f" stroke-width="1.8"/>
  <circle cx="364.3" cy="274.0" r="3.8" fill="#ffffff" stroke="#666666" stroke-width="1.6"/>
  <rect x="379.6" y="270.5" width="7" height="7" fill="#8b3a2a"/>
  <circle cx="415.7" cy="274.0" r="4.3" fill="#1a3e7a"/>
  <text x="552" y="277.2" class="val">0.676 (+0.082)</text>
</svg>
<figcaption>Figure 1. Per-family base-pair F1 on ArchiveII (full 0.0 to 1.0 scale). Random splitting inflates RiNALMo-150M to 0.912, whereas strict LOFO drops macro-family F1 to 0.594 and flips the ranking on SRP, group I introns, and telomerase. The strict-LOFO physics-informed router (blue) outperforms both standalone models on 6 of 8 unseen families and matches the ViennaRNA oracle on telomerase.</figcaption>
</figure>

## 2. Detecting Failure Inside Unseen Families, Without Length Shortcuts

Pooled cross-family AUROC can be inflated if a classifier merely distinguishes easy families from hard families by sequence length. Every failure predictor (`mega_f1 < 0.50`, `674 / 3,850` sequences) was therefore audited both **pooled across all 3,850 RNAs** and **macro-averaged strictly within each unseen family** (across the 7 families containing both passes and failures), with and without sequence length:

| Signal Family (Strict LOFO Logistic Regression) | Pooled AUROC | Within-Family Macro AUROC | Brier | ECE |
| :--- | :-: | :-: | :-: | :-: |
| `ViennaRNA` thermodynamics only | `0.2864` | `0.4002` | `0.1679` | `0.1348` |
| `RiNALMo-150M` middle-layer probe (`hidden_mid`) | `0.8526` | — | `0.1182` | `0.1368` |
| `RiNALMo-150M` final-layer probe (`hidden_last`) | `0.9378` | — | `0.0516` | `0.0142` |
| Physics disagreement only (`RiNALMo-150M` vs `ViennaRNA`) | `0.9015` | `0.8780` | `0.0782` | `0.0138` |
| Multi-model disagreement only (`150M` vs `30M`) | `0.9463` | `0.8849` | `0.0500` | `0.0122` |
| Neural confidence only *(no length)* | `0.9610` | `0.9508` | `0.0371` | `0.0191` |
| **Neural *(no length)* + Physics disagreement** | **`0.9617`** | **`0.9568`** | `0.0349` | `0.0180` |
| **Combined (`Neural + Thermo + All Disagreement`)** | `0.9603` | `0.9540` | **`0.0327`** | **`0.0135`** |

Three findings emerge from the ablation:

1. **Thermodynamic difficulty does not predict neural failure (`0.2864` pooled, `0.4002` within-family).** Sequences that are energetically ambiguous for `ViennaRNA` are not the same sequences where `RiNALMo` loses structural transfer (`tmRNA` is hard for MFE but easy for `RiNALMo`; `telomerase` is the reverse).
2. **Failure detection is genuine within unseen families, not a length proxy.** Removing `length` leaves `neural_no_len` at `0.9508` within-family AUROC, because on unfamiliar folds the 2D contact head's predicted base-pair density (`0.8951` raw within-family AUROC) and mean predicted pair probability (`0.8914`) collapse simultaneously. Adding `ViennaRNA` disagreement raises within-family AUROC to **`0.9568`** (lifting `group_I_intron` from `0.8502` to `0.8820`), while the full combined model achieves the lowest Brier (`0.0327`) and ECE (`0.0135`).
3. **Selective abstention ([Geifman & El-Yaniv, 2017](https://arxiv.org/abs/1705.08500)) tracks close to the oracle.** Abstaining on the riskiest `20%` of OOD sequences raises mean `RiNALMo-150M` F1 from **`0.6877` to `0.7862`** (`0.7920` oracle ceiling); abstaining on `30%` raises it to **`0.8041`** (`0.8192` oracle).

## 3. Why Physics Disagreement Matters Most: Selective Hybrid Routing

Predicting whether `RiNALMo` will fail is only half the decision. To replace abstention with an actionable fallback, a system must predict the **counterfactual advantage** $\Delta = \text{F1}_{\text{neural}} - \text{F1}_{\text{ViennaRNA}}$ and route to `RiNALMo-150M` only when $\hat{\Delta} \ge 0$.

Here, neural confidence alone hits a clear ceiling because it knows nothing about how well thermodynamics will handle the same sequence:

| Strict LOFO Router (Ridge on $\Delta = \text{F1}_{\text{neural}} - \text{F1}_{\text{Vienna}}$) | Pooled AUROC (`neural wins`) | Within-Family AUROC | Neural `%` | Micro F1 | Macro-Family F1 |
| :--- | :-: | :-: | :-: | :-: | :-: |
| Always `ViennaRNA MFE` | — | — | `0.0%` | `0.5802` | `0.5461` |
| Always `RiNALMo-150M` | — | — | `100.0%` | `0.6877` | `0.5937` |
| `hidden_mid` representation probe | `0.5314` | — | `67.9%` | `0.6723` | `0.6079` |
| Neural confidence *(no length)* | `0.7264` | `0.6939` | `82.2%` | `0.7261` | `0.6641` |
| Disagreement only (`Physics + 30M`) | `0.7509` | `0.7924` | `75.8%` | `0.7128` | `0.6633` |
| **Neural *(no length)* + Thermo + Physics disagree** | **`0.8951`** | `0.8621` | `71.2%` | **`0.7356`** | `0.6757` |
| **Full (`Neural + Thermo + Physics + 30M`)** | `0.8785` | **`0.8653`** | `70.9%` | `0.7351` | **`0.6761`** |
| *Oracle Router (upper bound)* | — | — | — | *`0.7626`* | *`0.6962`* |

Adding thermodynamic features and physics-neural disagreement (even **without length and without a second neural model**) boosts routing AUROC by **`+16.9` points** (`0.7264` to **`0.8951`** pooled; `0.6939` to **`0.8621`** within-family). Look closely at what the strict-LOFO router does on completely unseen families:

- **`telomerase` (`n = 35`):** Routes `0.0%` to `RiNALMo`, recovering **`+0.3597` F1** (`0.1051` to `0.4649`) and matching the oracle exactly.
- **`SRP` (`n = 918`):** Splits almost evenly (`49.9%` neural, `50.1%` thermodynamic), jumping to **`0.6743` F1**, which beats **both** always-neural (`0.5400`, `+0.1344`) and always-`ViennaRNA` (`0.5930`, `+0.0813`).
- **`group_I_intron` (`n = 74`):** Falls back to `ViennaRNA` on `86.5%` of sequences, raising F1 from `0.4134` to **`0.5405`** (`+0.1272`).
- **`tmRNA` (`n = 462`):** Recognises that `ViennaRNA` struggles with pseudoknots and routes `89.4%` (`96.8%` for the length-free single-model router) to `RiNALMo`, preserving neural accuracy (`0.7568` for length-free physics routing, `0.7505` for full).

Across all 8 unseen families, the strict-LOFO hybrid raises **Macro-Family F1 from `0.5937` to `0.6761` (`+8.24` points)** and **Micro F1 from `0.6877` to `0.7351` (`+4.74` points)**, capturing **`80.4%`** of the theoretical oracle routing gain over `RiNALMo-150M` (`0.5937` to `0.6962`).

## 4. Catching Confidently Wrong Base Pairs and Cutting ECE 3.5x

Sequence-level routing is complemented by base-pair-level uncertainty across `72,770` sampled predicted base pairs (`80.55%` true positives). Consistent with [Guo et al. (2017)](https://arxiv.org/abs/1706.04599), raw neural pair probabilities are systematically overconfident under family shift (`ECE = 0.1020`, `Brier = 0.1458`).

Among the **`51,527` predicted base pairs where `RiNALMo-150M` outputs `p_neural >= 0.90`** (mean confidence `0.9827`), empirical precision is `89.54%`. Stratifying those exact same high-confidence predictions by `ViennaRNA`'s McCaskill probability separates reliable contacts from hallucinations:

- **Thermodynamics agrees ($P_{\text{thermo}} \ge 0.50$, `36,388` pairs):** Empirical precision is **`92.64%`** (`7.36%` false-positive rate).
- **Thermodynamics rejects ($P_{\text{thermo}} < 0.05$, `7,447` pairs):** Empirical precision drops to **`73.24%`** (**`26.76%` false-positive rate**, a **3.6x** increase in errors among `p >= 0.90` neural calls).

| Base-Pair Calibration (Strict LOFO, `72,770` Pairs) | Within-Family AUROC | Brier | ECE |
| :--- | :-: | :-: | :-: |
| Raw `RiNALMo-150M` probability | `0.7257` | `0.1458` | `0.1020` |
| Raw `ViennaRNA` $P_{\text{thermo}}(i, j)$ | `0.7458` | `0.2394` | `0.2458` |
| LOFO calibrated (neural probability + span only) | `0.7233` | `0.1536` | `0.0538` |
| LOFO calibrated (`neural + ViennaRNA P_thermo`) | `0.7692` | `0.1343` | `0.0314` |
| **LOFO calibrated (`neural + ViennaRNA + RiNALMo-30M`)** | **`0.7821`** | **`0.1332`** | **`0.0292`** |

Adding McCaskill $P_{\text{thermo}}$ and `RiNALMo-30M` disagreement lifts within-family base-pair discrimination by **`+5.9` AUROC points** (`0.7233` to `0.7821`, with `telomerase` jumping from `0.5951` to `0.8590` and `group_I_intron` from `0.7222` to `0.8932`), lowers Brier score to **`0.1332`**, and cuts **Expected Calibration Error by 3.5x (`0.1020` to `0.0292`)**.

<figure>
<svg viewBox="0 0 640 276" width="640" height="276" role="img" aria-label="Selective abstention risk-coverage curves and base-pair calibration reliability diagram under strict LOFO" xmlns="http://www.w3.org/2000/svg">
  <style>
    .ttl { font: 600 10.2px "IBM Plex Mono", ui-monospace, monospace; fill: #171716; }
    .ax  { font: 9.5px "IBM Plex Mono", ui-monospace, monospace; fill: #555555; }
    .leg { font: 9.2px "IBM Plex Mono", ui-monospace, monospace; fill: #171716; }
    .ann { font: 8.8px "IBM Plex Mono", ui-monospace, monospace; fill: #1a3e7a; }
  </style>
  <text x="48" y="22" class="ttl">A. Selective abstention (LOFO OOD)</text>
  <text x="374" y="22" class="ttl">B. Base-pair calibration (72,770 pairs)</text>
  <line x1="48.0" y1="224.0" x2="294.0" y2="224.0" stroke="#999999" stroke-width="1"/>
  <line x1="48.0" y1="48.0" x2="48.0" y2="224.0" stroke="#999999" stroke-width="1"/>
  <text x="42.0" y="227.0" text-anchor="end" class="ax">0.65</text>
  <line x1="48.0" y1="188.8" x2="294.0" y2="188.8" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="42.0" y="191.8" text-anchor="end" class="ax">0.70</text>
  <line x1="48.0" y1="153.6" x2="294.0" y2="153.6" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="42.0" y="156.6" text-anchor="end" class="ax">0.75</text>
  <line x1="48.0" y1="118.4" x2="294.0" y2="118.4" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="42.0" y="121.4" text-anchor="end" class="ax">0.80</text>
  <line x1="48.0" y1="83.2" x2="294.0" y2="83.2" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="42.0" y="86.2" text-anchor="end" class="ax">0.85</text>
  <line x1="48.0" y1="48.0" x2="294.0" y2="48.0" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="42.0" y="51.0" text-anchor="end" class="ax">0.90</text>
  <text x="48.0" y="239.0" text-anchor="middle" class="ax">50%</text>
  <text x="97.2" y="239.0" text-anchor="middle" class="ax">60%</text>
  <text x="146.4" y="239.0" text-anchor="middle" class="ax">70%</text>
  <text x="195.6" y="239.0" text-anchor="middle" class="ax">80%</text>
  <text x="244.8" y="239.0" text-anchor="middle" class="ax">90%</text>
  <text x="294.0" y="239.0" text-anchor="middle" class="ax">100%</text>
  <text x="171.0" y="257.0" text-anchor="middle" class="ax">Retained sequence coverage (%)</text>
  <polyline fill="none" stroke="#2d6a4f" stroke-width="1.6" stroke-dasharray="4,2" points="294.0,197.5 244.8,152.5 195.6,124.0 146.4,104.9 97.2,89.1 48.0,74.5"/>
  <polyline fill="none" stroke="#888888" stroke-width="1.5" stroke-dasharray="2,2" points="294.0,197.5 244.8,163.2 195.6,147.8 146.4,142.1 97.2,140.5 48.0,141.4"/>
  <polyline fill="none" stroke="#8b5a2b" stroke-width="1.6" points="294.0,197.5 244.8,155.8 195.6,130.9 146.4,121.0 97.2,115.5 48.0,111.3"/>
  <polyline fill="none" stroke="#1a3e7a" stroke-width="2.2" points="294.0,197.5 244.8,154.9 195.6,128.1 146.4,115.5 97.2,106.4 48.0,99.8"/>
  <circle cx="294.0" cy="197.5" r="2.5" fill="#1a3e7a"/>
  <circle cx="244.8" cy="154.9" r="2.5" fill="#1a3e7a"/>
  <circle cx="195.6" cy="128.1" r="2.5" fill="#1a3e7a"/>
  <circle cx="146.4" cy="115.5" r="2.5" fill="#1a3e7a"/>
  <circle cx="97.2" cy="106.4" r="2.5" fill="#1a3e7a"/>
  <circle cx="48.0" cy="99.8" r="2.5" fill="#1a3e7a"/>
  <line x1="60" y1="168" x2="76" y2="168" stroke="#2d6a4f" stroke-width="1.6" stroke-dasharray="4,2"/>
  <text x="81" y="171" class="leg">Oracle (AURC 0.139)</text>
  <line x1="60" y1="183" x2="76" y2="183" stroke="#1a3e7a" stroke-width="2.2"/>
  <text x="81" y="186" class="leg">Phys+Neural (0.188)</text>
  <line x1="60" y1="198" x2="76" y2="198" stroke="#8b5a2b" stroke-width="1.6"/>
  <text x="81" y="201" class="leg">Disagree only (0.197)</text>
  <line x1="60" y1="213" x2="76" y2="213" stroke="#888888" stroke-width="1.5" stroke-dasharray="2,2"/>
  <text x="81" y="216" class="leg">Hidden-Mid (0.269)</text>
  <line x1="374.0" y1="224.0" x2="616.0" y2="224.0" stroke="#999999" stroke-width="1"/>
  <line x1="374.0" y1="48.0" x2="374.0" y2="224.0" stroke="#999999" stroke-width="1"/>
  <line x1="374.0" y1="224.0" x2="616.0" y2="48.0" stroke="#999999" stroke-width="1.1" stroke-dasharray="3,3"/>
  <text x="368.0" y="227.0" text-anchor="end" class="ax">0.0</text>
  <text x="374.0" y="239.0" text-anchor="middle" class="ax">0.0</text>
  <line x1="374.0" y1="188.8" x2="616.0" y2="188.8" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="368.0" y="191.8" text-anchor="end" class="ax">0.2</text>
  <text x="422.4" y="239.0" text-anchor="middle" class="ax">0.2</text>
  <line x1="374.0" y1="153.6" x2="616.0" y2="153.6" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="368.0" y="156.6" text-anchor="end" class="ax">0.4</text>
  <text x="470.8" y="239.0" text-anchor="middle" class="ax">0.4</text>
  <line x1="374.0" y1="118.4" x2="616.0" y2="118.4" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="368.0" y="121.4" text-anchor="end" class="ax">0.6</text>
  <text x="519.2" y="239.0" text-anchor="middle" class="ax">0.6</text>
  <line x1="374.0" y1="83.2" x2="616.0" y2="83.2" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="368.0" y="86.2" text-anchor="end" class="ax">0.8</text>
  <text x="567.6" y="239.0" text-anchor="middle" class="ax">0.8</text>
  <line x1="374.0" y1="48.0" x2="616.0" y2="48.0" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="368.0" y="51.0" text-anchor="end" class="ax">1.0</text>
  <text x="616.0" y="239.0" text-anchor="middle" class="ax">1.0</text>
  <text x="495.0" y="257.0" text-anchor="middle" class="ax">Predicted base-pair probability</text>
  <polyline fill="none" stroke="#8b3a2a" stroke-width="2.0" points="507.0,135.8 531.4,129.8 556.0,119.0 580.6,107.4 611.8,66.4"/>
  <rect x="504.2" y="133.0" width="5.6" height="5.6" fill="#8b3a2a"/>
  <rect x="528.6" y="127.0" width="5.6" height="5.6" fill="#8b3a2a"/>
  <rect x="553.2" y="116.2" width="5.6" height="5.6" fill="#8b3a2a"/>
  <rect x="577.8" y="104.6" width="5.6" height="5.6" fill="#8b3a2a"/>
  <rect x="609.0" y="63.6" width="5.6" height="5.6" fill="#8b3a2a"/>
  <polyline fill="none" stroke="#1a3e7a" stroke-width="2.2" points="394.4,104.3 412.9,137.4 434.9,160.8 458.7,162.5 483.5,149.9 507.8,136.8 533.1,107.4 555.5,85.5 581.8,70.8 600.5,63.0"/>
  <circle cx="394.4" cy="104.3" r="2.0" fill="#1a3e7a"/>
  <circle cx="412.9" cy="137.4" r="2.8" fill="#1a3e7a"/>
  <circle cx="434.9" cy="160.8" r="2.8" fill="#1a3e7a"/>
  <circle cx="458.7" cy="162.5" r="2.8" fill="#1a3e7a"/>
  <circle cx="483.5" cy="149.9" r="2.8" fill="#1a3e7a"/>
  <circle cx="507.8" cy="136.8" r="2.8" fill="#1a3e7a"/>
  <circle cx="533.1" cy="107.4" r="2.8" fill="#1a3e7a"/>
  <circle cx="555.5" cy="85.5" r="2.8" fill="#1a3e7a"/>
  <circle cx="581.8" cy="70.8" r="2.8" fill="#1a3e7a"/>
  <circle cx="600.5" cy="63.0" r="2.8" fill="#1a3e7a"/>
  <rect x="462" y="182" width="6" height="6" fill="#8b3a2a"/>
  <text x="473" y="188" class="leg">Raw neural (ECE 0.102)</text>
  <circle cx="465" cy="201" r="3" fill="#1a3e7a"/>
  <text x="473" y="204" class="leg">Phys+MM cal (ECE 0.029)</text>
  <line x1="458" y1="215" x2="470" y2="215" stroke="#999999" stroke-width="1.1" stroke-dasharray="3,3"/>
  <text x="473" y="218" class="leg">Ideal calibration (y=x)</text>
</svg>
<figcaption>Figure 2. (A) Strict-LOFO selective abstention mean F1 vs. retained sequence coverage across 3,850 ArchiveII RNAs. (B) Base-pair reliability diagram across 72,770 predicted pairs: raw RiNALMo probabilities sit consistently below the y = x diagonal (overconfident, ECE 0.102), whereas physics-informed LOFO calibration tracks y = x across all major bins (ECE 0.029; the sparse 0.0-0.1 tail contains 175 pairs, 0.24% of samples).</figcaption>
</figure>

## Scope, Qualifications, and Next Steps

Four methodological boundaries apply to these numbers:

1. **Frozen backbones with lightweight 2D heads:** `RiNALMo-150M` and `RiNALMo-30M` were evaluated as frozen encoders with 8-epoch 2D-ResNet contact heads rather than full end-to-end fine-tuning of the `650M` checkpoint. End-to-end fine-tuning can raise absolute LOFO scores, though [Chen et al. (2026)](https://arxiv.org/abs/2603.22330) show that the ID-to-OOD collapse persists across full foundation models.
2. **Pretraining overlap:** `RiNALMo` was pretrained on `36M` non-coding RNAs from RNAcentral via masked language modeling; while structural labels from each held-out family were strictly excluded from both contact-head training and reliability fitting, sequence-level exposure during self-supervised pretraining cannot be ruled out.
3. **Sequence length cap and single-structure ground truth:** Filtering to $L \le 512$ excludes full-length `23S_rRNA` and long `16S_rRNA` domains, and `ArchiveII` assigns one canonical reference structure per sequence rather than multi-state conformational ensembles.
4. **Experimental chemical probing remains the next validation gate:** Evaluating whether physics-informed uncertainty correlates with real chemical reactivity errors on datasets such as Ribonanza, or guides which nucleotides to probe experimentally, requires dedicated retrospective masking and independent experimental validation.

Even within these bounds, the structural parallel to [Memo 06](/articles/counterfactual-recoverability-lean4/) is striking: across both formal Lean 4 theorem proving and biological RNA folding, **explicitly modelling when a neural system is out of its depth and routing to an orthogonal classical or algorithmic fallback captures most of the oracle upside without retraining the underlying foundation model.**

## References

- Chen, Z., Deng, Z., Deng, P., Liao, Y., Su, X., Ye, P., & Liu, X. (2026). *Fair splits flip the leaderboard: CHANRG reveals limited generalization in RNA secondary-structure prediction*. [arXiv:2603.22330](https://arxiv.org/abs/2603.22330).
- Geifman, Y., & El-Yaniv, R. (2017). *Selective Classification for Deep Neural Networks*. NeurIPS 2017. [arXiv:1705.08500](https://arxiv.org/abs/1705.08500).
- Guo, C., Pleiss, G., Sun, Y., & Weinberger, K. Q. (2017). *On Calibration of Modern Neural Networks*. ICML 2017. [arXiv:1706.04599](https://arxiv.org/abs/1706.04599).
- Lorenz, R., Bernhart, S. H., Höner zu Siederdissen, C., Tafer, H., Flamm, C., Stadler, P. F., & Hofacker, I. L. (2011). *ViennaRNA Package 2.0*. Algorithms for Molecular Biology, 6:26. [doi:10.1186/1748-7188-6-26](https://doi.org/10.1186/1748-7188-6-26).
- McCaskill, J. S. (1990). *The equilibrium partition function and base pair binding probabilities for RNA secondary structure*. Biopolymers, 29(6-7), 1105-1119. [doi:10.1002/bip.360290621](https://doi.org/10.1002/bip.360290621).
- Penić, R. J., Vlašić, T., Huber, R. G., Wan, Y., & Šikić, M. (2024). *RiNALMo: General-Purpose RNA Language Models Can Generalize Well on Structure Prediction Tasks*. [arXiv:2403.00043](https://arxiv.org/abs/2403.00043).
- Sloma, M. F., & Mathews, D. H. (2016). *Exact calculation of loop formation probability identifies folding motifs in RNA secondary structures*. RNA, 22(12), 1808-1818. [doi:10.1261/rna.053694.115](https://doi.org/10.1261/rna.053694.115).
- Szikszai, M., Wise, M., Datta, A., Ward, M., & Mathews, D. H. (2022). *Deep learning models for RNA secondary structure prediction (probably) do not generalize across families*. Bioinformatics, 38(16), 3892-3899. [doi:10.1093/bioinformatics/btac415](https://doi.org/10.1093/bioinformatics/btac415).
