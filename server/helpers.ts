import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
export const ALLOWED_GEMINI_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
]);

export const DEFAULT_TTS_MODEL = 'gemini-3.8-flash-lite-tts';
export const ALLOWED_TTS_MODELS = new Set([
  'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-tts',
]);
export const ALLOWED_TTS_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

export const DEFAULT_OPENAI_COMPAT_BASE_URL = 'https://api.cheaperinference.com/v1';
export const DEFAULT_OPENAI_COMPAT_MODEL = 'gpt-5.6-luna';

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export interface ValidReferenceImage {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  data: string;
}

export function getGeminiApiKey(rootDir: string, candidateKey?: unknown): string {
  if (typeof candidateKey === 'string' && candidateKey.trim()) {
    return candidateKey.trim();
  }
  let key = process.env.GEMINI_API_KEY?.trim() || '';
  if (!key) {
    try {
      const envPath = path.resolve(rootDir, '.env');
      if (fs.existsSync(envPath)) {
        const content = fs.readFileSync(envPath, 'utf-8');
        const match = content.match(/^GEMINI_API_KEY\s*=\s*(.+)$/m);
        if (match && match[1].trim()) {
          key = match[1].trim().replace(/^['"]|['"]$/g, '');
          process.env.GEMINI_API_KEY = key;
        }
      }
    } catch {
      // ignore
    }
  }
  return key;
}

export function getOpenAiCompatApiKey(reqKey?: unknown): string {
  return (
    (typeof reqKey === 'string' ? reqKey.trim() : '') ||
    process.env.CHEAPER_INFERENCE_API_KEY?.trim() ||
    process.env.OPENAI_COMPAT_API_KEY?.trim() ||
    ''
  );
}

// Audio transcription and TTS require v1beta (@google/genai >= 3.0.0 defaults to v1).
let audioAiClient: GoogleGenAI | null = null;
let audioAiKey = '';

export function getAudioAi(rootDir: string, candidateKey?: unknown): GoogleGenAI | null {
  const apiKey = getGeminiApiKey(rootDir, candidateKey);
  if (!apiKey) return null;
  if (!audioAiClient || audioAiKey !== apiKey) {
    audioAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    audioAiKey = apiKey;
  }
  return audioAiClient;
}

export function isDisallowedHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }

  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    const parts = host.split('.').map((n) => Number(n));
    if (parts.length !== 4 || parts.some((p) => Number.isNaN(p))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  if (ipVersion === 6) {
    if (host === '::1' || host === '::') return true;
    if (host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) {
      return true;
    }
    if (host.startsWith('::ffff:')) {
      const mapped = host.slice('::ffff:'.length);
      return isDisallowedHostname(mapped);
    }
    return false;
  }

  return false;
}

export function validateRemoteHttpsBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  const parsed = new URL(trimmed);
  if (parsed.protocol !== 'https:') {
    throw new Error('Remote OpenAI-compatible endpoints must use HTTPS.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Endpoint URLs cannot embed credentials.');
  }
  if (isDisallowedHostname(parsed.hostname)) {
    throw new Error('Private or loopback hosts are blocked on server proxy routes.');
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  if (!cleanPath || cleanPath === '/') {
    return `${parsed.origin}/v1`;
  }
  return `${parsed.origin}${cleanPath}`;
}

export function extractFirstJsonObject(raw: string): string {
  const withoutThinking = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const trimmed = withoutThinking;
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced
    ? fenced[1].trim()
    : trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return candidate.slice(firstBrace, lastBrace + 1);
  }
  if (firstBrace >= 0) {
    return candidate.slice(firstBrace);
  }
  return candidate;
}

export function repairTruncatedJson(input: string): string {
  const src = input.trim().replace(/,\s*([}\]])/g, '$1');
  const stack: ('}' | ']')[] = [];
  let inString = false;
  let escape = false;
  let lastValidEnd = 0;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      stack.push('}');
    } else if (ch === '[') {
      stack.push(']');
    } else if (ch === '}' || ch === ']') {
      if (stack.length > 0 && stack[stack.length - 1] === ch) {
        stack.pop();
        lastValidEnd = i + 1;
        if (stack.length === 0) {
          return src.slice(0, lastValidEnd);
        }
      }
    }
  }

  let base = src;
  if (inString) {
    base += '"';
  }
  base = base.replace(/[,:\s]+$/, '');
  while (stack.length > 0) {
    base += stack.pop();
  }
  return base.replace(/,\s*([}\]])/g, '$1');
}

export function parseOrRepairJsonObject(raw: string): {
  parsed: Record<string, unknown> | null;
  jsonText: string;
} {
  const extracted = extractFirstJsonObject(raw);
  const candidates = [
    extracted,
    extracted.replace(/,\s*([}\]])/g, '$1'),
    repairTruncatedJson(extracted),
  ];

  const firstBrace = raw.indexOf('{');
  if (firstBrace >= 0) {
    candidates.push(repairTruncatedJson(raw.slice(firstBrace)));
  }

  for (const cand of candidates) {
    if (!cand) continue;
    try {
      const val = JSON.parse(cand) as unknown;
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        return { parsed: val as Record<string, unknown>, jsonText: cand };
      }
      if (Array.isArray(val)) {
        const wrapped = { widgets: val };
        return { parsed: wrapped, jsonText: JSON.stringify(wrapped) };
      }
    } catch {
      // try next repair candidate
    }
  }

  return { parsed: null, jsonText: extracted };
}

export function parseReferenceImage(raw: unknown): ValidReferenceImage | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as { mimeType?: unknown; data?: unknown };
  const mimeType = typeof obj.mimeType === 'string' ? obj.mimeType.trim().toLowerCase() : '';
  if (!ALLOWED_IMAGE_MIMES.has(mimeType)) return null;
  if (typeof obj.data !== 'string' || !obj.data.trim()) return null;
  const stripped = obj.data.replace(/^data:image\/[a-z0-9+.-]+;base64,/i, '').trim();
  if (!stripped || stripped.length > 6_000_000) return null;
  return {
    mimeType: mimeType as ValidReferenceImage['mimeType'],
    data: stripped,
  };
}

const ALLOWED_INPUT_AUDIO_MIMES = new Set([
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/mp3',
  'audio/mpeg',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/flac',
  'audio/aac',
]);

export function normalizeInputAudioMime(rawMime: unknown, fallback = 'audio/wav'): string {
  const lowered = typeof rawMime === 'string' ? rawMime.trim().toLowerCase() : '';
  const baseMime = lowered.split(';')[0].trim();
  if (!ALLOWED_INPUT_AUDIO_MIMES.has(baseMime)) return fallback;
  if (baseMime === 'audio/wave' || baseMime === 'audio/x-wav') return 'audio/wav';
  if (baseMime === 'audio/mpeg') return 'audio/mp3';
  if (baseMime === 'audio/x-m4a' || baseMime === 'audio/m4a') return 'audio/mp4';
  return baseMime;
}

export function toSafeUpstreamErrorStatus(err: unknown, defaultStatus = 500): number {
  const statusRaw =
    err &&
    typeof err === 'object' &&
    'status' in err &&
    typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : defaultStatus;
  if (
    statusRaw === 502 ||
    statusRaw === 503 ||
    statusRaw === 504 ||
    statusRaw < 400 ||
    statusRaw > 599
  ) {
    return 500;
  }
  return statusRaw;
}
