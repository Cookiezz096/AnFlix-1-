import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import animedocHandler from './api/animedoc.js';
import hianimeHandler from './api/hianime.js';

const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url));

function apiDevProxyPlugin(mode) {
  const env = loadEnv(mode, ROOT_DIR, '');

  const mountMiddleware = (middlewares) => {
    middlewares.use('/api/animedoc', async (req, res, next) => {
      try {
        if (env.ANIMEDOC_API_KEY && !process.env.ANIMEDOC_API_KEY) {
          process.env.ANIMEDOC_API_KEY = env.ANIMEDOC_API_KEY;
        }
        await animedocHandler(req, res);
      } catch (err) {
        next(err);
      }
    });

    middlewares.use('/api/hianime', async (req, res, next) => {
      try {
        if (env.HIANIME_API_URL && !process.env.HIANIME_API_URL) {
          process.env.HIANIME_API_URL = env.HIANIME_API_URL;
        }
        await hianimeHandler(req, res);
      } catch (err) {
        next(err);
      }
    });
  };

  return {
    name: 'server-side-api-proxies',
    configureServer(server) {
      mountMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      mountMiddleware(server.middlewares);
    },
  };
}

export default defineConfig(({ mode }) => ({
  root: ROOT_DIR,
  plugins: [react(), apiDevProxyPlugin(mode)],
}));
