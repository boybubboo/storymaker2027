import type { Express, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_OPENAI_COMPAT_BASE_URL,
  DEFAULT_OPENAI_COMPAT_MODEL,
  getGeminiApiKey,
  getOpenAiCompatApiKey,
  validateRemoteHttpsBaseUrl,
} from '../helpers.ts';

function sanitizeSavedProfiles(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  const out: Array<{
    id: string;
    name: string;
    provider: 'gemini' | 'local' | 'openaiCompat';
    baseUrl: string;
    model: string;
  }> = [];
  for (const item of raw.slice(0, 20)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const provider =
      rec.provider === 'local' || rec.provider === 'openaiCompat' ? rec.provider : 'gemini';
    const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim().slice(0, 80) : '';
    const name = typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim().slice(0, 80) : '';
    const baseUrl = typeof rec.baseUrl === 'string' ? rec.baseUrl.trim().slice(0, 300) : '';
    const model = typeof rec.model === 'string' ? rec.model.trim().slice(0, 160) : '';
    if (!id || !name) continue;
    out.push({ id, name, provider, baseUrl, model });
  }
  return out;
}

function sanitizeAiPreferencesPayload(raw: unknown) {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const provider =
    rec.provider === 'gemini' || rec.provider === 'local' || rec.provider === 'openaiCompat'
      ? rec.provider
      : 'openaiCompat';
  const tempRaw =
    typeof rec.temperature === 'number' && Number.isFinite(rec.temperature)
      ? Math.max(0, Math.min(1.2, rec.temperature))
      : 0.45;
  return {
    provider,
    geminiModel:
      typeof rec.geminiModel === 'string' && rec.geminiModel.trim()
        ? rec.geminiModel.trim().slice(0, 120)
        : 'gemini-4-hydrogen',
    geminiTtsModel:
      rec.geminiTtsModel === 'gemini-3.8-flash-tts'
        ? 'gemini-3.8-flash-tts'
        : 'gemini-3.8-flash-lite-tts',
    localBaseUrl:
      typeof rec.localBaseUrl === 'string' && rec.localBaseUrl.trim()
        ? rec.localBaseUrl.trim().slice(0, 300)
        : 'http://127.0.0.1:1234/v1',
    localModel:
      typeof rec.localModel === 'string' && rec.localModel.trim()
        ? rec.localModel.trim().slice(0, 160)
        : 'qwen/qwen3.8-27b:2',
    openaiBaseUrl:
      typeof rec.openaiBaseUrl === 'string' && rec.openaiBaseUrl.trim()
        ? rec.openaiBaseUrl.trim().slice(0, 300)
        : process.env.OPENAI_COMPAT_BASE_URL?.trim() || DEFAULT_OPENAI_COMPAT_BASE_URL,
    openaiModel:
      typeof rec.openaiModel === 'string' && rec.openaiModel.trim()
        ? rec.openaiModel.trim().slice(0, 160)
        : process.env.OPENAI_COMPAT_MODEL?.trim() || DEFAULT_OPENAI_COMPAT_MODEL,
    temperature: tempRaw,
    autoApplyOnGenerate:
      typeof rec.autoApplyOnGenerate === 'boolean' ? rec.autoApplyOnGenerate : true,
    savedProfiles: sanitizeSavedProfiles(rec.savedProfiles),
  };
}

export function registerAuthAndAiConfigRoutes(app: Express, rootDir: string): void {
  const passwordHashFilePath = path.resolve(rootDir, 'src/data/appPasswordHash.json');
  const aiPreferencesFilePath = path.resolve(rootDir, 'src/data/aiPreferences.json');

  const readStoredPasswordHash = (): string => {
    try {
      if (fs.existsSync(passwordHashFilePath)) {
        const parsed = JSON.parse(fs.readFileSync(passwordHashFilePath, 'utf-8')) as {
          passwordSha256?: unknown;
        };
        if (typeof parsed.passwordSha256 === 'string') {
          return parsed.passwordSha256.trim().toLowerCase();
        }
      }
    } catch {
      // ignore read errors
    }
    return '';
  };

  app.get('/api/auth/status', (_req: Request, res: Response) => {
    const hash = readStoredPasswordHash();
    res.json({
      hasPassword: Boolean(hash),
      passwordSha256: hash,
    });
  });

  app.post('/api/auth/setup', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { passwordSha256?: unknown; currentSha256?: unknown };
    const nextHash =
      typeof body.passwordSha256 === 'string' ? body.passwordSha256.trim().toLowerCase() : '';
    if (!/^[a-f0-9]{64}$/.test(nextHash)) {
      res.status(400).json({ error: 'Invalid SHA-256 password hash.' });
      return;
    }
    const existingHash = readStoredPasswordHash();
    const currentHash =
      typeof body.currentSha256 === 'string' ? body.currentSha256.trim().toLowerCase() : '';
    if (existingHash && existingHash !== nextHash && currentHash !== existingHash) {
      res.status(403).json({ error: 'Password is already configured.' });
      return;
    }
    try {
      fs.writeFileSync(
        passwordHashFilePath,
        `${JSON.stringify({ passwordSha256: nextHash }, null, 2)}\n`,
        'utf-8'
      );
      res.json({ ok: true, passwordSha256: nextHash });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to save password hash.',
      });
    }
  });

  app.get('/api/ai/preferences', (_req: Request, res: Response) => {
    try {
      if (!fs.existsSync(aiPreferencesFilePath)) {
        res.json({ exists: false, preferences: null });
        return;
      }
      const parsed = JSON.parse(fs.readFileSync(aiPreferencesFilePath, 'utf-8'));
      const sanitized = sanitizeAiPreferencesPayload(parsed);
      res.json({ exists: Boolean(sanitized), preferences: sanitized });
    } catch {
      res.json({ exists: false, preferences: null });
    }
  });

  app.post('/api/ai/preferences', (req: Request, res: Response) => {
    const sanitized = sanitizeAiPreferencesPayload(req.body);
    if (!sanitized) {
      res.status(400).json({ error: 'Invalid AI preferences payload.' });
      return;
    }
    try {
      fs.writeFileSync(
        aiPreferencesFilePath,
        `${JSON.stringify(sanitized, null, 2)}\n`,
        'utf-8'
      );
      res.json({ ok: true, preferences: sanitized });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to save AI preferences.',
      });
    }
  });

  app.post('/api/ai/openai-models', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { baseUrl?: unknown; apiKey?: unknown };
    const openAiKey = getOpenAiCompatApiKey(body.apiKey);
    if (!openAiKey) {
      res.status(422).json({
        error:
          'API key is not configured. Add CHEAPER_INFERENCE_API_KEY in Settings > Secrets, or enter an override API key in AI Preferences.',
      });
      return;
    }
    const rawBaseUrl =
      typeof body.baseUrl === 'string' && body.baseUrl.trim()
        ? body.baseUrl.trim()
        : process.env.OPENAI_COMPAT_BASE_URL?.trim() || DEFAULT_OPENAI_COMPAT_BASE_URL;

    let safeBaseUrl: string;
    try {
      safeBaseUrl = validateRemoteHttpsBaseUrl(rawBaseUrl);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid OpenAI-compatible endpoint URL.',
      });
      return;
    }

    try {
      const upstreamRes = await fetch(`${safeBaseUrl}/models`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${openAiKey}`,
        },
      });
      if (!upstreamRes.ok) {
        const errPayload = (await upstreamRes.json().catch(() => null)) as {
          error?: { message?: string } | string;
        } | null;
        const errMsg =
          typeof errPayload?.error === 'string'
            ? errPayload.error
            : errPayload?.error?.message ||
              `Cloud server returned HTTP ${upstreamRes.status} from /models.`;
        const safeStatus =
          upstreamRes.status === 502 || upstreamRes.status === 503 || upstreamRes.status === 504
            ? 500
            : upstreamRes.status;
        res.status(safeStatus).json({ error: errMsg });
        return;
      }
      const json = (await upstreamRes.json()) as {
        data?: Array<{ id?: string }>;
        models?: Array<{ id?: string; name?: string }>;
      };
      const models = Array.isArray(json.data)
        ? json.data.map((m) => m.id).filter((id): id is string => Boolean(id))
        : Array.isArray(json.models)
        ? json.models.map((m) => m.id ?? m.name).filter((id): id is string => Boolean(id))
        : [];
      res.json({ models, resolvedBaseUrl: safeBaseUrl });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Could not reach cloud inference server.',
      });
    }
  });

  app.get('/api/ai/status', (_req: Request, res: Response) => {
    const defaultOpenAiBaseUrl =
      process.env.OPENAI_COMPAT_BASE_URL?.trim() || DEFAULT_OPENAI_COMPAT_BASE_URL;
    const defaultOpenAiModel =
      process.env.OPENAI_COMPAT_MODEL?.trim() || DEFAULT_OPENAI_COMPAT_MODEL;

    res.json({
      geminiConfigured: Boolean(getGeminiApiKey(rootDir)),
      openaiCompatConfigured: Boolean(getOpenAiCompatApiKey()),
      defaultOpenAiBaseUrl,
      defaultOpenAiModel,
    });
  });
}
