import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerAuthAndAiConfigRoutes } from './server/routes/authAndAiConfig.ts';
import { registerAiGenerateRoutes } from './server/routes/aiGenerate.ts';
import { registerAiAudioRoutes } from './server/routes/aiAudio.ts';
import { registerDriveImportRoutes } from './server/routes/driveImport.ts';
import { registerDefaultBundleRoutes } from './server/routes/defaults.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  registerAuthAndAiConfigRoutes(app, __dirname);
  registerAiGenerateRoutes(app, __dirname);
  registerAiAudioRoutes(app, __dirname);
  registerDriveImportRoutes(app, __dirname);
  registerDefaultBundleRoutes(app, __dirname);

  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Maker studio server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
