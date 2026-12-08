# race-registration-demo

RUN EVENT 路跑報名平台的靜態展示網站（Demo V0.9.4），以 GitHub Pages 發布：https://mwjimmy.github.io/race-registration-demo/

- 所有資料皆為虛構，只儲存在瀏覽器 LocalStorage；無真實登入、權限隔離、金流或證書真偽驗證。請勿輸入真實個資。
- `docs/` 由私有來源 repo 經自動化流程同步，直接修改會在下次同步時被覆蓋。
- 功能與版本紀錄見 [docs/CHANGELOG.md](docs/CHANGELOG.md)，Excel 規格見 [docs/EXCEL.md](docs/EXCEL.md)。

本機預覽：用任何靜態 HTTP server 開啟 `docs/`（需能連線 jsDelivr 載入 ExcelJS 與 QRCode）。
