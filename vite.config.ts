import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const ROOT_DIR = import.meta.dirname;

export default defineConfig(({ command }) => {
  const isBuild = command === 'build';

  return {
    plugins: [
      react(),
      tailwindcss(),
      ...(isBuild
        ? [
            VitePWA({
              registerType: 'autoUpdate',
              includeAssets: ['favicon.ico', 'apple-touch-icon.png'],
              manifest: {
                id: '/',
                name: 'StoryMaker',
                short_name: 'StoryMaker',
                description: 'Let your story come to life.',
                theme_color: '#13261B',
                background_color: '#102418',
                display: 'standalone',
                start_url: '/',
                scope: '/',
                icons: [
                  {
                    src: '/pwa-192x192.png',
                    sizes: '192x192',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: '/pwa-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: '/pwa-maskable-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'maskable',
                  },
                ],
              },
              workbox: {
                maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
                globPatterns: ['**/*.{html,css,ico,png,webp,svg,woff,woff2}'],
                globIgnores: ['assets/aistudio/**', 'defaults/**'],
                runtimeCaching: [
                  {
                    urlPattern: /\.js$/i,
                    handler: 'StaleWhileRevalidate',
                    options: {
                      cacheName: 'app-scripts-cache',
                      expiration: {
                        maxEntries: 20,
                        maxAgeSeconds: 60 * 60 * 24 * 30,
                      },
                    },
                  },
                  {
                    urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'google-fonts-cache',
                      expiration: {
                        maxEntries: 10,
                        maxAgeSeconds: 60 * 60 * 24 * 365,
                      },
                      cacheableResponse: {
                        statuses: [0, 200],
                      },
                    },
                  },
                  {
                    urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'gstatic-fonts-cache',
                      expiration: {
                        maxEntries: 10,
                        maxAgeSeconds: 60 * 60 * 24 * 365,
                      },
                      cacheableResponse: {
                        statuses: [0, 200],
                      },
                    },
                  },
                ],
              },
              devOptions: {
                enabled: false,
                type: 'module',
              },
            }),
          ]
        : []),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(ROOT_DIR, 'dist');
          const srcAssets = path.resolve(ROOT_DIR, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      dedupe: ['react', 'react-dom', 'three'],
      alias: {
        '@': path.resolve(ROOT_DIR, '.'),
        'onnxruntime-web': path.resolve(ROOT_DIR, 'node_modules/onnxruntime-web/dist/ort.min.mjs'),
      },
    },
    build: {
      sourcemap: false,
      minify: true,
    },
    optimizeDeps: {
      // Pre-bundle all runtime third-party entry points upfront in one pass so
      // Vite never triggers mid-session re-optimization or 504 Outdated Optimize Dep
      // stalls when HMR is disabled.
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'lucide-react',
        'jszip',
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
        'three',
        'three/tsl',
        'three/webgpu',
        'three-mesh-bvh',
        'three/addons/controls/OrbitControls.js',
        'three/addons/controls/TransformControls.js',
        'three/addons/environments/RoomEnvironment.js',
        'three/addons/exporters/GLTFExporter.js',
        'three/addons/geometries/RoundedBoxGeometry.js',
        'three/addons/libs/meshopt_decoder.module.js',
        'three/addons/lights/RectAreaLightTexturesLib.js',
        'three/addons/loaders/DRACOLoader.js',
        'three/addons/loaders/FBXLoader.js',
        'three/addons/loaders/GLTFLoader.js',
        'three/addons/loaders/KTX2Loader.js',
        'three/addons/objects/MarchingCubes.js',
        'three/addons/tsl/display/BilateralBlurNode.js',
        'three/addons/tsl/display/BloomNode.js',
        'three/addons/tsl/display/ChromaticAberrationNode.js',
        'three/addons/tsl/display/DepthOfFieldNode.js',
        'three/addons/tsl/display/FSR1Node.js',
        'three/addons/tsl/display/GTAONode.js',
        'three/addons/tsl/display/Lut3DNode.js',
        'three/addons/tsl/display/MotionBlur.js',
        'three/addons/tsl/display/SSGINode.js',
        'three/addons/tsl/display/SSRNode.js',
        'three/addons/tsl/display/SSSNode.js',
        'three/addons/tsl/display/SharpenNode.js',
        'three/addons/tsl/display/TAAUNode.js',
        'three/addons/tsl/display/TRAANode.js',
        'three/addons/tsl/display/boxBlur.js',
        'three/addons/utils/BufferGeometryUtils.js',
        'three/addons/utils/SkeletonUtils.js',
        'three/examples/jsm/environments/RoomEnvironment.js',
        'three/examples/jsm/exporters/GLTFExporter.js',
        'groundsjs/nodes',
        '@mediapipe/tasks-vision',
        'onnxruntime-web',
      ],
      exclude: ['allweatherjs'],
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
