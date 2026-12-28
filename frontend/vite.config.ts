import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // PWA: ホーム画面に追加・オフライン動作・自動更新
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png'],
      manifest: {
        name: 'GPS World Lap Time Counter',
        short_name: 'GPS Lap Timer',
        description: 'スマホで本格ラップタイム計測（GPS）',
        theme_color: '#E10600',
        background_color: '#131313',
        display: 'standalone',
        orientation: 'portrait',
        // ホーム画面に追加したPWAは、Safariとは別の空ストレージで起動する(iOS)。
        // 完全終了後もイベントコードを引き継げるよう、起動先を参加画面にする。
        // QR(/event-login?code=XXXXXX)から追加すれば、起動URLにコードが焼かれ自動入力される。
        // 観戦・運営は参加画面内の導線から各ページへ移動できる。
        start_url: '/event-login',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          // maskable は専用画像(クルマを安全領域に収め背景を全面に広げたもの)を使う。
          // Androidの円形/角丸くり抜きで図柄が切れないようにするため。
          { src: 'pwa-512x512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // アプリシェルをキャッシュしオフラインでも起動できるようにする
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        runtimeCaching: [
          {
            // 地図タイル(OpenStreetMap)は取得済みの範囲をキャッシュ
            urlPattern: /^https:\/\/[a-c]\.tile\.openstreetmap\.org\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'osm-tiles',
              expiration: { maxEntries: 500, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
        // APIはキャッシュせず常にネットワーク（記録の鮮度を優先）
        navigateFallbackDenylist: [/^\/api/],
      },
      devOptions: { enabled: false }, // 開発時はSW無効（HMRと競合を避ける）
    }),
  ],
  server: {
    port: 3247,
    host: true, // LAN内の他端末（スマホ等）からアクセスできるよう全インターフェースで待受
    proxy: {
      '/api': {
        target: 'http://localhost:8432',
        changeOrigin: true
      }
    }
  }
})
