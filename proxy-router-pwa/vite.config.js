import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'logo.svg'],
      manifest: {
        name: 'Proxy Router',
        short_name: 'Proxy Router',
        description: 'Selective Split-Tunneling & Whitelist Controller for iPhone',
        theme_color: '#121212',
        background_color: '#121212',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: '/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2}'],
        navigateFallbackDenylist: [/^\/api\//, /^\/pac\//, /^\/sub\//, /^\/health/],
        runtimeCaching: [
          {
            urlPattern: /^\/(api|pac|sub|health)/,
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
  server: {
    port: 5175,
    proxy: {
      '/api': 'http://127.0.0.1:1135',
      '/pac': 'http://127.0.0.1:1135',
      '/sub': 'http://127.0.0.1:1135',
      '/health': 'http://127.0.0.1:1135',
    },
  },
});
