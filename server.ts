import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { registerAuthAndAiConfigRoutes } from './server/routes/authAndAiConfig.ts';
import { registerAiGenerateRoutes } from './server/routes/aiGenerate.ts';
import { registerAiAudioRoutes } from './server/routes/aiAudio.ts';
import { registerDriveImportRoutes } from './server/routes/driveImport.ts';
import { registerDefaultBundleRoutes } from './server/routes/defaults.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const COMPRESSIBLE_CT_RE =
  /^(?:text\/|application\/(?:javascript|x-javascript|json|xml|xhtml\+xml)|image\/svg\+xml)/i;
const INLINE_SOURCEMAP_MARKER = Buffer.from('\n//# sourceMappingURL=data:application/json;base64,');

function shouldStripHeavyDevSourcemap(url: string): boolean {
  // Pre-bundled node_modules deps and vendored 3rd-party libs carry 35–45 MB of
  // inline base64 source maps in Vite dev mode; stripping them keeps app source
  // maps intact while slashing initial dev transfer size.
  return url.includes('/.vite/deps/') || url.startsWith('/src/vendor/');
}

function stripInlineSourceMap(buf: Buffer): Buffer {
  const idx = buf.lastIndexOf(INLINE_SOURCEMAP_MARKER);
  if (idx < 0) return buf;
  return buf.subarray(0, idx);
}

function createFastTransferMiddleware(isDev: boolean) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.method !== 'GET') {
      next();
      return;
    }

    const reqUrl = req.url || '';
    // Normalize our gzip ETag suffix back so Vite/Express can reply 304 Not Modified.
    const inm = req.headers['if-none-match'];
    if (typeof inm === 'string' && inm.includes('-gz"')) {
      req.headers['if-none-match'] = inm.replace(/-gz"/g, '"');
    }

    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    const acceptsGzip = /\bgzip\b/i.test(acceptEncoding);
    const stripMap = isDev && shouldStripHeavyDevSourcemap(reqUrl);

    if (!acceptsGzip && !stripMap) {
      next();
      return;
    }

    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);
    const origWriteHead = res.writeHead.bind(res);

    let mode: 'pending' | 'buffer' | 'passthrough' = 'pending';
    const chunks: Buffer[] = [];

    const decideMode = (): 'buffer' | 'passthrough' => {
      if (mode !== 'pending') return mode;
      const status = res.statusCode || 200;
      const contentEncoding = res.getHeader('content-encoding');
      const contentType = String(res.getHeader('content-type') || '');
      if (
        status !== 200 ||
        Boolean(contentEncoding) ||
        !COMPRESSIBLE_CT_RE.test(contentType)
      ) {
        mode = 'passthrough';
      } else {
        mode = 'buffer';
      }
      return mode;
    };

    res.writeHead = function patchedWriteHead(
      statusCode: number,
      statusMessage?: string | http.OutgoingHttpHeaders | http.OutgoingHttpHeader[],
      headers?: http.OutgoingHttpHeaders | http.OutgoingHttpHeader[]
    ): Response {
      res.statusCode = statusCode;
      if (typeof statusMessage === 'string') {
        res.statusMessage = statusMessage;
      }
      const hdrs =
        typeof statusMessage === 'object' && statusMessage !== null ? statusMessage : headers;
      if (hdrs && !Array.isArray(hdrs)) {
        for (const [k, v] of Object.entries(hdrs)) {
          if (v !== undefined) res.setHeader(k, v);
        }
      }
      if (decideMode() === 'passthrough') {
        res.writeHead = origWriteHead;
        res.write = origWrite;
        res.end = origEnd;
        return origWriteHead(statusCode, statusMessage as string, headers);
      }
      return res;
    } as typeof res.writeHead;

    res.write = function patchedWrite(
      chunk: unknown,
      encoding?: BufferEncoding | ((error: Error | null | undefined) => void),
      cb?: (error: Error | null | undefined) => void
    ): boolean {
      if (decideMode() === 'passthrough') {
        res.writeHead = origWriteHead;
        res.write = origWrite;
        res.end = origEnd;
        return origWrite(chunk as never, encoding as never, cb as never);
      }
      if (chunk !== undefined && chunk !== null) {
        const enc = typeof encoding === 'string' ? encoding : 'utf8';
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), enc));
      }
      const callback = typeof encoding === 'function' ? encoding : cb;
      if (callback) callback(null);
      return true;
    } as typeof res.write;

    res.end = function patchedEnd(
      chunk?: unknown,
      encoding?: BufferEncoding | (() => void),
      cb?: () => void
    ): Response {
      if (decideMode() === 'passthrough') {
        res.writeHead = origWriteHead;
        res.write = origWrite;
        res.end = origEnd;
        return origEnd(chunk as never, encoding as never, cb as never);
      }
      if (chunk !== undefined && chunk !== null && typeof chunk !== 'function') {
        const enc = typeof encoding === 'string' ? encoding : 'utf8';
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), enc));
      }
      const doneCb =
        typeof chunk === 'function'
          ? (chunk as () => void)
          : typeof encoding === 'function'
          ? encoding
          : cb;

      const flush = (out: Buffer) => {
        if (res.writableEnded || res.destroyed) return;
        res.writeHead = origWriteHead;
        res.write = origWrite;
        res.end = origEnd;
        res.removeHeader('Transfer-Encoding');
        res.setHeader('Content-Length', String(out.length));
        origEnd(out, doneCb);
      };

      let body = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks);
      if (stripMap) {
        body = stripInlineSourceMap(body);
      }

      if (acceptsGzip && body.length >= 1024) {
        zlib.gzip(body, { level: 1 }, (err, compressed) => {
          if (res.writableEnded || res.destroyed) return;
          if (err || !compressed) {
            flush(body);
            return;
          }
          res.setHeader('Content-Encoding', 'gzip');
          const vary = String(res.getHeader('vary') || '');
          if (!/\baccept-encoding\b/i.test(vary)) {
            res.setHeader('Vary', vary ? `${vary}, Accept-Encoding` : 'Accept-Encoding');
          }
          const etag = res.getHeader('etag');
          if (typeof etag === 'string' && etag.endsWith('"') && !etag.endsWith('-gz"')) {
            res.setHeader('ETag', `${etag.slice(0, -1)}-gz"`);
          }
          flush(compressed);
        });
      } else {
        flush(body);
      }
      return res;
    } as typeof res.end;

    next();
  };
}

async function startServer(): Promise<void> {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.use(createFastTransferMiddleware(!isProd));
  app.use(express.json({ limit: '20mb' }));

  registerAuthAndAiConfigRoutes(app, __dirname);
  registerAiGenerateRoutes(app, __dirname);
  registerAiAudioRoutes(app, __dirname);
  registerDriveImportRoutes(app, __dirname);
  registerDefaultBundleRoutes(app, __dirname);

  const httpServer = http.createServer(app);
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        watch: hmrDisabled ? null : {},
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
