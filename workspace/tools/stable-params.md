# 稳定分布的各种参数化

简短速查表，避免把 Mathematica、scipy 和「拉普拉斯式」归一化混在一起。

## 1. 哪种参数化用在哪里

| 系统 | 记法 | 参数化 |
|---|---|---|
| Mathematica | `StableDistribution[1, α, β, μ, σ]` | type **1**；当 `β=0, μ=0, σ=1` 时特征函数 $e^{-|t|^\alpha}$ |
| scipy | `levy_stable(alpha=α, beta=β, loc=μ, scale=σ)` | 默认 **S1** |
| 「拉普拉斯式」 | $E e^{-sX}=e^{-s^\alpha}$ | 正稳定分布，**尺度不同** |

对 `α<1`、`β=1`（positive stable），type1/S1 的特征函数为
$$
E e^{itX}=\exp\!\left(-|t|^\alpha
\left(1-i\tan\frac{\pi\alpha}{2}\,\operatorname{sgn}t\right)\right).
$$
`StableDistribution[0, ...]` 是 **S0**，不是 S1；不要把它代入下面的公式。

## 2. positive stable 的尺度

S1 版本的拉普拉斯变换为
$$
E e^{-sX_{S1}}=\exp\!\left(-\frac{s^\alpha}{\cos(\pi\alpha/2)}\right).
$$
「拉普拉斯式」版本 $X_{\mathrm{Lap}}$ 定义为 $E e^{-sX_{\mathrm{Lap}}}=e^{-s^\alpha}$。
两者的关系：
$$
X_{\mathrm{Lap}}=c\,X_{S1},\qquad
c=\left(\cos\frac{\pi\alpha}{2}\right)^{1/\alpha}.
$$
示例：$\alpha=0.5$：$c=1/2$；$\alpha=0.7$：$c\approx0.32364$；
$\alpha=0.9$：$c\approx0.12730$。

## 3. 矩

对 $0<p<\alpha$（以及积分收敛的负 $p$）：
$$
E X_{\mathrm{Lap}}^p=\frac{\Gamma(1-p/\alpha)}{\Gamma(1-p)},
\qquad
E X_{S1}^p=\frac{1}{c^p}\frac{\Gamma(1-p/\alpha)}{\Gamma(1-p)}.
$$
对 $Y=X\cos\Theta$：
$$
E|Y|^p=E X^p\,\frac{\Gamma((p+1)/2)}{\sqrt\pi\,\Gamma((p+2)/2)},
\qquad
f_Y(0)=\frac{E(1/X)}{\pi}.
$$
在 S1 中：
$$
f_Y(0)=\frac{c}{\pi}\Gamma\!\left(1+\frac1\alpha\right).
$$
验证 $\alpha=0.5$、$p=0.25$：$E X_{S1}^{0.25}=1.7201$，
$E|Y|^{0.25}=1.7201\cdot0.8594=1.4782$ —— 与来自
`04-positive-stable-projection` 的 MC 一致。

## 4. 密度算得慢：先建表

`Plot[PDF[StableDistribution[...], x]]` 内部带 `NIntegrate` 可能要算好几分钟。
在 `Plot` **之前**先做表/插值：

```wl
grid = Exp[Range[Log[10^-3], Log[20], (Log[20] - Log[10^-3])/200]];
tab = Table[{x, PDF[dist, x]}, {x, grid}];
f = Interpolation[tab, InterpolationOrder -> 3];
Plot[f[x], {x, 0, 10}]
```

只需要尾部时，用 `tools/heavy_tail.wl`，不要用 KDE。
