## 1. 彙整相簿資料

- [x] 1.1 實作「Build theme albums from unlocked achievements」：依既有冊子／分類整理已解鎖成就的成就與地點照片，保留同一來源可跨主題重用；落實設計決策「從已解鎖成就與既有主題衍生相簿」。以專用檢查腳本驗證鎖定成就排除、主題歸屬及無照片主題省略。
- [x] 1.2 [after: 1.1] 實作「Present all memories as a dated, deduplicated timeline」：地點照片取到訪日、成就照片取解鎖日，依日期新到舊排序、依 URL 去重、未知日期另組；落實「以來源事件日期排序，並對照片來源去重」。以檢查腳本驗證來源日期、排序、去重及未知日期案例。

## 2. 提供相簿瀏覽

- [x] 2.1 [after: 1.2] 實作「Provide a dedicated achievement memory album view」及「Open album photos with the existing photo viewer」：成就區可進入主題／全部回憶、空相簿有明確狀態、選取照片使用現有燈箱與 caption；落實「重用既有照片燈箱及部署方式」。執行 `yarn build` 與專案記載的嚴格 TypeScript 檢查，並手動確認 390px 手機與至少 900px 桌面、白天與夜晚主題、兩種瀏覽、燈箱及照片網址未改變。
