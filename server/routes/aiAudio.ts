import type { Express, Request, Response } from 'express';
import {
  ALLOWED_TTS_MODELS,
  ALLOWED_TTS_VOICES,
  DEFAULT_TTS_MODEL,
  getAudioAi,
  normalizeInputAudioMime,
  parseOrRepairJsonObject,
  toSafeUpstreamErrorStatus,
} from '../helpers.ts';

export function registerAiAudioRoutes(app: Express, rootDir: string): void {
  app.post('/api/ai/tts', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      text?: unknown;
      voice?: unknown;
      style?: unknown;
      model?: unknown;
      language?: unknown;
      mode?: unknown;
      speakers?: unknown;
      mimeType?: unknown;
      sampleRate?: unknown;
      bitRate?: unknown;
      temperature?: unknown;
      seed?: unknown;
      apiKey?: unknown;
    };
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 2400) : '';
    if (!text) {
      res.status(400).json({ error: 'Dialogue text is required to generate human speech.' });
      return;
    }

    const audioAi = getAudioAi(rootDir, body.apiKey);
    if (!audioAi) {
      res.status(422).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Paste your Gemini key in AI Preferences (Gemini Voice TTS) or add it in Settings > Secrets.',
      });
      return;
    }

    const requestedVoice = typeof body.voice === 'string' ? body.voice.trim() : '';
    const voice = ALLOWED_TTS_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';
    const style = typeof body.style === 'string' ? body.style.trim().slice(0, 400) : '';
    const language =
      typeof body.language === 'string' &&
      /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(body.language.trim())
        ? body.language.trim()
        : 'en-US';

    const rawSpeakers = Array.isArray(body.speakers) ? body.speakers : [];
    const normalizedSpeakers = rawSpeakers
      .slice(0, 4)
      .map((item, idx) => {
        const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const spkName =
          typeof rec.speaker === 'string' && rec.speaker.trim()
            ? rec.speaker.trim().slice(0, 40)
            : `Speaker ${idx + 1}`;
        const spkVoice =
          typeof rec.voice === 'string' && ALLOWED_TTS_VOICES.has(rec.voice.trim())
            ? rec.voice.trim()
            : idx % 2 === 0
            ? 'Puck'
            : 'Kore';
        const spkStyle = typeof rec.style === 'string' ? rec.style.trim().slice(0, 240) : '';
        const spkLang =
          typeof rec.language === 'string' &&
          /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(rec.language.trim())
            ? rec.language.trim()
            : language;
        return { speaker: spkName, voice: spkVoice, style: spkStyle, language: spkLang };
      })
      .filter(
        (s, idx, arr) =>
          arr.findIndex((x) => x.speaker.toLowerCase() === s.speaker.toLowerCase()) === idx
      );

    const isMultiSpeaker = body.mode === 'multi' && normalizedSpeakers.length >= 2;
    const hasExpressiveMarkup =
      /<(?:laugh|gasp|breath|sigh|chuckle|groan|cough|yawn)>|\|[a-z]+\|/i.test(text);
    const requestedModel = typeof body.model === 'string' ? body.model.trim() : '';
    const model =
      isMultiSpeaker || hasExpressiveMarkup
        ? 'gemini-3.8-flash-tts'
        : ALLOWED_TTS_MODELS.has(requestedModel)
        ? requestedModel
        : DEFAULT_TTS_MODEL;

    const ALLOWED_AUDIO_MIMES = new Set(['audio/wav', 'audio/mp3', 'audio/ogg_opus']);
    const reqMime = typeof body.mimeType === 'string' ? body.mimeType.trim() : 'audio/wav';
    const targetMime = ALLOWED_AUDIO_MIMES.has(reqMime) ? reqMime : 'audio/wav';
    const ALLOWED_SAMPLE_RATES = new Set([8000, 16000, 24000]);
    const reqSampleRate =
      typeof body.sampleRate === 'number' && ALLOWED_SAMPLE_RATES.has(body.sampleRate)
        ? body.sampleRate
        : undefined;
    const reqBitRate =
      typeof body.bitRate === 'number' && Number.isFinite(body.bitRate)
        ? Math.max(24000, Math.min(320000, Math.round(body.bitRate)))
        : undefined;

    const useCustomResponseFormat =
      targetMime !== 'audio/wav' || (reqSampleRate !== undefined && reqSampleRate !== 24000);
    const responseFormat: {
      type: 'audio';
      mime_type?: string;
      sample_rate?: number;
      bit_rate?: number;
    } = useCustomResponseFormat
      ? {
          type: 'audio',
          mime_type: targetMime,
          ...(reqSampleRate ? { sample_rate: reqSampleRate } : {}),
          ...(reqBitRate && targetMime !== 'audio/wav' ? { bit_rate: reqBitRate } : {}),
        }
      : { type: 'audio' };

    const temperature =
      typeof body.temperature === 'number' && Number.isFinite(body.temperature)
        ? Math.max(0, Math.min(1.5, body.temperature))
        : undefined;
    const seed =
      typeof body.seed === 'number' && Number.isInteger(body.seed) && body.seed >= 0
        ? Math.min(2147483647, body.seed)
        : undefined;

    const inputBlocks = (() => {
      if (!isMultiSpeaker) {
        return [
          {
            type: 'text' as const,
            text,
            ...(style
              ? {
                  annotations: [
                    {
                      type: 'speech_metadata' as const,
                      style,
                    },
                  ],
                }
              : {}),
          },
        ];
      }

      const rawLines = text
        .split(/\r?\n+/)
        .map((l) => l.trim())
        .filter(Boolean);
      const blocks: Array<{
        type: 'text';
        text: string;
        annotations: Array<{ type: 'speech_metadata'; speaker: string; style?: string }>;
      }> = [];
      let fallbackIdx = 0;

      for (const line of rawLines.length > 0 ? rawLines : [text]) {
        const prefixMatch = line.match(/^([^:]{1,40}):\s*(.+)$/);
        let matchedSpeaker = normalizedSpeakers[fallbackIdx % normalizedSpeakers.length];
        let spokenLine = line;
        if (prefixMatch) {
          const prefixLower = prefixMatch[1].trim().toLowerCase();
          const exact = normalizedSpeakers.find(
            (s) => s.speaker.toLowerCase() === prefixLower
          );
          if (exact) {
            matchedSpeaker = exact;
            spokenLine = `${exact.speaker}: ${prefixMatch[2].trim()}`;
          } else {
            spokenLine = `${matchedSpeaker.speaker}: ${prefixMatch[2].trim()}`;
          }
        } else {
          spokenLine = `${matchedSpeaker.speaker}: ${line}`;
        }
        const effectiveStyle = matchedSpeaker.style || style;
        blocks.push({
          type: 'text',
          text: spokenLine,
          annotations: [
            {
              type: 'speech_metadata',
              speaker: matchedSpeaker.speaker,
              ...(effectiveStyle ? { style: effectiveStyle } : {}),
            },
          ],
        });
        fallbackIdx += 1;
      }
      return blocks;
    })();

    const speechConfig = isMultiSpeaker
      ? {
          speakers: normalizedSpeakers.map((s) => ({
            speaker: s.speaker,
            voice: s.voice,
            language: s.language,
          })),
        }
      : [
          {
            language,
            voice,
          },
        ];

    try {
      const interaction = await audioAi.interactions.create({
        model,
        input: inputBlocks,
        response_format: responseFormat,
        generation_config: {
          speech_config: speechConfig,
          ...(temperature !== undefined ? { temperature } : {}),
          ...(seed !== undefined ? { seed } : {}),
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(422).json({
          error: 'Gemini TTS did not return audio data for this script. Try revising the text.',
        });
        return;
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || targetMime || 'audio/wav',
        voice: isMultiSpeaker
          ? normalizedSpeakers.map((s) => `${s.speaker} (${s.voice})`).join(' & ')
          : voice,
        model,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gemini TTS request failed.';
      res.status(toSafeUpstreamErrorStatus(err)).json({ error: msg });
    }
  });

  app.post('/api/ai/transcribe', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      audioBase64?: unknown;
      mimeType?: unknown;
      language?: unknown;
      apiKey?: unknown;
    };
    const rawBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const audioBase64 = rawBase64.includes(',') ? rawBase64.split(',').pop()!.trim() : rawBase64;
    if (!audioBase64) {
      res.status(400).json({ error: 'Audio data is required for transcription.' });
      return;
    }

    const audioAi = getAudioAi(rootDir, body.apiKey);
    if (!audioAi) {
      res.status(422).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Add your key in AI Preferences or Settings > Secrets.',
      });
      return;
    }

    const mimeType = normalizeInputAudioMime(body.mimeType, 'audio/webm');
    const languageHint =
      typeof body.language === 'string' && body.language.trim()
        ? ` The primary spoken language is ${body.language.trim().slice(0, 24)}.`
        : '';

    try {
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: audioBase64,
            mime_type: mimeType,
          },
          {
            type: 'text',
            text: `Transcribe the spoken dialogue accurately as clean plain text with normal punctuation. Return only the transcribed speech without timestamps, brackets, or commentary.${languageHint}`,
          },
        ],
        store: false,
      });

      const text = (interaction.output_text ?? '').trim();
      res.json({
        text,
        model: 'gemini-3.5-transcribe',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Audio transcription failed.';
      res.status(toSafeUpstreamErrorStatus(err)).json({ error: msg });
    }
  });

  app.post('/api/ai/revoice', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      audioBase64?: unknown;
      mimeType?: unknown;
      voice?: unknown;
      personaStyle?: unknown;
      language?: unknown;
      preserveActing?: unknown;
      scriptOverride?: unknown;
      temperature?: unknown;
      seed?: unknown;
      apiKey?: unknown;
    };

    const audioAi = getAudioAi(rootDir, body.apiKey);
    if (!audioAi) {
      res.status(422).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Add your key in AI Preferences or Settings > Secrets.',
      });
      return;
    }

    const rawBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const audioBase64 = rawBase64.includes(',') ? rawBase64.split(',').pop()!.trim() : rawBase64;
    if (audioBase64.length > 16 * 1024 * 1024) {
      res.status(413).json({
        error: 'Recording is too large to re-voice. Trim the clip to a shorter line first.',
      });
      return;
    }

    const scriptOverride =
      typeof body.scriptOverride === 'string' ? body.scriptOverride.trim().slice(0, 2400) : '';
    if (!audioBase64 && !scriptOverride) {
      res.status(400).json({ error: 'Provide either a voice recording or a dialogue script.' });
      return;
    }

    const mimeType = normalizeInputAudioMime(body.mimeType, 'audio/wav');
    const requestedVoice = typeof body.voice === 'string' ? body.voice.trim() : '';
    const voice = ALLOWED_TTS_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';
    const personaStyle =
      typeof body.personaStyle === 'string' ? body.personaStyle.trim().slice(0, 400) : '';
    const preserveActing = body.preserveActing !== false;
    const language =
      typeof body.language === 'string' &&
      /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(body.language.trim())
        ? body.language.trim()
        : 'en-US';
    const temperature =
      typeof body.temperature === 'number' && Number.isFinite(body.temperature)
        ? Math.max(0, Math.min(1.5, body.temperature))
        : undefined;
    const seed =
      typeof body.seed === 'number' && Number.isInteger(body.seed) && body.seed >= 0
        ? Math.min(2147483647, body.seed)
        : undefined;

    let detectedTranscript = scriptOverride;
    let actingNotes = '';

    if (audioBase64 && (!scriptOverride || preserveActing)) {
      try {
        const analysis = await audioAi.interactions.create({
          model: 'gemini-helium',
          input: [
            {
              type: 'audio',
              data: audioBase64,
              mime_type: mimeType,
            },
            {
              type: 'text',
              text: [
                'Listen carefully to this voice-acting recording so another voice actor can re-perform it.',
                'Return JSON with:',
                '- "transcript": exact spoken words with natural punctuation. Insert inline cues ONLY where actually performed: <laugh>, <chuckle>, <gasp>, <breath>, <sigh>, <groan>, <cough>, <yawn>. Do not add speaker labels or timestamps.',
                '- "actingNotes": 1 short sentence describing ONLY the delivery (emotion, energy, speaking pace, warmth, urgency, whisper vs projection, emphasis). Do NOT describe the speaker\'s gender, age, accent, or natural pitch so a different character voice can take over.',
              ].join('\n'),
            },
          ],
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                transcript: { type: 'string' },
                actingNotes: { type: 'string' },
              },
              required: ['transcript', 'actingNotes'],
            },
          },
          store: false,
        });

        const parsed = parseOrRepairJsonObject(analysis.output_text ?? '').parsed;
        if (!scriptOverride && typeof parsed?.transcript === 'string' && parsed.transcript.trim()) {
          detectedTranscript = parsed.transcript.trim().slice(0, 2400);
        }
        if (preserveActing && typeof parsed?.actingNotes === 'string' && parsed.actingNotes.trim()) {
          actingNotes = parsed.actingNotes.trim().slice(0, 320);
        }
      } catch {
        // Graceful fallback to dedicated transcription model
      }

      if (!detectedTranscript) {
        try {
          const fallbackTx = await audioAi.interactions.create({
            model: 'gemini-3.5-transcribe',
            input: [
              {
                type: 'audio',
                data: audioBase64,
                mime_type: mimeType,
              },
              {
                type: 'text',
                text: `Transcribe the spoken dialogue accurately as clean plain text with normal punctuation. Return only the spoken words.`,
              },
            ],
            store: false,
          });
          detectedTranscript = (fallbackTx.output_text ?? '').trim().slice(0, 2400);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Could not transcribe recording.';
          res.status(500).json({ error: msg });
          return;
        }
      }
    }

    if (!detectedTranscript) {
      res.status(422).json({
        error: 'Could not hear clear speech in this clip. Try trimming out silence or typing the line.',
      });
      return;
    }

    const styleParts: string[] = [];
    if (personaStyle) {
      styleParts.push(`Character voice persona: ${personaStyle}`);
    }
    if (preserveActing && actingNotes) {
      styleParts.push(`Match this acting performance: ${actingNotes}`);
    }
    const combinedStyle =
      styleParts.join('. ').slice(0, 600) ||
      'Expressive, natural animated character performance.';

    try {
      const tts = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-tts',
        input: [
          {
            type: 'text',
            text: detectedTranscript,
            annotations: [
              {
                type: 'speech_metadata',
                style: combinedStyle,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language,
              voice,
            },
          ],
          ...(temperature !== undefined ? { temperature } : {}),
          ...(seed !== undefined ? { seed } : {}),
        },
        store: false,
      });

      const audio = tts.output_audio;
      if (!audio?.data) {
        res.status(422).json({
          error: 'Voice generation returned no audio. Try tweaking the script or persona description.',
        });
        return;
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
        transcript: detectedTranscript,
        actingNotes,
        appliedStyle: combinedStyle,
        voice,
        model: 'gemini-3.8-flash-tts',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Act & Re-Voice generation failed.';
      res.status(toSafeUpstreamErrorStatus(err)).json({ error: msg });
    }
  });

  app.post('/api/align-speech', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      audioBase64?: unknown;
      mimeType?: unknown;
      script?: unknown;
      language?: unknown;
      durationSec?: unknown;
      apiKey?: unknown;
    };

    const rawBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const audioBase64 = rawBase64.includes(',') ? rawBase64.split(',').pop()!.trim() : rawBase64;
    if (!audioBase64) {
      res.status(400).json({ error: 'Audio data is required for speech alignment.' });
      return;
    }
    if (audioBase64.length > 16 * 1024 * 1024) {
      res.status(413).json({
        error: 'Audio clip is too large for millisecond alignment. Trim it to a shorter line first.',
      });
      return;
    }

    const audioAi = getAudioAi(rootDir, body.apiKey);
    if (!audioAi) {
      res.status(422).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Using local waveform alignment instead.',
      });
      return;
    }

    const mimeType = normalizeInputAudioMime(body.mimeType, 'audio/wav');
    const script = typeof body.script === 'string' ? body.script.trim().slice(0, 4000) : '';
    const languageHint =
      typeof body.language === 'string' &&
      /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(body.language.trim())
        ? body.language.trim()
        : '';
    const durationSec =
      typeof body.durationSec === 'number' &&
      Number.isFinite(body.durationSec) &&
      body.durationSec > 0.05
        ? Math.min(600, body.durationSec)
        : 0;
    const maxMs = durationSec > 0 ? Math.round(durationSec * 1000) : 600000;

    const alignmentSchema = {
      type: 'object',
      properties: {
        words: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              word: { type: 'string' },
              startMs: { type: 'number' },
              endMs: { type: 'number' },
              phonemes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    symbol: { type: 'string' },
                    startMs: { type: 'number' },
                    endMs: { type: 'number' },
                  },
                  required: ['symbol', 'startMs', 'endMs'],
                },
              },
            },
            required: ['word', 'startMs', 'endMs', 'phonemes'],
          },
        },
      },
      required: ['words'],
    };

    const promptText = [
      'Perform precise forced millisecond-level forced alignment on this spoken audio.',
      durationSec > 0 ? `Total audio duration is ${Math.round(durationSec * 1000)} ms.` : '',
      languageHint ? `Primary spoken language: ${languageHint}.` : '',
      script
        ? `Expected spoken transcript (align these exact words in order): "${script}"`
        : 'Transcribe every spoken word and align its exact boundaries.',
      'Return JSON matching the schema with an array of "words", each containing:',
      '- "word": the spoken word string',
      '- "startMs": acoustic onset time in integer milliseconds (>= 0)',
      '- "endMs": acoustic offset time in integer milliseconds (> startMs)',
      '- "phonemes": ordered sequence of phonetic tokens inside the word using canonical viseme IDs (rest, mbp, ai, e, ee, o, oh, pur, u, wq, fv, lth, sh, r, cdg) or standard ARPAbet symbols, each with startMs and endMs in milliseconds within the word span.',
      'Keep all timestamps strictly monotonically ordered and physically accurate to the audio waveform.',
    ]
      .filter(Boolean)
      .join('\n');

    interface SanitizedPhoneme {
      symbol: string;
      startMs: number;
      endMs: number;
    }
    interface SanitizedWord {
      word: string;
      startMs: number;
      endMs: number;
      phonemes: SanitizedPhoneme[];
    }

    const sanitizeWords = (rawObj: unknown): SanitizedWord[] => {
      const candidate =
        rawObj && typeof rawObj === 'object' && Array.isArray((rawObj as { words?: unknown }).words)
          ? (rawObj as { words: unknown[] }).words
          : [];
      const out: SanitizedWord[] = [];
      let cursorMs = 0;

      for (const entry of candidate.slice(0, 600)) {
        if (!entry || typeof entry !== 'object') continue;
        const wRec = entry as {
          word?: unknown;
          startMs?: unknown;
          endMs?: unknown;
          phonemes?: unknown;
        };
        const word = typeof wRec.word === 'string' ? wRec.word.trim().slice(0, 80) : '';
        if (!word) continue;

        let startMs =
          typeof wRec.startMs === 'number' && Number.isFinite(wRec.startMs)
            ? Math.round(wRec.startMs)
            : cursorMs;
        let endMs =
          typeof wRec.endMs === 'number' && Number.isFinite(wRec.endMs)
            ? Math.round(wRec.endMs)
            : startMs + 220;

        startMs = Math.max(cursorMs, Math.min(maxMs - 20, Math.max(0, startMs)));
        endMs = Math.max(startMs + 30, Math.min(maxMs, endMs));

        const rawPhones = Array.isArray(wRec.phonemes) ? wRec.phonemes : [];
        const phonemes: SanitizedPhoneme[] = [];
        let pCursor = startMs;
        for (const pEntry of rawPhones.slice(0, 24)) {
          if (!pEntry || typeof pEntry !== 'object') continue;
          const pRec = pEntry as { symbol?: unknown; startMs?: unknown; endMs?: unknown };
          const symbol = typeof pRec.symbol === 'string' ? pRec.symbol.trim().slice(0, 12) : '';
          if (!symbol) continue;
          let pStart =
            typeof pRec.startMs === 'number' && Number.isFinite(pRec.startMs)
              ? Math.round(pRec.startMs)
              : pCursor;
          let pEnd =
            typeof pRec.endMs === 'number' && Number.isFinite(pRec.endMs)
              ? Math.round(pRec.endMs)
              : pStart + 45;
          pStart = Math.max(pCursor, Math.min(endMs - 10, Math.max(startMs, pStart)));
          pEnd = Math.max(pStart + 10, Math.min(endMs, pEnd));
          phonemes.push({ symbol, startMs: pStart, endMs: pEnd });
          pCursor = pEnd;
        }

        out.push({ word, startMs, endMs, phonemes });
        cursorMs = endMs;
      }

      return out;
    };

    const tryAlignWithModel = async (model: string): Promise<SanitizedWord[]> => {
      const interaction = await audioAi.interactions.create({
        model,
        input: [
          {
            type: 'audio',
            data: audioBase64,
            mime_type: mimeType,
          },
          {
            type: 'text',
            text: promptText,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: alignmentSchema,
        },
        store: false,
      });
      const parsed = parseOrRepairJsonObject(interaction.output_text ?? '').parsed;
      return sanitizeWords(parsed);
    };

    let lastErr: unknown = null;
    for (const model of ['gemini-3.5-transcribe', 'gemini-helium'] as const) {
      try {
        const words = await tryAlignWithModel(model);
        if (words.length > 0) {
          res.json({ words, model, alignedBy: 'ai' });
          return;
        }
      } catch (err) {
        lastErr = err;
      }
    }

    const msg =
      lastErr instanceof Error
        ? lastErr.message
        : 'Could not extract millisecond alignment from this audio.';
    res.status(toSafeUpstreamErrorStatus(lastErr, 422)).json({ error: msg });
  });
}
