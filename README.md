# 全台菜價監控

全台蔬菜批發均價的監控面板。預設黑白，手機和電腦都能看。

- **行情**：交易量最大的 40 種蔬菜的最新均價、漲跌和警示，並可用正式名稱或俗名搜尋全部品項。
- **統計專家**：每週均價的 STL 分解、異常週與轉折點、ADF／KPSS／Ljung–Box 檢定、ACF／PACF、價格預測與回測、交叉相關。

## 換機後開始開發

需要 Git、Node.js 20 以上、Python 3.10 以上，跑畫面檢查還需要 Chrome。

```sh
git clone https://github.com/archi9882/VegPrice_dashboard.git
cd VegPrice_dashboard
npm install
npm run preview     # 產生 dist/preview.html，用瀏覽器打開就能看
npm run check       # 自動操作一遍主要功能，截圖存到 dist/
npm run update      # 下載最新行情，重建 data/
```

Windows 請在 Git Bash 執行 `npm run update`。

核對統計計算（用 statsmodels 對照 `panel/stats.js`）：

```sh
pip install -r requirements.txt
python3 scripts/check_stats.py data/history.json
```

## 檔案

| 路徑 | 內容 |
|---|---|
| `panel/index.html` | 面板的畫面與程式 |
| `panel/stats.js` | 時間序列分析函式庫，沒有外部相依 |
| `panel/look.json`、`panel/params.json` | 配色、篩選預設值 |
| `data/national.json` | 近 45 個日期的每日全台均價與交易量 |
| `data/history.json` | 2021 年 9 月起的每週均價與交易量 |
| `scripts/` | 更新資料、離線預覽、畫面檢查、統計核對 |
| `research/weather/` | 颱風、降雨、節慶對預測有沒有幫助的實驗 |

## 和線上面板同步

線上面板是 Claude 裡用「Data」類型做的頁面，名稱是「全台菜價監控」。Claude 每天 7:12 和 19:12（台灣時間）檢查一次，雙向同步：

- **行情寫回 repo**：來源有新行情時，更新線上面板，並提交到 `main`。這類提交只改 `data/national.json` 和 `data/history.json`。
- **程式更新到線上**：`main` 的 `panel/` 有改動時，先跑 `npm run check`，通過才發布。`scripts/build.py` 的改動會用在下一次產生的行情。

以下情況會停下來通知，不會覆蓋任何一邊：線上面板有 repo 沒有的改動、`data/` 被手動改過、檢查沒通過、推送時發生衝突。

- 開發請以 repo 為準。開工前先 `git pull`，因為 `main` 會有自動提交的行情。
- 還沒完成的改動請放在別的分支，合併到 `main` 才會上線。
- `panel/look.json` 不會同步，因為配色可以直接在線上面板換。

同步時的對應：

| repo | 線上面板的文件 |
|---|---|
| `panel/` 裡的 html、js、css | `files/<檔名>`，格式為 `{"text": 檔案內容}` |
| `panel/params.json` | `dash/params` |
| `data/*.json` | 上傳成附件後，更新 `datasets/national`、`datasets/history` 的網址 |

`panel/index.html` 裡的 `dash` 是 Data 頁面提供的介面。離線預覽用 `scripts/preview.mjs` 裡的精簡替身代替，換色和資料來源側欄只有線上才有。

## 預測模型

預設是「平均模型」，把 ARIMA 和 STL＋ARIMA 的預測各取一半。用 245 種蔬菜回測未來 8 週，和單用 STL＋ARIMA 相比：

| 時段 | 誤差（MASE） |
|---|---|
| 2024 年 7 月到 2025 年 12 月 | −4.4% |
| 最近一年（到 2026 年 12 月 20 日） | −7.0% |

80% 區間在回測中實際涵蓋 72% 到 77%，略窄。

加入颱風、降雨和節慶後，最近一年變準、前一個時段沒有變準，改善不穩定，所以沒有採用。實驗程式依檔名編號執行，在 `research/weather/` 裡先執行 `cp ../../panel/stats.js stats.cjs`。

## 資料來源

- 行情：農業部農產品交易行情，由 [veggie-price-tw](https://github.com/mina201199/veggie-price-tw)（MIT 授權）整理。面板的資料日期取決於它何時更新。
- 天氣實驗：Copernicus ERA5，取自 [Open-Meteo](https://open-meteo.com/) 的公開資料。
