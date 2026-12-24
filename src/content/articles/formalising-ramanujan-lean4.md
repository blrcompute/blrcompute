---
title: "Formalising Ramanujan's Identities in Lean 4 with an 8B Model"
description: "Across 28 historically authentic Ramanujan theorems in Lean 4.9.0, Goedel-Prover-V2-8B in FP8 proved 20/28 (71.4%) in 19.6 minutes, exposing sharp gaps between algebraic proof skill, Mathlib API recall, and structural number theory."
author: "BLR Compute"
pubDate: 2026-12-23T18:00:00Z
displayDate: "December 2026"
subject: "Formal Math & Theorem Proving"
memoNumber: "07"
programme: formal-reasoning
readingTime: "4 min"
draft: false
---

Srinivasa Ramanujan left behind roughly 3,900 identities in his notebooks and letters with almost no proofs, leaving formal verification to Hardy and later mathematicians. To mark his birthday, I put together a clean **28-theorem Lean 4.9.0 + Mathlib v4.9.0 suite** drawn directly from Ramanujan's notebooks, *Journal of the Indian Mathematical Society* questions, and 1914–1919 papers, and ran **[`Goedel-LM/Goedel-Prover-V2-8B`](https://arxiv.org/abs/2508.03613)** in `FP8` (`Blind 8K`: up to `4` rounds × `2` samples at `max_tokens = 8192`, `temperature = 0.6`, `top_p = 0.95`, early-stopped per theorem).

Every completion was checked against the real Lean 4.9.0 kernel with static bans on `sorry`/`admit`/`axiom`/`native_decide`, exact theorem-header matching, and `#print axioms` verification allowing only standard axioms (`propext`, `Classical.choice`, `Quot.sound`).

In `19.6` minutes (`663,154` tokens), the 8B prover formally verified **`20 / 28` (`71.4%`)** theorems (`17` on Round 0, `+1` each on Rounds 1–3). The `8` failures fall cleanly into three distinct failure modes rather than one uniform difficulty curve.

## Results by Tier (`28` Ramanujan Theorems, `FP8` `Blind 8K`)

| Tier (7 theorems each) | Solved | Proved | Unsolved (`0 / 8`) |
| :--- | :-: | :--- | :--- |
| **1. Taxicab & Algebraic** | **`6 / 7`** | `1729` two ways, parametric 3-cubes, quartic/5th/7th power sums, 5 Ramanujan–Nagell solutions | `1729` minimality |
| **2. Nested & Cubic Radicals** | **`6 / 7`** | *JIMS* Q289 step & 3-level radical, `√(√5±2)`, `√(5+2√6)`, cube-root denesting (polynomial), `cos(2π/7)+cos(4π/7)+cos(6π/7) = -1/2` | cube-root denesting (`Real.rpow` form) |
| **3. Number Theory & Partitions** | **`5 / 7`** | `5 ∣ p(4)`, `7 ∣ p(5)`, `11 ∣ p(6)`, highly composite `12` & `60` | divisor convolution at `n = 6`, prime Ramanujan sum `c_p(n)` |
| **4. Analytic & Frontier** | **`3 / 7`** | telescoping series, Ramanujan–Nagell exclusion (`n ≤ 20`), golden continued fraction | 1-term `1/π` bound (`< 10⁻⁵`), `5 ∣ p(5n+4)`, general divisor convolution, full Ramanujan–Nagell |

<figure>
<svg viewBox="0 0 640 218" width="640" height="218" role="img" aria-label="Ramanujan-Bench Lean 4.9.0 solve rates across four difficulty tiers" xmlns="http://www.w3.org/2000/svg">
  <style>
    .lbl { font: 11px "IBM Plex Mono", ui-monospace, monospace; fill: #111111; }
    .ax  { font: 10px "IBM Plex Mono", ui-monospace, monospace; fill: #555555; }
    .val { font: 600 10.5px "IBM Plex Mono", ui-monospace, monospace; fill: #111111; }
  </style>
  <line x1="210" y1="24" x2="210" y2="168" stroke="#999999" stroke-width="1"/>
  <line x1="264" y1="24" x2="264" y2="168" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <line x1="318" y1="24" x2="318" y2="168" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <line x1="372" y1="24" x2="372" y2="168" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <line x1="426" y1="24" x2="426" y2="168" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <line x1="480" y1="24" x2="480" y2="168" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <line x1="534" y1="24" x2="534" y2="168" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <line x1="588" y1="24" x2="588" y2="168" stroke="#e2e2e2" stroke-width="1" stroke-dasharray="2,3"/>
  <text x="210" y="184" text-anchor="middle" class="ax">0</text>
  <text x="318" y="184" text-anchor="middle" class="ax">2</text>
  <text x="426" y="184" text-anchor="middle" class="ax">4</text>
  <text x="534" y="184" text-anchor="middle" class="ax">6</text>
  <text x="588" y="184" text-anchor="middle" class="ax">7</text>
  <text x="399" y="203" text-anchor="middle" class="ax">Kernel-verified Lean 4.9.0 theorems solved out of 7 per tier (pass@8, 8K cap)</text>
  <text x="200" y="48" text-anchor="end" class="lbl">1. Taxicab &amp; Algebraic</text>
  <rect x="210" y="34" width="378" height="20" fill="#eeeeee"/>
  <rect x="210" y="34" width="324" height="20" fill="#1a3e7a"/>
  <text x="596" y="48" class="val">6/7</text>
  <text x="200" y="84" text-anchor="end" class="lbl">2. Nested &amp; Cubic Radicals</text>
  <rect x="210" y="70" width="378" height="20" fill="#eeeeee"/>
  <rect x="210" y="70" width="324" height="20" fill="#1a3e7a"/>
  <text x="596" y="84" class="val">6/7</text>
  <text x="200" y="120" text-anchor="end" class="lbl">3. Number Theory</text>
  <rect x="210" y="106" width="378" height="20" fill="#eeeeee"/>
  <rect x="210" y="106" width="270" height="20" fill="#1a3e7a"/>
  <text x="596" y="120" class="val">5/7</text>
  <text x="200" y="156" text-anchor="end" class="lbl">4. Analytic &amp; Frontier</text>
  <rect x="210" y="142" width="378" height="20" fill="#eeeeee"/>
  <rect x="210" y="142" width="162" height="20" fill="#7a2e1a"/>
  <text x="596" y="156" class="val">3/7</text>
</svg>
<figcaption>Figure 1. Goedel-Prover-V2-8B (FP8, Blind 8K, pass@8) solve count across four 7-theorem tiers of Ramanujan identities in Lean 4.9.0 + Mathlib v4.9.0.</figcaption>
</figure>

## What the 8B Prover Got Right

Several proofs were genuinely non-trivial, not just `norm_num` or `ring` one-liners:

- **`cos(2π/7) + cos(4π/7) + cos(6π/7) = -1/2` (`4,009` tokens, Round 0):** The model spontaneously constructed the textbook telescoping trick, multiplying the sum by `2 * Real.sin (Real.pi / 7)`, expanding each product into differences of sines, and cancelling `Real.sin (Real.pi / 7) ≠ 0`.
- **Ramanujan–Nagell exclusion for all `n ≤ 20` (`6,584` tokens, Round 0):** Proved `x^2 + 7 ≠ 2^n` for every `n ≤ 20` outside `{3, 4, 5, 7, 15}` by splitting cases with `interval_cases` and bounding `x` per exponent, verifying in `23.3s`.
- **Highly composite `60` (`2,925` tokens, Round 3) and base partition congruences `5 ∣ p(4)`, `7 ∣ p(5)`, `11 ∣ p(6)`:** All five verified cleanly against Mathlib's `Nat.divisors` and `Nat.Partition`.

## Three Distinct Walls in the 8 Unsolved Theorems

The eight failures separate cleanly into three mechanisms:

1. **Representation friction (`poly` vs `rpow`).** Ramanujan's Notebook cube-root denesting $\sqrt[3]{\sqrt[3]{2} - 1} = \sqrt[3]{\frac{1}{9}} - \sqrt[3]{\frac{2}{9}} + \sqrt[3]{\frac{4}{9}}$ was included twice: once as an algebraic relation (`a^3 = 2`, `b^3 = 9`, `((1 - a + a^2) / b)^3 = a - 1`) and once directly with `Real.rpow`. The model solved the polynomial form on **Round 0 in `2,608` tokens** with a clean `calc` chain (`a^4 = 2a`, `a^5 = 2a^2`, `a^6 = 4`), then failed **`0 / 8`** on the `Real.rpow` form (`7,776` mean tokens, `5` `unsolved_goals`, `2` `truncated`, `1` `contains_sorry`). The mathematical step was identical; `Real.rpow` monotonicity and sign lemmas broke the proof search.
2. **Mathlib API blind spots on finite checks.** On `ramanujan_divisor_conv_6` (a finite arithmetic check of Ramanujan's 1916 divisor-sum convolution at `n = 6`), the prover failed **`8 / 8` times with `unknown_identifier`** (`3,597` mean tokens), repeatedly hallucinating lemma names to unfold `ArithmeticFunction.sigma`. Similarly, on `ramanujan_pi_one_term_bound` (`|9801 / (2206√2) - π| < 10⁻⁵`), it never recalled Mathlib v4.9.0's `Real.pi_gt_3141592` / `Real.pi_lt_3141593` bounds and burned `6 / 8` attempts hitting the `8,192`-token ceiling. On `ramanujan_1729_minimal`, case-splitting `(a, b, c, d)` up to `12` without a compact `decide` reduction likewise truncated `6 / 8` attempts (`7,864` mean tokens).
3. **True structural number theory.** As expected, the three general frontier theorems (`5 ∣ p(5n + 4)`, general divisor-sum convolution, and the full Ramanujan–Nagell theorem) plus the prime Ramanujan sum `c_p(n)` went `0 / 8`. Proving them requires modular forms, Eisenstein series, or algebraic number theory in $\mathbb{Z}[\frac{1 + \sqrt{-7}}{2}]$ that cannot be bridged by local tactic search alone.

## Takeaway

An 8B prover in `FP8` already handles a surprising share of Ramanujan's algebraic and finite notebook identities (`20 / 28`, including telescoping trigonometric sums and bounded Diophantine exclusions). Where it fails on *tractable* problems (`rpow` denesting, `ArithmeticFunction.sigma`, `π` bounds), the bottleneck is rarely mathematical insight; it is representation and Mathlib API recall, which is a much narrower gap than the structural wall separating finite checks from Ramanujan's general theorems.

## References

1. Yong Lin, Shange Tang, Bohan Lyu, et al. (2025). *Goedel-Prover-V2: Scaling Formal Theorem Proving with Scaffolded Data Synthesis and Self-Correction.* [arXiv:2508.03613](https://arxiv.org/abs/2508.03613).
2. Srinivasa Ramanujan (1914). *Modular Equations and Approximations to $\pi$.* Quarterly Journal of Mathematics, 45, 350–372.
3. Srinivasa Ramanujan (1915). *Highly Composite Numbers.* Proceedings of the London Mathematical Society, s2-14(1), 347–409.
4. Srinivasa Ramanujan (1919). *Some Properties of $p(n)$, the Number of Partitions of $n$.* Proceedings of the Cambridge Philosophical Society, 19, 207–210.
5. Bruce C. Berndt (1985–1998). *Ramanujan's Notebooks, Parts I–V.* Springer-Verlag.
