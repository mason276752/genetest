# 天賦測驗

25 題、約 5 分鐘的天賦測驗：看你身上「發電機、火焰、節奏、鋼鐵」四種能量各占多少，對應到八種天賦類型。

https://mason276752.github.io/genetest/

- 一題一頁，選完自動換下一題；可以回上一題改答案，鍵盤按 1–4 也能作答
- 作答進度存在瀏覽器裡，關掉再打開可以接著答
- 結果有四種能量的比例、在八種類型那一圈上的位置、強項、要注意的地方和建議，以及「怎麼判定的」（有設定送出結果時，強項、要注意、建議是完整版報告，見下面）
- 結果的網址可以分享：別人打開看到的是你的結果，不會蓋掉他自己的作答
- 答案只在瀏覽器裡計算，不用註冊，也不會上傳；有設定收結果的後端時，不填資料看得到基礎報告，想看完整版報告要在結果頁自己按「送出」，才會把暱稱、Email 和結果送給作者（見下面的「基礎報告和完整版報告、送出結果」）

架構是 Roger Hamilton 的財富原動力（Wealth Dynamics）四種能量、八種類型；這是簡易版，不是官方測驗。

## 四種能量、八種類型

四種能量照順時針排成一圈，相鄰兩種之間各有一種類型：

| 位置 | 類型 | 能量 |
| --- | --- | --- |
| 正上方 | 創造者 Creator | 發電機 |
| 右上 | 明星 Star | 發電機 × 火焰 |
| 右 | 支持者 Supporter | 火焰 |
| 右下 | 交易者 Deal Maker | 火焰 × 節奏 |
| 正下方 | 商人 Trader | 節奏 |
| 左下 | 累積者 Accumulator | 節奏 × 鋼鐵 |
| 左 | 地主 Lord | 鋼鐵 |
| 左上 | 機械師 Mechanic | 鋼鐵 × 發電機 |

發電機和節奏、火焰和鋼鐵是對角，中間沒有類型。

## 計分

每題的四個選項各給一種能量一票，25 題共 25 票，一票 4%。題目、選項和對應的能量出自「天賦測驗對照表.xlsx」，文字改寫成一般好懂的中文（意思和對應的能量不變），在 [`src/data/questions.js`](src/data/questions.js)；問「最不……」的題目，表格已經把票給了相對的能量。

判定規則照對照表（[`src/score.js`](src/score.js)）：

1. 只有一種能量在 30% 以上，或都沒有：取最高的。
2. 最高的兩種相差 12%（含）以內，第三名比第二名少 8%（含）以上：取兩者中間。例：28、32、20、20；28、40、20、12。
3. 對角的兩種都在 30% 以上：取高的。
4. 發電機和節奏同分 32%：取發電機。
5. 鋼鐵和火焰同分 32%：取火焰。
6. 三種在 30% 左右以上：取三者中間。例：32、32、28、8。

對照表沒寫到的情況，這裡這樣補：

- 規則 2 的兩種是對角的話，中間沒有類型，改用其他規則。
- 規則 6 的「三種」：三種都在 30% 以上；或兩種在 30% 以上、彼此相鄰，第三名離第二名不到 8%。
- 對角同分不只 32%：一律發電機優先於節奏、火焰優先於鋼鐵。
- 最高的兩種同分：相鄰的取中間，對角的照上一條；三種同分取三者中間。
- 兩種在 30% 以上、彼此相鄰，但第一名領先超過 12%：取最高的。

對照表上的例子都寫成測試（[`src/score.test.js`](src/score.test.js)），另外把 25 票所有可能的分法都跑一次，確認每一種都有結果、八種類型都會出現。

## 基礎報告和完整版報告、送出結果

建置時有設定 `VITE_REPORT_API`，結果頁才會分成兩層：

| | 內容 |
| --- | --- |
| 基礎報告（一律看得到） | 天賦類型（名稱、能量組合、一句話、描述）、八種類型那一圈、四種能量的比例和「怎麼判定的」 |
| 完整版報告 | 強項、要注意、建議那一格；下面「八種天賦類型」每一種的完整說明（還沒解鎖時只有名稱、能量和一句話，不能點開） |

- 自己的結果：基礎報告後面是「🔒 完整版報告」（[`src/components/ReportForm.vue`](src/components/ReportForm.vue)），填暱稱、Email，勾選同意後按「送出，看完整版報告」，暱稱、Email 和這次的結果會送給作者保存，不會公開。後端回 202 `{"ok":true}` 才解鎖，失敗不會解鎖；解鎖後馬上顯示、捲到剛出現的內容，那一格縮成一行「✓ 已解鎖完整版報告」
- 解鎖看的是答案：這一份答案（分享網址的 `?a=`）和送出成功時存的 `genetest:sent` 一樣才解鎖（`isUnlocked()`，在 [`src/report.js`](src/report.js)）。重新整理還是解鎖；按「檢查我的答案」或重測，改了答案就要再送一次，暱稱和 Email 會自動帶入
- 別人分享的結果：只有基礎報告，也沒有表單，只寫完整版報告只有做測驗的本人看得到
- 沒設定 `VITE_REPORT_API`（目前正式網站就是這樣）：沒有這一關，也沒有表單、不連到任何地方，一律是完整版報告，和純前端的版本一樣
- 這只是在瀏覽器裡擋：完整版的文字都在公開的原始碼和打包好的 JS 裡，懂得看原始碼的人一樣看得到。還沒解鎖時只是不放進畫面（DOM）裡

| 環境變數 | 說明 |
| --- | --- |
| `VITE_REPORT_API` | 收結果的後端網址，例如 `https://report.example.workers.dev`（結尾的 `/` 會去掉）。沒設定或是空字串就不顯示表單 |
| `VITE_TURNSTILE_SITE_KEY` | 選填。Cloudflare Turnstile 的 site key，有設定才載入 Turnstile、在表單裡放驗證 |

GitHub Actions 建置時讀 repo 的 Variables `REPORT_API`、`TURNSTILE_SITE_KEY`（Settings → Secrets and variables → Actions → Variables）；沒設定就是空字串，表單不會出現。

送出的格式是 `POST {VITE_REPORT_API}/v1/reports/genetest`，`Content-Type: application/json`：

```json
{
  "nickname": "小明",
  "email": "me@example.com",
  "consent": true,
  "answers": "1234123412341234123412341",
  "result": {
    "votes": { "dynamo": 5, "blaze": 7, "tempo": 8, "steel": 5 },
    "profile": "dealmaker"
  },
  "website": "",
  "turnstile": "有設定 Turnstile 才有"
}
```

- `nickname`、`email` 去掉前後空白；送出前瀏覽器會先檢查暱稱 1–30 個字、Email 的格式、有沒有勾同意
- `answers` 和分享網址的 `?a=` 一樣；`result.votes` 是 `tally()` 的票數（加起來 25，不是百分比），`profile` 是天賦類型在 `WHEEL` 裡的 `id`
- `website` 是給機器人填的陷阱欄位，畫面上看不到，一律送出
- 成功回 202 `{"ok":true}`；失敗回 `{"ok":false,"error":"…"}`，每個錯誤代碼對應的中文訊息在 [`src/report.js`](src/report.js)。429 可以帶 `Retry-After`（秒），跨網域要讀得到這個 header，後端要加 `Access-Control-Expose-Headers: Retry-After`
- 送出成功後，暱稱和 Email 存在 localStorage 的 `quiz:contact`（和[動物性格測驗](https://mason276752.github.io/disctest/)共用，另一個測驗會自動帶入），送出的答案存在 `genetest:sent`，就是上面解鎖用的

## 開發

```sh
npm install
npm run dev      # http://localhost:5173/genetest/
npm test         # 計分規則和送出內容的測試
npm run build    # 輸出到 dist/
```

建置或開發時要出現送出表單，設定環境變數（或寫在 `.env.local`，不會進 git）：

```sh
VITE_REPORT_API=http://localhost:8787 npm run dev
```

推到 `main` 後，GitHub Actions（`.github/workflows/deploy.yml`）會跑測試、建置並發布到 GitHub Pages（Settings → Pages → Source：GitHub Actions）。repo 是私人的時候只跑測試和建置，不發布。

## 檔案

```
src/
├── data/questions.js   # 25 道題目和每個選項對應的能量
├── data/profiles.js    # 四種能量、八種類型的說明（WHEEL 的順序就是那一圈的順序）
├── score.js            # 計票和判定規則
├── score.test.js
├── explain.js          # 結果頁的「怎麼判定的」
├── report.js           # 送出結果、解鎖完整版報告：送出的內容、檢查、錯誤訊息、isUnlocked()
├── report.test.js
├── components/Wheel.vue  # 八種類型的那一圈
├── components/ReportForm.vue  # 結果頁的「🔒 完整版報告」和送出表單
├── App.vue             # 開始、作答、結果三個畫面
└── style.css
```
