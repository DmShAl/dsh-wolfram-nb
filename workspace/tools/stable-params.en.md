# Parameterizations of stable distributions

A short cheat sheet to avoid mixing Mathematica, scipy and the “Laplace-style” normalization.

## 1. Which parameterization is used where

| System | Notation | Parameterization |
|---|---|---|
| Mathematica | `StableDistribution[1, α, β, μ, σ]` | type **1**; with `β=0, μ=0, σ=1` the characteristic function is $e^{-|t|^\alpha}$ |
| scipy | `levy_stable(alpha=α, beta=β, loc=μ, scale=σ)` | **S1** by default |
| “Laplace-style” | $E e^{-sX}=e^{-s^\alpha}$ | positive stable, **different scale** |

For `α<1`, `β=1` (positive stable), the type1/S1 characteristic function is
$$
E e^{itX}=\exp\!\left(-|t|^\alpha
\left(1-i\tan\frac{\pi\alpha}{2}\,\operatorname{sgn}t\right)\right).
$$
`StableDistribution[0, ...]` is **S0**, not S1; do not substitute it into the formulas below.

## 2. Scale of the positive stable distribution

The Laplace transform of the S1 version is
$$
E e^{-sX_{S1}}=\exp\!\left(-\frac{s^\alpha}{\cos(\pi\alpha/2)}\right).
$$
The “Laplace-style” version $X_{\mathrm{Lap}}$ is defined by
$E e^{-sX_{\mathrm{Lap}}}=e^{-s^\alpha}$. The relation is
$$
X_{\mathrm{Lap}}=c\,X_{S1},\qquad
c=\left(\cos\frac{\pi\alpha}{2}\right)^{1/\alpha}.
$$
Examples: $\alpha=0.5$: $c=1/2$; $\alpha=0.7$: $c\approx0.32364$;
$\alpha=0.9$: $c\approx0.12730$.

## 3. Moments

For $0<p<\alpha$ (and for negative $p$ where the integral converges):
$$
E X_{\mathrm{Lap}}^p=\frac{\Gamma(1-p/\alpha)}{\Gamma(1-p)},
\qquad
E X_{S1}^p=\frac{1}{c^p}\frac{\Gamma(1-p/\alpha)}{\Gamma(1-p)}.
$$
For $Y=X\cos\Theta$:
$$
E|Y|^p=E X^p\,\frac{\Gamma((p+1)/2)}{\sqrt\pi\,\Gamma((p+2)/2)},
\qquad
f_Y(0)=\frac{E(1/X)}{\pi}.
$$
In S1:
$$
f_Y(0)=\frac{c}{\pi}\Gamma\!\left(1+\frac1\alpha\right).
$$
Check for $\alpha=0.5$, $p=0.25$: $E X_{S1}^{0.25}=1.7201$,
$E|Y|^{0.25}=1.7201\cdot0.8594=1.4782$ — consistent with the Monte Carlo from
`04-positive-stable-projection`.

## 4. Density is slow: build a table first

`Plot[PDF[StableDistribution[...], x]]` contains an internal `NIntegrate` and can take
minutes. Build a table/interpolation **before** `Plot`:

```wl
grid = Exp[Range[Log[10^-3], Log[20], (Log[20] - Log[10^-3])/200]];
tab = Table[{x, PDF[dist, x]}, {x, grid}];
f = Interpolation[tab, InterpolationOrder -> 3];
Plot[f[x], {x, 0, 10}]
```

When only the tail matters, use `tools/heavy_tail.wl`, not a KDE.
