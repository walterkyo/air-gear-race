# 部署指南：Fly.io（權威遊戲後端）＋ Vercel（前端靜態 CDN）

本專案已設定好前後端分離部署架構：
- **Fly.io** 運行 [server/index.js](server/index.js)（60Hz 權威物理模擬 ＋ 20Hz 二進制 WebSocket 同步 ＋ 25 秒心跳保活）。
- **Vercel** 運行 Vite 打包後的 `dist/` 靜態前端，透過 `VITE_WS_URL` 連到 Fly.io。

---

## 第一步：部署後端到 Fly.io（預設新加坡 `sin` 機房）

1. 安裝並登入 Fly CLI：
   ```bash
   fly auth login
   ```

2. 在 `air-gear-race` 目錄初始化（若預設名稱 `air-gear-race-ws` 已被使用，執行時改一個自己的 app 名稱）：
   ```bash
   fly launch --copy-config --no-deploy
   ```

3. **重要：使用單台 Machine 部署**（因為房間狀態與 60Hz 比賽都在記憶體中，必須單實例確保所有人連進同一個房間列表與同一場比賽）：
   ```bash
   fly deploy --ha=false
   ```

4. 確認健康檢查：
   ```bash
   curl https://<你的-fly-app名稱>.fly.dev/api/health
   ```
   預期會看到 `{"ok":true,"region":"sin","rooms":0,"clients":0}`。

> 💡 台灣／日本玩家可將 `fly.toml` 的 `primary_region` 改成 `'nrt'`（東京），東南亞與港澳玩家可使用 `'sin'`（新加坡）。

---

## 第二步：部署前端到 Vercel

1. 將專案推上 GitHub 後，在 Vercel 匯入此 repo（Root Directory 選 `air-gear-race`，如果 repo 根目錄就是專案則留空即可）。
2. Vercel 會自動讀取 `vercel.json`（Framework: `Vite`，Output Directory: `dist`）。
3. 在 **Vercel Project Settings → Environment Variables** 新增：
   - Name: `VITE_WS_URL`
   - Value: `wss://<你的-fly-app名稱>.fly.dev/ws`
4. 點擊 **Deploy**（或重新 Redeploy 使環境變數寫入前端打包）。

---

## 第三步（選配）：鎖定跨網域白名單 `ALLOWED_ORIGINS`

上線後若只想允許你的 Vercel 網域連線到 Fly.io WebSocket，可在 Fly.io 設定 Secret：

```bash
fly secrets set ALLOWED_ORIGINS="https://<你的專案>.vercel.app"
```

（若有多個預覽網域或本地測試網域，可用逗號分隔，例如 `https://your-app.vercel.app,http://localhost:5173`。）

---

## 測試小技巧

部署後也可以臨時在任何網址後方加上 `?ws=wss://你的-fly-app.fly.dev/ws` 覆蓋 WebSocket 目標位址進行快速測試。
