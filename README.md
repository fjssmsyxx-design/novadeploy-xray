# NovaDeploy（#41）部署配方

## 平台事實（2026-12-03 只讀檢查，Environment 2）

- NovaDeploy（novadeploy.tech）。免費層真實：$0 永久免卡；條款全文無代理／VPN／隧道／Xray／VLESS 字眼（灰色，未排除）；Git 部署＋Buildpacks，Node 20 自動偵測；免費 HTTPS 子網域＋自動 TLS；即時日誌。
- 免費額度兩處數字矛盾（以定價頁詳細比較表為準）：1 個專案、每日 3 次部署、500 MB 儲存、5 GB 頻寬、100 建置分鐘／月、日誌與指標僅保留 24 小時、無 SLA；首頁卡片寫 3 專案／每日 5 次／1GB。
- **註冊強制填 WhatsApp 手機號碼（必填）**；另有 Continue with GitHub / Continue with Google 按鈕（OAuth 是否同樣要求手機，檢查時無法確認）。
- 區域：定價頁 FAQ 稱美東、美西、歐西、歐中、新加坡、東京；但 nova.yml 範例可選值僅美東／歐西／新加坡，未列東京；免費方案能否選東京未明。
- 連接埠慣例：**文件未提及 $PORT**；nova.yml 範例固定埠 3000；WebSocket 全文未提及（未證實）。
- **用戶 2026-12-03 14:30 決定試著部署**：以 GitHub 登入，看手機欄位能否跳過。

## 部署設計

- 形態：Node.js 前置層（server.js）＋ Xray 內部 10000，固定監聽 0.0.0.0:3000（不讀 $PORT，按文件慣例）。
- xray 取得：建置期下載（package.json `"build": "node download-xray.js"`，Eurobase 第 3 輪已證實此法）；server.js 啟動時若二進位缺失，再以後備下載補上。
- 憑據：面板環境變數 UUID、WSPATH（值只存 `~/.secrets/novadeploy`，600；絕不寫進倉庫）。
- 驗證：與 Hostly/Bonto 相同——本機 Xray 客戶端經 egress proxy，generate_204 ×3、出口 IP 三庫、5 MB 下載；手機實測終判。

## 檔案

- `server.js`：前置層（`GET /` → 200，WSPATH WebSocket Upgrade 轉發至 127.0.0.1:10000，其餘 404）；讀 UUID/WSPATH（環境變數優先，否則容器內 `local.env`，永不提交）；產生 config.json；啟動 `./xray run -c config.json`，輸出導入 app stdout。
- `download-xray.js`：僅用 Node 內建模組下載 xray（跟隨跳轉，驗大小 >30 MB，chmod 755）；來源為 eurobase-xray Release 資產。
- `config.json.template`：VLESS 入站（內部 10000），`${UUID}`／`${WSPATH}` 佔位符。
- `package.json`：`build` 下載 xray，`start` 跑 server.js；engines Node 20.x。
- `.gitignore`：config.json、xray、local.env、node_modules。

## 部署步驟（瀏覽器任務）

1. 建立 GitHub 公開倉庫 fjssmsyxx-design/novadeploy-xray，上傳本目錄 6 個檔案。
2. 以 **Continue with GitHub** 登入 NovaDeploy（GitHub 帳號 fjssmsyxx-design；瀏覽器共用設定檔已登入 GitHub）。**第一關：看登入後是否仍要求 WhatsApp 手機號碼——若必填且無法跳過，立即停下回報，不填任何真實手機號碼、不走簡訊驗證。**若 GitHub 登入亦要求手機，可再試一次 Continue with Google（fjssmsyxx@gmail.com）；同樣要求手機則停下回報。
3. 登入成功後：驗證信箱（如需）、建立專案／應用，連結 GitHub 倉庫 novadeploy-xray，區域優先 ap-northeast-1（東京）→ ap-southeast-1（新加坡）→ us-east-1（美東），埠 3000，設環境變數 UUID、WSPATH。
4. 部署；建置日誌須顯示 xray 下載完成、應用在 3000 埠監聽；`/` 須回 200。
5. 若遇：要求信用卡／身分驗證／邀請碼／候補名單、控制台出現代理禁令，立即停下回報。

## 限制（交付時說明）

- 免費方案 1 專案、每日 3 次部署、5 GB 頻寬（比較表為準）；休眠規則未公布。
- 區域以實測出口為準；WebSocket 支援以實測為準。
