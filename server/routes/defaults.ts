import express, { type Express, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';

const MAX_DEFAULT_CHARACTER_BYTES = 45 * 1024 * 1024;
const MAX_DEFAULT_SCENE_BYTES = 120 * 1024 * 1024;
const DEFAULT_SCENE_SAFE_NAME = 'default-scene.storymaker.zip';

function sanitizeDefaultCharacterSlug(raw: unknown): string {
  const text = typeof raw === 'string' ? raw : '';
  const stripped = text
    .trim()
    .replace(/\.character\.zip$/i, '')
    .replace(/\.(zip|glb|gltf)$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
  return /^[a-z0-9][a-z0-9-]{0,47}$/.test(stripped) ? stripped : 'default';
}

export function registerDefaultBundleRoutes(app: Express, rootDir: string): void {
  const DEFAULTS_PUBLIC_DIR = path.resolve(rootDir, 'public/defaults');

  function readDefaultsManifestSafe(): Record<string, unknown> {
    const manifestPath = path.resolve(DEFAULTS_PUBLIC_DIR, 'manifest.json');
    if (
      !manifestPath.startsWith(DEFAULTS_PUBLIC_DIR + path.sep) ||
      !fs.existsSync(manifestPath)
    ) {
      return {};
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }

  app.get('/api/defaults/status', (_req: Request, res: Response) => {
    const writable = process.env.NODE_ENV !== 'production';
    try {
      const manifestPath = path.resolve(DEFAULTS_PUBLIC_DIR, 'manifest.json');
      let configuredFile: string | null = null;
      if (
        manifestPath.startsWith(DEFAULTS_PUBLIC_DIR + path.sep) &&
        fs.existsSync(manifestPath)
      ) {
        const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as {
          defaultCharacterFile?: unknown;
        };
        if (
          typeof parsed.defaultCharacterFile === 'string' &&
          parsed.defaultCharacterFile.trim()
        ) {
          configuredFile = path.basename(parsed.defaultCharacterFile.trim());
        }
      }

      if (configuredFile) {
        const filePath = path.resolve(DEFAULTS_PUBLIC_DIR, configuredFile);
        if (filePath.startsWith(DEFAULTS_PUBLIC_DIR + path.sep) && fs.existsSync(filePath)) {
          const stat = fs.statSync(filePath);
          if (stat.isFile() && stat.size > 0) {
            res.json({
              writable,
              filename: configuredFile,
              exists: true,
              bytes: stat.size,
              repoPath: `public/defaults/${configuredFile}`,
            });
            return;
          }
        }
      }

      res.json({
        writable,
        filename: configuredFile,
        exists: false,
        bytes: 0,
        repoPath: null,
      });
    } catch {
      res.json({
        writable,
        filename: null,
        exists: false,
        bytes: 0,
        repoPath: null,
      });
    }
  });

  app.post(
    '/api/defaults/character',
    express.raw({
      type: ['application/zip', 'application/octet-stream'],
      limit: MAX_DEFAULT_CHARACTER_BYTES,
    }),
    async (req: Request, res: Response) => {
      if (process.env.NODE_ENV === 'production') {
        res.status(403).json({
          error: 'Saving a built-in default character is only available in the workspace editor.',
        });
        return;
      }

      if (req.header('x-requested-with') !== 'MakerStudio') {
        res.status(403).json({ error: 'Missing required workspace request header.' });
        return;
      }

      const body = req.body;
      if (!Buffer.isBuffer(body) || body.byteLength < 64) {
        res.status(400).json({ error: 'Character archive payload is empty or invalid.' });
        return;
      }

      if (body.byteLength > MAX_DEFAULT_CHARACTER_BYTES) {
        res.status(413).json({ error: 'Character archive exceeds the 45 MB repo size limit.' });
        return;
      }

      if (body[0] !== 0x50 || body[1] !== 0x4b || body[2] !== 0x03 || body[3] !== 0x04) {
        res.status(400).json({ error: 'Expected a valid .character.zip archive.' });
        return;
      }

      try {
        const zip = await JSZip.loadAsync(body);
        const manifestEntry = zip.file('character.json');
        if (!manifestEntry) {
          res.status(400).json({ error: 'Archive is missing character.json metadata.' });
          return;
        }

        const rawJson = await manifestEntry.async('string');
        const parsed = JSON.parse(rawJson) as {
          format?: unknown;
          meta?: { name?: unknown };
        };

        if (
          parsed.format !== 'maker.character.v1' ||
          !parsed.meta ||
          typeof parsed.meta.name !== 'string' ||
          !parsed.meta.name.trim()
        ) {
          res.status(400).json({ error: 'Archive does not contain a valid Maker character record.' });
          return;
        }

        const glbEntry = Object.values(zip.files).find(
          (entry) => !entry.dir && entry.name.toLowerCase().endsWith('.glb')
        );
        if (!glbEntry) {
          res.status(400).json({ error: 'Archive is missing its 3D .glb model file.' });
          return;
        }

        const characterName = parsed.meta.name.trim().slice(0, 80);
        const requestedName = req.header('x-character-filename') || characterName;
        const slug = sanitizeDefaultCharacterSlug(requestedName);
        const safeFilename = `${slug}.character.zip`;

        fs.mkdirSync(DEFAULTS_PUBLIC_DIR, { recursive: true });
        const targetPath = path.resolve(DEFAULTS_PUBLIC_DIR, safeFilename);
        const manifestPath = path.resolve(DEFAULTS_PUBLIC_DIR, 'manifest.json');
        if (
          !targetPath.startsWith(DEFAULTS_PUBLIC_DIR + path.sep) ||
          !manifestPath.startsWith(DEFAULTS_PUBLIC_DIR + path.sep)
        ) {
          res.status(400).json({ error: 'Invalid target filename.' });
          return;
        }

        fs.writeFileSync(targetPath, body);

        let existingCandidates: string[] = [
          'nigel.character.zip',
          'default.character.zip',
          'nigel.glb',
          'default.glb',
        ];
        let existingExtra: Record<string, unknown> = {};
        if (fs.existsSync(manifestPath)) {
          try {
            const existing = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as Record<
              string,
              unknown
            >;
            existingExtra = existing;
            if (Array.isArray(existing.candidates)) {
              existingCandidates = existing.candidates.filter(
                (c): c is string => typeof c === 'string' && c.trim().length > 0
              );
            }
          } catch {
            // keep default candidate list
          }
        }

        const nextCandidates = [
          safeFilename,
          ...existingCandidates.filter((c) => c !== safeFilename),
        ];

        const nextManifest = {
          ...existingExtra,
          defaultCharacterFile: safeFilename,
          candidates: nextCandidates,
          notes:
            'Bundled defaults saved from Maker Studio. Automatically loaded across fresh sessions and exports.',
        };
        fs.writeFileSync(manifestPath, `${JSON.stringify(nextManifest, null, 2)}\n`, 'utf-8');

        res.json({
          ok: true,
          filename: safeFilename,
          characterName,
          bytes: body.byteLength,
          repoPath: `public/defaults/${safeFilename}`,
        });
      } catch {
        res.status(400).json({ error: 'Failed to validate or save character archive.' });
      }
    }
  );

  app.get('/api/defaults/scene/status', (_req: Request, res: Response) => {
    const writable = process.env.NODE_ENV !== 'production';
    try {
      const manifest = readDefaultsManifestSafe();
      const rawFile =
        typeof manifest.defaultSceneFile === 'string' && manifest.defaultSceneFile.trim()
          ? path.basename(manifest.defaultSceneFile.trim())
          : null;
      const updatedAt =
        typeof manifest.defaultSceneUpdatedAt === 'string'
          ? manifest.defaultSceneUpdatedAt
          : null;
      const sceneName =
        typeof manifest.defaultSceneName === 'string' ? manifest.defaultSceneName : null;

      if (rawFile && rawFile.toLowerCase().endsWith('.zip')) {
        const filePath = path.resolve(DEFAULTS_PUBLIC_DIR, rawFile);
        if (filePath.startsWith(DEFAULTS_PUBLIC_DIR + path.sep) && fs.existsSync(filePath)) {
          const stat = fs.statSync(filePath);
          if (stat.isFile() && stat.size > 0) {
            res.json({
              writable,
              filename: rawFile,
              exists: true,
              bytes: stat.size,
              repoPath: `public/defaults/${rawFile}`,
              updatedAt: updatedAt || stat.mtime.toISOString(),
              sceneName,
            });
            return;
          }
        }
      }

      res.json({
        writable,
        filename: rawFile,
        exists: false,
        bytes: 0,
        repoPath: null,
        updatedAt: null,
        sceneName: null,
      });
    } catch {
      res.json({
        writable,
        filename: null,
        exists: false,
        bytes: 0,
        repoPath: null,
        updatedAt: null,
        sceneName: null,
      });
    }
  });

  app.post(
    '/api/defaults/scene',
    express.raw({
      type: ['application/zip', 'application/octet-stream'],
      limit: MAX_DEFAULT_SCENE_BYTES,
    }),
    async (req: Request, res: Response) => {
      if (process.env.NODE_ENV === 'production') {
        res.status(403).json({
          error: 'Saving a built-in default scene is only available in the workspace editor.',
        });
        return;
      }

      if (req.header('x-requested-with') !== 'MakerStudio') {
        res.status(403).json({ error: 'Missing required workspace request header.' });
        return;
      }

      const body = req.body;
      if (!Buffer.isBuffer(body) || body.byteLength < 64) {
        res.status(400).json({ error: 'Scene archive payload is empty or invalid.' });
        return;
      }

      if (body.byteLength > MAX_DEFAULT_SCENE_BYTES) {
        res.status(413).json({ error: 'Scene archive exceeds the 120 MB workspace limit.' });
        return;
      }

      if (body[0] !== 0x50 || body[1] !== 0x4b || body[2] !== 0x03 || body[3] !== 0x04) {
        res.status(400).json({ error: 'Expected a valid .storymaker.zip scene archive.' });
        return;
      }

      try {
        const zip = await JSZip.loadAsync(body);
        const manifestEntry = zip.file('manifest.json');
        let projectPath = 'project.json';
        if (manifestEntry) {
          const manifestJson = JSON.parse(await manifestEntry.async('string')) as {
            projectFile?: unknown;
          };
          if (typeof manifestJson.projectFile === 'string' && manifestJson.projectFile.trim()) {
            const candidate = manifestJson.projectFile.trim();
            if (!candidate.includes('..') && !candidate.startsWith('/')) {
              projectPath = candidate;
            }
          }
        }
        const projectEntry = zip.file(projectPath) ?? zip.file('project.json');
        if (!projectEntry) {
          res.status(400).json({ error: 'Scene archive is missing project.json.' });
          return;
        }
        const parsedProject = JSON.parse(await projectEntry.async('string')) as {
          name?: unknown;
          levels?: unknown;
          project?: { name?: unknown; levels?: unknown };
        };
        const inner = parsedProject.project ?? parsedProject;
        if (!inner || typeof inner.name !== 'string' || !Array.isArray(inner.levels)) {
          res.status(400).json({
            error: 'Scene archive does not contain a valid StoryMaker project.',
          });
          return;
        }

        const sceneName = inner.name.trim().slice(0, 80) || 'Default Scene';
        const safeFilename = DEFAULT_SCENE_SAFE_NAME;

        fs.mkdirSync(DEFAULTS_PUBLIC_DIR, { recursive: true });
        const targetPath = path.resolve(DEFAULTS_PUBLIC_DIR, safeFilename);
        const manifestPath = path.resolve(DEFAULTS_PUBLIC_DIR, 'manifest.json');
        if (
          !targetPath.startsWith(DEFAULTS_PUBLIC_DIR + path.sep) ||
          !manifestPath.startsWith(DEFAULTS_PUBLIC_DIR + path.sep)
        ) {
          res.status(400).json({ error: 'Invalid target filename.' });
          return;
        }

        fs.writeFileSync(targetPath, body);

        const updatedAt = new Date().toISOString();
        const existingManifest = readDefaultsManifestSafe();
        const nextManifest = {
          ...existingManifest,
          defaultSceneFile: safeFilename,
          defaultSceneName: sceneName,
          defaultSceneUpdatedAt: updatedAt,
        };
        fs.writeFileSync(manifestPath, `${JSON.stringify(nextManifest, null, 2)}\n`, 'utf-8');

        res.json({
          ok: true,
          filename: safeFilename,
          sceneName,
          bytes: body.byteLength,
          repoPath: `public/defaults/${safeFilename}`,
          updatedAt,
        });
      } catch {
        res.status(400).json({ error: 'Failed to validate or save default scene archive.' });
      }
    }
  );

  app.delete('/api/defaults/scene', (req: Request, res: Response) => {
    if (process.env.NODE_ENV === 'production') {
      res.status(403).json({
        error: 'Clearing the built-in default scene is only available in the workspace editor.',
      });
      return;
    }

    if (req.header('x-requested-with') !== 'MakerStudio') {
      res.status(403).json({ error: 'Missing required workspace request header.' });
      return;
    }

    try {
      const manifestPath = path.resolve(DEFAULTS_PUBLIC_DIR, 'manifest.json');
      if (!manifestPath.startsWith(DEFAULTS_PUBLIC_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid defaults path.' });
        return;
      }
      const existingManifest = readDefaultsManifestSafe();
      const rawFile =
        typeof existingManifest.defaultSceneFile === 'string' &&
        existingManifest.defaultSceneFile.trim()
          ? path.basename(existingManifest.defaultSceneFile.trim())
          : DEFAULT_SCENE_SAFE_NAME;
      const targetPath = path.resolve(DEFAULTS_PUBLIC_DIR, rawFile);
      if (
        targetPath.startsWith(DEFAULTS_PUBLIC_DIR + path.sep) &&
        rawFile.toLowerCase().endsWith('.zip') &&
        fs.existsSync(targetPath)
      ) {
        fs.unlinkSync(targetPath);
      }
      const nextManifest = { ...existingManifest };
      delete nextManifest.defaultSceneFile;
      delete nextManifest.defaultSceneName;
      delete nextManifest.defaultSceneUpdatedAt;
      fs.mkdirSync(DEFAULTS_PUBLIC_DIR, { recursive: true });
      fs.writeFileSync(manifestPath, `${JSON.stringify(nextManifest, null, 2)}\n`, 'utf-8');
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to remove built-in default scene.' });
    }
  });
}
