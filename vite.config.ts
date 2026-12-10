import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves the site from /<repo-name>/. Change this if it moves to its own domain.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/CM-Registry-Project/',
  server: { allowedHosts: ['mbairgrey.local'] }, // reach the dev server from a phone
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2}'],
        // The logo stays on the club's site, so keep a copy for offline use and refresh it when we can.
        runtimeCaching: [{
          urlPattern: 'https://www.tr-register.co.uk/images/logo_large.png',
          handler: 'StaleWhileRevalidate',
          options: { cacheName: 'logo', cacheableResponse: { statuses: [0, 200] } },
        }],
      },
      manifest: {
        name: 'TR Car Register',
        short_name: 'TR Cars',
        description: 'Decode, find and record Triumph TR cars.',
        theme_color: '#0055a5',
        background_color: '#f9fafb',
        display: 'standalone',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
