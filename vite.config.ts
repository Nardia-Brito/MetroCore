import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      manifest: false, // se usa public/manifest.json
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,ico,png,svg,json}'], // mjs: worker de PDF para leer planificaciones sin conexión
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/models\//],
        runtimeCaching: [
          {
            // Modelos 3D: disponibles sin conexión y actualizables cuando Mecánica los cambie.
            urlPattern: ({ url }) => url.pathname.startsWith('/models/') && url.pathname.endsWith('.glb'),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'metrocore-modelos-3d',
              expiration: { maxEntries: 10 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  server: { host: true }, // permite abrir la app desde el celular en la misma red
  preview: { host: true },
});
