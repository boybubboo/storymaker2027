import type { Express, Request, Response } from 'express';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  ALLOWED_GEMINI_MODELS,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENAI_COMPAT_BASE_URL,
  DEFAULT_OPENAI_COMPAT_MODEL,
  getGeminiApiKey,
  getOpenAiCompatApiKey,
  parseOrRepairJsonObject,
  parseReferenceImage,
  validateRemoteHttpsBaseUrl,
} from '../helpers.ts';

interface AiGenerateBody {
  provider?: unknown;
  model?: unknown;
  systemPrompt?: unknown;
  userPrompt?: unknown;
  temperature?: unknown;
  customBaseUrl?: unknown;
  apiKey?: unknown;
  referenceImage?: unknown;
}

export function registerAiGenerateRoutes(app: Express, rootDir: string): void {
  app.post('/api/ai/generate', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as AiGenerateBody;
    const provider = body.provider === 'openaiCompat' ? 'openaiCompat' : 'gemini';
    const systemPrompt =
      typeof body.systemPrompt === 'string' ? body.systemPrompt.slice(0, 40000) : '';
    const userPrompt = typeof body.userPrompt === 'string' ? body.userPrompt.slice(0, 40000) : '';
    const temperatureRaw =
      typeof body.temperature === 'number' && Number.isFinite(body.temperature)
        ? body.temperature
        : 0.45;
    const temperature = Math.max(0, Math.min(1.2, temperatureRaw));
    const referenceImage = parseReferenceImage(body.referenceImage);

    if (!userPrompt.trim()) {
      res.status(400).json({ error: 'Prompt text is required.' });
      return;
    }

    if (provider === 'gemini') {
      const apiKey = getGeminiApiKey(rootDir, body.apiKey);
      if (!apiKey) {
        res.status(422).json({
          error:
            'GEMINI_API_KEY is not configured on the server. Enter an override key in AI Preferences (Gemini Voice TTS / Text) or add it in Settings > Secrets.',
        });
        return;
      }

      const requestedModel = typeof body.model === 'string' ? body.model.trim() : '';
      const model = ALLOWED_GEMINI_MODELS.has(requestedModel)
        ? requestedModel
        : DEFAULT_GEMINI_MODEL;

      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const contents = referenceImage
          ? {
              parts: [
                {
                  inlineData: {
                    mimeType: referenceImage.mimeType,
                    data: referenceImage.data,
                  },
                },
                { text: userPrompt },
              ],
            }
          : userPrompt;
        const isGemini4 = model.startsWith('gemini-4-');
        const response = await ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction: systemPrompt || undefined,
            ...(isGemini4
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : { temperature }),
            responseMimeType: 'application/json',
          },
        });
        const rawText = response.text ?? '';
        const { parsed, jsonText } = parseOrRepairJsonObject(rawText);
        if (!parsed) {
          res.status(422).json({
            error: 'Gemini returned an incomplete or non-JSON response. Please try a shorter prompt.',
            rawText,
          });
          return;
        }
        res.json({
          provider: 'gemini',
          model,
          data: parsed,
          rawText: jsonText,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gemini request failed.';
        res.status(500).json({ error: msg });
      }
      return;
    }

    const openAiKey = getOpenAiCompatApiKey(body.apiKey);
    if (!openAiKey) {
      res.status(422).json({
        error:
          'API key is not configured. Add CHEAPER_INFERENCE_API_KEY in Settings > Secrets, or enter an override API key in AI Preferences.',
      });
      return;
    }

    const rawBaseUrl =
      typeof body.customBaseUrl === 'string' && body.customBaseUrl.trim()
        ? body.customBaseUrl.trim()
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

    const model =
      typeof body.model === 'string' && body.model.trim()
        ? body.model.trim().slice(0, 120)
        : process.env.OPENAI_COMPAT_MODEL?.trim() || DEFAULT_OPENAI_COMPAT_MODEL;

    try {
      const buildUpstreamBody = (withResponseFormat: boolean, withImage: boolean) => {
        const userMessageContent =
          withImage && referenceImage
            ? [
                {
                  type: 'image_url',
                  image_url: {
                    url: `data:${referenceImage.mimeType};base64,${referenceImage.data}`,
                  },
                },
                { type: 'text', text: userPrompt },
              ]
            : userPrompt;
        return JSON.stringify({
          model,
          temperature,
          ...(withResponseFormat ? { response_format: { type: 'json_object' } } : {}),
          messages: [
            ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
            { role: 'user', content: userMessageContent },
          ],
        });
      };

      let upstreamRes = await fetch(`${safeBaseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openAiKey}`,
        },
        body: buildUpstreamBody(true, Boolean(referenceImage)),
      });

      if (upstreamRes.status === 400 || upstreamRes.status === 422) {
        upstreamRes = await fetch(`${safeBaseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${openAiKey}`,
          },
          body: buildUpstreamBody(false, false),
        });
      }

      const payload = (await upstreamRes.json().catch(() => null)) as
        | {
            error?: { message?: string } | string;
            choices?: Array<{ message?: { content?: string } }>;
          }
        | null;

      if (!upstreamRes.ok) {
        const safeStatus =
          upstreamRes.status === 502 || upstreamRes.status === 503 || upstreamRes.status === 504
            ? 500
            : upstreamRes.status;
        const errMsg =
          typeof payload?.error === 'string'
            ? payload.error
            : payload?.error?.message ||
              `Upstream inference returned status ${upstreamRes.status}.`;
        res.status(safeStatus).json({ error: errMsg });
        return;
      }

      const content = payload?.choices?.[0]?.message?.content ?? '';
      const { parsed, jsonText } = parseOrRepairJsonObject(content);
      if (!parsed) {
        res.status(422).json({
          error: 'Inference provider returned invalid or incomplete JSON.',
          rawText: content,
        });
        return;
      }

      res.json({
        provider: 'openaiCompat',
        model,
        data: parsed,
        rawText: jsonText,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'OpenAI-compatible request failed.';
      res.status(500).json({ error: msg });
    }
  });
}
