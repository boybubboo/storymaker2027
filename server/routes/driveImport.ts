import type { Express, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';

const DRIVE_FILE_ID_RE = /^[a-zA-Z0-9_-]{8,128}$/;
const MAX_DRIVE_IMPORT_BYTES = 15 * 1024 * 1024;

function sanitizeDriveFilename(rawName: string, fallbackId: string): string {
  const base = path.basename(rawName || '').replace(/[\0/\\:*?"<>|]/g, '_').trim();
  const cleaned = base.replace(/^\.+/, '');
  if (!cleaned) return `drive-file-${fallbackId.slice(0, 12)}.txt`;
  return cleaned.slice(0, 180);
}

export function registerDriveImportRoutes(app: Express, rootDir: string): void {
  const driveInboxDir = path.resolve(rootDir, 'public/assets/aistudio/drive-inbox');

  app.get('/api/drive/inbox', (_req: Request, res: Response) => {
    try {
      if (!fs.existsSync(driveInboxDir)) {
        res.json({ files: [] });
        return;
      }
      const entries = fs.readdirSync(driveInboxDir, { withFileTypes: true });
      const files = entries
        .filter((e) => e.isFile())
        .map((e) => {
          const fullPath = path.join(driveInboxDir, e.name);
          const stat = fs.statSync(fullPath);
          return {
            name: e.name,
            bytes: stat.size,
            modifiedAt: stat.mtime.toISOString(),
          };
        })
        .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
      res.json({ files });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to list workspace inbox.',
      });
    }
  });

  app.post('/api/drive/import', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ') || authHeader.length < 20) {
      res.status(401).json({ error: 'Missing Google Drive access token.' });
      return;
    }

    const body = (req.body ?? {}) as { fileIds?: unknown };
    if (!Array.isArray(body.fileIds) || body.fileIds.length === 0) {
      res.status(400).json({ error: 'Select at least one Google Drive file to import.' });
      return;
    }

    const fileIds = body.fileIds
      .filter((id): id is string => typeof id === 'string' && DRIVE_FILE_ID_RE.test(id))
      .slice(0, 20);

    if (fileIds.length === 0) {
      res.status(400).json({ error: 'No valid Google Drive file IDs were provided.' });
      return;
    }

    fs.mkdirSync(driveInboxDir, { recursive: true });

    const imported: Array<{ id: string; name: string; savedAs: string; bytes: number }> = [];
    const errors: Array<{ id: string; error: string }> = [];

    for (const fileId of fileIds) {
      try {
        const metaUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
          fileId
        )}?fields=id,name,mimeType,size&supportsAllDrives=true`;
        const metaRes = await fetch(metaUrl, {
          headers: { Authorization: authHeader },
        });
        if (metaRes.status === 401) {
          res.status(401).json({ error: 'Google Drive session expired. Please sign in again.' });
          return;
        }
        if (!metaRes.ok) {
          errors.push({ id: fileId, error: `Could not read metadata (${metaRes.status}).` });
          continue;
        }
        const meta = (await metaRes.json()) as {
          id?: string;
          name?: string;
          mimeType?: string;
          size?: string;
        };
        if (meta.mimeType === 'application/vnd.google-apps.folder') {
          errors.push({
            id: fileId,
            error:
              'Folders cannot be imported directly; open the folder and select files inside.',
          });
          continue;
        }
        const declaredSize = meta.size ? Number(meta.size) : 0;
        if (Number.isFinite(declaredSize) && declaredSize > MAX_DRIVE_IMPORT_BYTES) {
          errors.push({
            id: fileId,
            error: `${meta.name ?? fileId} exceeds the 15 MB import limit.`,
          });
          continue;
        }

        const isGoogleDoc = meta.mimeType === 'application/vnd.google-apps.document';
        const downloadUrl = isGoogleDoc
          ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
              fileId
            )}/export?mimeType=text/plain`
          : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
              fileId
            )}?alt=media&supportsAllDrives=true`;

        const fileRes = await fetch(downloadUrl, {
          headers: { Authorization: authHeader },
        });
        if (!fileRes.ok) {
          errors.push({
            id: fileId,
            error: `Could not download ${meta.name ?? fileId} (${fileRes.status}).`,
          });
          continue;
        }

        const buf = Buffer.from(await fileRes.arrayBuffer());
        if (buf.byteLength > MAX_DRIVE_IMPORT_BYTES) {
          errors.push({
            id: fileId,
            error: `${meta.name ?? fileId} exceeds the 15 MB import limit.`,
          });
          continue;
        }

        const rawName = meta.name || `drive-file-${fileId.slice(0, 12)}`;
        const safeName = sanitizeDriveFilename(
          isGoogleDoc && !/\.[a-z0-9]+$/i.test(rawName) ? `${rawName}.txt` : rawName,
          fileId
        );
        const targetPath = path.resolve(driveInboxDir, safeName);
        if (!targetPath.startsWith(driveInboxDir + path.sep)) {
          errors.push({ id: fileId, error: 'Unsafe destination filename rejected.' });
          continue;
        }

        fs.writeFileSync(targetPath, buf);
        imported.push({
          id: fileId,
          name: rawName,
          savedAs: safeName,
          bytes: buf.byteLength,
        });
      } catch (err) {
        errors.push({
          id: fileId,
          error: err instanceof Error ? err.message : 'Unexpected import error.',
        });
      }
    }

    res.json({ imported, errors });
  });
}
