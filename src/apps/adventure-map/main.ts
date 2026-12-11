/**
 * 打包入口（js/adventure-map.bundle.js）：只放樣式，主程式 index.ts 用動態載入。
 *
 * 為什麼不直接當入口：list.html 用固定檔名加 ?v= 載入入口，公帳、行程地圖這些「用到才載入」的分包
 * 要跟主程式共用 ui.ts、data.ts 等模組。共用模組若留在入口裡，分包會用不帶 ?v= 的網址再載一次入口，
 * 瀏覽器當成另一個模組，整個 App 會被初始化兩次、狀態也分成兩份。
 * 讓主程式自己成為帶 hash 的分包，分包就都從同一個網址拿共用模組。
 */
import './styles/map.css';
import './styles/list.css';

import('./index').catch((err) => {
  console.error('載入破關地圖失敗', err);
  const root = document.getElementById('adv-app-root');
  if (root) root.insertAdjacentHTML('afterbegin', '<p class="adv-empty">載入失敗，請重新整理頁面再試一次</p>');
});
