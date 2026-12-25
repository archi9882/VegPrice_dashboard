// 時間序列分析函式庫。全部是純函式，輸入數字陣列。以 statsmodels 核對過（見 check_stats.py）。
window.TS = (() => {
  const sum = a => a.reduce((s, x) => s + x, 0), mean = a => sum(a) / a.length;
  const variance = a => { const m = mean(a); return sum(a.map(x => (x - m) ** 2)) / a.length; };
  const median = a => { const b = [...a].sort((x, y) => x - y), n = b.length; return n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2; };
  const diff = a => a.slice(1).map((x, i) => x - a[i]);

  // 內部缺值以線性內插補上，頭尾缺值裁掉
  function fill(y) {
    let a = 0, b = y.length - 1; while (a <= b && y[a] == null) a++; while (b >= a && y[b] == null) b--;
    const out = y.slice(a, b + 1); let filled = 0;
    for (let i = 0; i < out.length; i++) if (out[i] == null) { let j = i; while (out[j] == null) j++; const l = out[i - 1], r = out[j], n = j - i + 1; for (let k = i; k < j; k++) { out[k] = l + (r - l) * (k - i + 1) / n; filled++; } i = j; }
    return { y: out, start: a, filled };
  }

  // 最小平方法（常態方程式＋部分選主元）
  function ols(X, y) {
    const k = X[0].length, n = y.length, A = Array.from({ length: k }, () => new Array(2 * k).fill(0)), b = new Array(k).fill(0);
    for (let t = 0; t < n; t++) for (let i = 0; i < k; i++) { b[i] += X[t][i] * y[t]; for (let j = 0; j < k; j++) A[i][j] += X[t][i] * X[t][j]; }
    for (let i = 0; i < k; i++) A[i][k + i] = 1;
    for (let c = 0; c < k; c++) {
      let p = c; for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      if (Math.abs(A[p][c]) < 1e-12) return null; [A[c], A[p]] = [A[p], A[c]];
      const d = A[c][c]; for (let j = 0; j < 2 * k; j++) A[c][j] /= d;
      for (let r = 0; r < k; r++) if (r !== c) { const f = A[r][c]; if (f) for (let j = 0; j < 2 * k; j++) A[r][j] -= f * A[c][j]; }
    }
    const inv = A.map(r => r.slice(k)), beta = inv.map(r => sum(r.map((v, j) => v * b[j])));
    const resid = y.map((v, t) => v - sum(X[t].map((x, i) => x * beta[i]))), ssr = sum(resid.map(e => e * e)), s2 = ssr / (n - k);
    return { beta, resid, ssr, se: inv.map((r, i) => Math.sqrt(s2 * r[i])), n, k };
  }

  function acf(y, L) { const m = mean(y), c0 = sum(y.map(x => (x - m) ** 2)), r = []; for (let k = 0; k <= L; k++) { let s = 0; for (let t = k; t < y.length; t++) s += (y[t] - m) * (y[t - k] - m); r.push(s / c0); } return r; }
  function pacf(y, L) { // Levinson–Durbin
    const r = acf(y, L), out = [1]; let phi = [];
    for (let k = 1; k <= L; k++) { let a = r[k], b = 1; for (let j = 1; j < k; j++) { a -= phi[j - 1] * r[k - j]; b -= phi[j - 1] * r[j]; } const p = a / b, nx = []; for (let j = 1; j < k; j++) nx.push(phi[j - 1] - p * phi[k - j - 1]); nx.push(p); phi = nx; out.push(p); }
    return out;
  }
  const lgam = z => { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let x = z, y = z, t = x + 5.5; t -= (x + .5) * Math.log(t); let s = 1.000000000190015; for (const v of c) s += v / ++y; return -t + Math.log(2.5066282746310005 * s / x); };
  function chi2sf(x, k) { const a = k / 2, z = x / 2; if (z <= 0) return 1; const g = Math.exp(-z + a * Math.log(z) - lgam(a));
    if (z < a + 1) { let s = 1 / a, d = s; for (let n = 1; n < 500; n++) { d *= z / (a + n); s += d; if (d < s * 1e-12) break; } return 1 - s * g; }
    let b = z + 1 - a, c = 1e300, d = 1 / b, h = d; for (let i = 1; i < 500; i++) { const an = -i * (i - a); b += 2; d = 1 / (an * d + b); c = b + an / c; const e = d * c; h *= e; if (Math.abs(e - 1) < 1e-12) break; } return g * h; }
  function normcdf(x) { const p = .5 * chi2sf(x * x, 1); return x < 0 ? p : 1 - p; }
  function ljungBox(y, L, df = 0) { const n = y.length, r = acf(y, L), q = n * (n + 2) * sum(r.slice(1).map((v, i) => v * v / (n - i - 1))); return { lag: L, q, p: chi2sf(q, L - df) }; }

  // ADF（含常數項），落後期以 AIC 選，p 值用 MacKinnon (1994) 近似
  function adf(y) {
    const d = diff(y), n = y.length, P = Math.min(Math.ceil(12 * (n / 100) ** .25), Math.floor(n / 2) - 2);
    const fit = (p, from) => { const X = [], Y = []; for (let t = from; t < d.length; t++) { const r = [y[t], 1]; for (let j = 1; j <= p; j++) r.push(d[t - j]); X.push(r); Y.push(d[t]); } return ols(X, Y); };
    let best = null; for (let p = 0; p <= P; p++) { const f = fit(p, P); if (!f) continue; const aic = f.n * Math.log(f.ssr / f.n) + 2 * f.k; if (!best || aic < best.aic) best = { p, aic }; }
    if (!best) return null; const f = fit(best.p, best.p), tau = f.beta[0] / f.se[0];
    let p; if (tau > 2.74) p = 1; else if (tau < -18.83) p = 0; else { const c = tau <= -1.61 ? [2.1659, 1.4412, .038269] : [1.7339, .93202, -.12745, -.010368]; p = normcdf(c.reduce((s, v, i) => s + v * tau ** i, 0)); }
    return { stat: tau, p, lags: best.p };
  }
  // KPSS（水準平穩），帶寬用 Hobijn 等人的自動選擇，p 值在查表範圍 0.01–0.10 內插
  function kpss(y) {
    const n = y.length, m = mean(y), e = y.map(x => x - m); let S = 0, eta = 0; for (const v of e) { S += v; eta += S * S; } eta /= n * n;
    const g = k => { let s = 0; for (let t = k; t < n; t++) s += e[t] * e[t - k]; return s; };
    const cov = Math.floor(n ** (2 / 9)); let s0 = g(0) / n, s1 = 0; for (let i = 1; i <= cov; i++) { const p = g(i) / (n / 2); s0 += p; s1 += i * p; }
    const L = Math.min(Math.floor(1.1447 * ((s1 / s0) ** 2) ** (1 / 3) * n ** (1 / 3)), n - 1);
    let s = g(0); for (let i = 1; i <= L; i++) s += 2 * g(i) * (1 - i / (L + 1)); const stat = eta / (s / n), c = [.347, .463, .574, .739], q = [.1, .05, .025, .01];
    let p = stat <= c[0] ? .1 : stat >= c[3] ? .01 : null; if (p == null) for (let i = 0; i < 3; i++) if (stat <= c[i + 1]) { p = q[i] + (q[i + 1] - q[i]) * (stat - c[i]) / (c[i + 1] - c[i]); break; }
    return { stat, p, lags: L };
  }

  // LOESS（等距，degree 1）
  function loess(y, q, w) {
    const n = y.length, h = (q - 1) / 2, out = new Array(n);
    for (let i = 0; i < n; i++) {
      let a, b, D; if (q >= n) { a = 0; b = n - 1; D = Math.max(i, n - 1 - i) + Math.floor((q - n) / 2); } else { a = Math.min(Math.max(0, i - h), n - q); b = a + q - 1; D = Math.max(i - a, b - i); }
      let s0 = 0, s1 = 0, s2 = 0, t0 = 0, t1 = 0; for (let j = a; j <= b; j++) { const u = Math.abs(j - i); let k = u <= .001 * D ? 1 : u <= .999 * D ? (1 - (u / D) ** 3) ** 3 : 0; if (w) k *= w[j]; const x = j - i; s0 += k; s1 += k * x; s2 += k * x * x; t0 += k * y[j]; t1 += k * x * y[j]; }
      const det = s0 * s2 - s1 * s1; out[i] = Math.abs(det) > 1e-12 ? (s2 * t0 - s1 * t1) / det : t0 / s0;
    } return out;
  }
  const ma = (a, k) => { const o = []; let s = 0; a.forEach((v, i) => { s += v; if (i >= k) s -= a[i - k]; if (i >= k - 1) o.push(s / k); }); return o; };
  // STL（Cleveland 等人 1990），週期性季節項、robust 外圈
  function stl(y, m, outer = 5) {
    const n = y.length, nt = (() => { let k = Math.ceil(1.5 * m); return k % 2 ? k : k + 1; })(), nl = m % 2 ? m : m + 1; let T = new Array(n).fill(0), S = new Array(n).fill(0), w = null;
    for (let o = 0; o <= outer; o++) {
      for (let it = 0; it < 2; it++) {
        const d = y.map((v, i) => v - T[i]), C = new Array(n + 2 * m);
        for (let k = 0; k < m; k++) { let s = 0, z = 0; for (let i = k; i < n; i += m) { const u = w ? w[i] : 1; s += u * d[i]; z += u; } const v = z > 1e-9 ? s / z : 0; for (let i = k; i < C.length; i += m) C[i] = v; }
        const L = loess(ma(ma(ma(C, m), m), 3), nl); S = S.map((_, i) => C[i + m] - L[i]); T = loess(y.map((v, i) => v - S[i]), nt, w);
      }
      if (o < outer) { const r = y.map((v, i) => Math.abs(v - S[i] - T[i])), h = 6 * median(r); w = r.map(v => h < 1e-12 ? 1 : v <= .001 * h ? 1 : v >= .999 * h ? 0 : (1 - (v / h) ** 2) ** 2); }
    }
    const R = y.map((v, i) => v - S[i] - T[i]), str = a => Math.max(0, 1 - variance(R) / variance(R.map((v, i) => v + a[i])));
    return { trend: T, seasonal: S, resid: R, strengthTrend: str(T), strengthSeasonal: str(S) };
  }

  function nelderMead(f, x0, step, iters = 400) {
    const n = x0.length; let s = [x0, ...x0.map((_, i) => x0.map((v, j) => j === i ? v + step[i] : v))].map(x => ({ x, v: f(x) }));
    for (let t = 0; t < iters; t++) {
      s.sort((a, b) => a.v - b.v); if (Math.abs(s[n].v - s[0].v) < 1e-10 * (Math.abs(s[0].v) + 1e-10)) break;
      const c = x0.map((_, j) => sum(s.slice(0, n).map(p => p.x[j])) / n), at = k => { const x = c.map((v, j) => v + k * (s[n].x[j] - v)); return { x, v: f(x) }; };
      const r = at(-1); if (r.v < s[0].v) { const e = at(-2); s[n] = e.v < r.v ? e : r; } else if (r.v < s[n - 1].v) s[n] = r; else { const k = at(r.v < s[n].v ? -.5 : .5); if (k.v < Math.min(r.v, s[n].v)) s[n] = k; else s = s.map((p, i) => { if (!i) return p; const x = p.x.map((v, j) => s[0].x[j] + .5 * (v - s[0].x[j])); return { x, v: f(x) }; }); }
    } s.sort((a, b) => a.v - b.v); return s[0];
  }
  const toCoef = u => { let p = []; for (const v of u) { const r = Math.tanh(v), q = p.map((x, j) => x - r * p[p.length - 1 - j]); q.push(r); p = q; } return p; }; // 保證平穩／可逆
  // ARIMA(p,d,q)，d 為 0 或 1；d=0 時以樣本平均為常數項，d=1 時無漂移項。條件平方和估計，多個起點取最佳
  function arimaFit(y, p, q, d = 1, warm = null) {
    const mu = d ? 0 : mean(y), z = d ? diff(y) : y.map(v => v - mu), P = 2, run = u => { const f = toCoef(u.slice(0, p)), g = toCoef(u.slice(p)).map(v => -v), e = new Array(z.length).fill(0); let s = 0; for (let t = P; t < z.length; t++) { let h = 0; for (let j = 0; j < p; j++) h += f[j] * z[t - 1 - j]; for (let j = 0; j < q; j++) h += g[j] * e[t - 1 - j]; e[t] = z[t] - h; s += e[t] ** 2; } return { s, e, f, g }; };
    const starts = warm ? [warm] : [[.1, .1, .1, .1], [.9, 0, 1.2, 0], [-.6, 0, -.6, 0]].map(a => [...a.slice(0, p), ...a.slice(2, 2 + q)]);
    let best = null; if (p + q) for (const x of starts) { const o = nelderMead(v => run(v).s, x, x.map(() => .3)); if (!best || o.v < best.v) best = o; }
    const u = best ? best.x : [], r = run(u), n = z.length - P, k = p + q + 1 + (d ? 0 : 1), s2 = r.s / n;
    return { p, d, q, u, mu, ar: r.f, ma: r.g, resid: r.e.slice(P), s2, aicc: n * Math.log(s2) + 2 * k + 2 * k * (k + 1) / (n - k - 1), z, e: r.e, last: y[y.length - 1] };
  }
  // d 以 KPSS 5% 決定，p、q（各 0–2）以 AICc 決定
  function arimaSelect(y) { const d = kpss(y).p < .05 ? 1 : 0; let b = null; for (let p = 0; p <= 2; p++) for (let q = 0; q <= 2; q++) { const f = arimaFit(y, p, q, d); if (!b || f.aicc < b.aicc) b = f; } return b; }
  function arimaForecast(f, h) {
    const z = [...f.z], e = [...f.e], n = z.length, m = [], v = [], psi = [1]; let y = f.last, c = 0, s = 0;
    for (let i = 0; i < h; i++) { let a = 0; for (let j = 0; j < f.p; j++) a += f.ar[j] * z[n + i - 1 - j]; for (let j = 0; j < f.q; j++) a += f.ma[j] * e[n + i - 1 - j]; z.push(a); e.push(0); y += a; m.push(f.d ? y : f.mu + a);
      if (i) { let x = i <= f.q ? f.ma[i - 1] : 0; for (let j = 1; j <= Math.min(i, f.p); j++) x += f.ar[j - 1] * psi[i - j]; psi.push(x); } c += psi[i]; s += (f.d ? c : psi[i]) ** 2; v.push(f.s2 * s); } return { mean: m, var: v };
  }
  // 阻尼趨勢指數平滑 ETS(A,Ad,N)
  function ets(y, h) {
    const lg = v => 1 / (1 + Math.exp(-v)), run = u => { const a = lg(u[0]), b = a * lg(u[1]), f = .8 + .18 * lg(u[2]); let l = u[3], t = u[4], s = 0; for (const v of y) { const e = v - l - f * t; l = l + f * t + a * e; t = f * t + b * e; s += e * e; } return { s, a, b, f, l, t }; };
    const sd = Math.sqrt(variance(diff(y))) || .1, o = nelderMead(u => run(u).s, [1, -2, 1, y[0], 0], [1, 1, 1, sd, sd / 2], 600), r = run(o.x), s2 = r.s / (y.length - 5), m = [], v = []; let k = 0, acc = 1;
    for (let i = 1; i <= h; i++) { k += r.f ** i; m.push(r.l + k * r.t); v.push(s2 * acc); acc += (r.a + r.b * k) ** 2; } return { mean: m, var: v, alpha: r.a, beta: r.b, phi: r.f };
  }

  const MODELS = { avg: '平均模型', naive: '單純預測', snaive: '季節單純', ets: '阻尼 ETS', arima: 'ARIMA', stl: 'STL＋ARIMA' };
  // ARIMA 與 STL＋ARIMA 的平均。兩者誤差高度相關，標準差取平均（等同假設完全相關），區間偏保守
  const average = (a, b) => ({ mean: a.mean.map((v, i) => (v + b.mean[i]) / 2), var: a.var.map((v, i) => ((Math.sqrt(v) + Math.sqrt(b.var[i])) / 2) ** 2), label: `ARIMA${a.label} 與 STL＋ARIMA${b.label} 各半` });
  function forecast(y, h, model, m = 52, order = null) {
    const n = y.length;
    if (model === 'avg') return average(forecast(y, h, 'arima', m), forecast(y, h, 'stl', m));
    if (model === 'naive') { const s2 = mean(diff(y).map(d => d * d)); return { mean: new Array(h).fill(y[n - 1]), var: Array.from({ length: h }, (_, i) => s2 * (i + 1)), label: '' }; }
    if (model === 'snaive') { const e = y.slice(m).map((v, i) => v - y[i]), s2 = mean(e.map(d => d * d)); return { mean: Array.from({ length: h }, (_, i) => y[n - m + i % m]), var: Array.from({ length: h }, (_, i) => s2 * (Math.floor(i / m) + 1)), label: '' }; }
    if (model === 'ets') { const f = ets(y, h); return { ...f, label: `α=${f.alpha.toFixed(2)}, β=${f.beta.toFixed(2)}, φ=${f.phi.toFixed(2)}` }; }
    const d = model === 'stl' ? stl(y, m) : null, x = d ? y.map((v, i) => v - d.seasonal[i]) : y, f = order ? arimaFit(x, order.p, order.q, order.d, order.u) : arimaSelect(x), r = arimaForecast(f, h);
    return { mean: r.mean.map((v, i) => d ? v + d.seasonal[n - m + i % m] : v), var: r.var, label: `(${f.p},${f.d},${f.q})`, order: f, resid: f.resid, k: f.p + f.q };
  }
  // 滾動原點回測：最後 52 期內每 4 期重估一次，只用當時已知的資料；誤差以原始價格計
  function backtest(y, h, m = 52, back = x => x) {
    const n = y.length, names = ['naive', 'snaive', 'ets', 'arima', 'stl', 'avg'], made = {}, start = n - 52, res = {};
    if (start < 2 * m + 8) return null; const P = y.map(back), scale = mean(diff(P.slice(0, start)).map(Math.abs));
    for (const k of names) { let order = null, ae = 0, pe = 0, c = 0, hit = 0; for (let o = start; o + h <= n; o += 4) { const f = k === 'avg' ? average(made['arima' + o], made['stl' + o]) : forecast(y.slice(0, o), h, k, m, order); made[k + o] = f; order = f.order || null; for (let i = 0; i < h; i++) { const a = P[o + i], e = Math.abs(a - back(f.mean[i])); ae += e; pe += e / a; c++; if (Math.abs(y[o + i] - f.mean[i]) <= 1.2816 * Math.sqrt(f.var[i])) hit++; } } res[k] = { model: k, mae: ae / c, mape: pe / c * 100, mase: ae / c / scale, cover: hit / c * 100, n: c }; }
    return names.map(k => res[k]).sort((a, b) => a.mase - b.mase);
  }

  // 均值轉折點：PELT，平方誤差成本，罰則 = k × 變異數 × ln(n)
  function pelt(y, k = 3, min = 8) {
    const n = y.length, c = [0], c2 = [0]; y.forEach((v, i) => { c.push(c[i] + v); c2.push(c2[i] + v * v); });
    const cost = (a, b) => c2[b] - c2[a] - (c[b] - c[a]) ** 2 / (b - a), pen = k * variance(y) * Math.log(n), F = [-pen], prev = [0]; let R = [0];
    for (let t = 1; t <= n; t++) { let bv = Infinity, bi = 0; for (const s of R) if (t - s >= min && F[s] < Infinity) { const v = F[s] + cost(s, t) + pen; if (v < bv) { bv = v; bi = s; } } F[t] = bv; prev[t] = bi; R = R.filter(s => t - s < min || F[s] + cost(s, t) <= F[t]); R.push(t); }
    const out = []; let t = n; while (t > 0) { out.unshift([prev[t], t]); t = prev[t]; } return out.map(([a, b]) => ({ from: a, to: b, mean: (c[b] - c[a]) / (b - a) }));
  }
  const robustZ = r => { const m = median(r), s = 1.4826 * median(r.map(v => Math.abs(v - m))) || 1; return r.map(v => (v - m) / s); };

  // 預白化交叉相關：x 配適 AR(p)（AIC），同一濾波套用到 y。lag > 0 表示 x 領先 y
  function ccf(x, y, L) {
    const mx = mean(x), my = mean(y), a = x.map(v => v - mx), b = y.map(v => v - my), n = a.length, P = 8; let best = null;
    for (let p = 0; p <= P; p++) { let f = { beta: [], ssr: sum(a.slice(P).map(v => v * v)) }; if (p) { const X = [], Y = []; for (let t = P; t < n; t++) { X.push(Array.from({ length: p }, (_, j) => a[t - 1 - j])); Y.push(a[t]); } f = ols(X, Y) || f; } const aic = (n - P) * Math.log(f.ssr / (n - P)) + 2 * p; if (!best || aic < best.aic) best = { aic, p, beta: f.beta }; }
    const flt = s => s.slice(best.p).map((v, i) => v - sum(best.beta.map((c, j) => c * s[i + best.p - 1 - j]))), u = flt(a), v = flt(b), mu = mean(u), mv = mean(v), N = u.length, sd = N * Math.sqrt(variance(u) * variance(v)), out = [];
    for (let k = -L; k <= L; k++) { let s = 0; for (let t = 0; t < N; t++) if (t + k >= 0 && t + k < N) s += (u[t] - mu) * (v[t + k] - mv); out.push({ lag: k, r: s / sd }); } return { p: best.p, n: N, rows: out };
  }
  return { mean, variance, median, diff, fill, ols, acf, pacf, chi2sf, ljungBox, adf, kpss, loess, stl, arimaFit, arimaSelect, arimaForecast, ets, forecast, backtest, pelt, robustZ, ccf, MODELS };
})();
