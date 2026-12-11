import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  base: '/',
  // 專案根目錄下的 public/ 是 Hugo 的建置輸出（142+ 頁），不是 Vite 的靜態資源目錄。
  // 沒關掉的話 Vite 每次 build 都會把整個 Hugo 網站複製進 outDir。
  publicDir: false,
  build: {
    outDir: resolve(__dirname, 'static/dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        'adventure-map': resolve(__dirname, 'src/apps/adventure-map/index.html'),
      },
      output: {
        // Vite 的動態載入小幫手預設會放進入口檔；入口網址帶 ?v=，分包用不帶 ?v= 的網址引用它，
        // 瀏覽器會把入口再載一次。拆成自己的小檔，分包就不會回頭引用入口（見 main.ts 說明）
        codeSplitting: {
          groups: [{ name: 'preload-helper', test: /preload-helper/ }],
        },
        entryFileNames: (chunkInfo) => {
          if (chunkInfo.name === 'adventure-map') {
            return 'js/[name].bundle.js';
          }
          return 'assets/[name]-[hash].js';
        },
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: (assetInfo) => {
            if (assetInfo.name && assetInfo.name.endsWith('.css')) {
                return 'assets/[name]-[hash].[ext]';
            }
            return 'assets/[name]-[hash].[ext]';
        },
      },
    },
  },
});
