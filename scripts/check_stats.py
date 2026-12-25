"""以 statsmodels 核對 stats.js。用法：python3 check_stats.py data/history.json"""
import json, subprocess, sys, os, numpy as np, warnings; warnings.filterwarnings("ignore")
from statsmodels.tsa.stattools import adfuller, kpss, acf, pacf
from statsmodels.stats.diagnostic import acorr_ljungbox
from statsmodels.tsa.seasonal import STL
from statsmodels.tsa.arima.model import ARIMA
here = os.path.dirname(os.path.abspath(__file__)); rows = json.load(open(sys.argv[1]))["rows"]
for name in ("甘藍-初秋", "番茄-牛番茄", "蕹菜-小葉", "洋蔥-進口", "青蔥-北蔥"):
    r = next(x for x in rows if x["作物名稱"] == name); y = np.array([float(v) if v else np.nan for v in r["每週均價"].split(",")]); y = np.log(y)
    ok = np.where(~np.isnan(y))[0]; y = np.interp(np.arange(ok[0], ok[-1] + 1), ok, y[ok]); n = len(y)
    js = "global.window={};require(process.argv[1]);const T=window.TS,y=JSON.parse(require('fs').readFileSync(0));const t0=Date.now();const bt=T.backtest(y,8,52,Math.exp);const ms=Date.now()-t0;const s=T.stl(y,52),f=T.arimaFit(y,1,1),f0=T.arimaFit(y,2,1,0);console.log(JSON.stringify({adf:T.adf(y),adfd:T.adf(T.diff(y)),kpss:T.kpss(y),acf:T.acf(y,26),pacf:T.pacf(y,26),lb:T.ljungBox(T.diff(y),13),s,ar:f.ar,ma:f.ma,s2:f.s2,fc:T.arimaForecast(f,8),f0:{c:[...f0.ar,...f0.ma],s2:f0.s2,...T.arimaForecast(f0,8)},ord:T.arimaSelect(y).aicc,bt,ms,pelt:T.pelt(y).length}))"
    j = json.loads(subprocess.run(["node", "-e", js, here + "/../panel/stats.js"], input=json.dumps(list(y)), capture_output=True, text=True, check=True).stdout)
    a, d, k = adfuller(y), adfuller(np.diff(y)), kpss(y, nlags="auto"); lb = acorr_ljungbox(np.diff(y), [13])
    s = STL(y, period=52, seasonal=100001, seasonal_deg=0, trend=79, low_pass=53, robust=True).fit(inner_iter=2, outer_iter=5)
    m = ARIMA(y, order=(1, 1, 1)).fit(); g = m.get_forecast(8)
    print(name, n)
    print("  ADF  %.4f/%.4f p %.4f/%.4f lag %d/%d | diff %.4f/%.4f" % (j["adf"]["stat"], a[0], j["adf"]["p"], a[1], j["adf"]["lags"], a[2], j["adfd"]["stat"], d[0]))
    print("  KPSS %.4f/%.4f p %.3f/%.3f lag %d/%d | LB %.3f/%.3f p %.4f/%.4f" % (j["kpss"]["stat"], k[0], j["kpss"]["p"], k[1], j["kpss"]["lags"], k[2], j["lb"]["q"], lb.lb_stat.iloc[0], j["lb"]["p"], lb.lb_pvalue.iloc[0]))
    print("  max|dACF| %.1e max|dPACF| %.1e | STL maxdiff T %.4f S %.4f" % (abs(np.array(j["acf"]) - acf(y, nlags=26)).max(), abs(np.array(j["pacf"]) - pacf(y, nlags=26, method="ldb")).max(), abs(np.array(j["s"]["trend"]) - s.trend).max(), abs(np.array(j["s"]["seasonal"]) - s.seasonal).max()))
    print("  ARMA %s/%s s2 %.5f/%.5f | fc8 %.4f/%.4f var8 %.4f/%.4f" % (np.round(j["ar"] + j["ma"], 3), np.round(m.params[:2], 3), j["s2"], m.params[2], j["fc"]["mean"][-1], g.predicted_mean[-1], j["fc"]["var"][-1], g.var_pred_mean[-1]))
    m0 = ARIMA(y, order=(2, 0, 1), trend="c").fit(); g0 = m0.get_forecast(8)
    print("  ARMA(2,0,1) %s/%s s2 %.5f/%.5f | fc8 %.4f/%.4f var8 %.4f/%.4f" % (np.round(j["f0"]["c"], 3), np.round(m0.params[1:4], 3), j["f0"]["s2"], m0.params[4], j["f0"]["mean"][-1], g0.predicted_mean[-1], j["f0"]["var"][-1], g0.var_pred_mean[-1]))
    print("  backtest", [(b["model"], round(b["mape"], 1), round(b["mase"], 2), round(b["cover"])) for b in j["bt"]], j["ms"], "ms; segments", j["pelt"])
