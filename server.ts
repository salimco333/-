import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, type WebSocket } from 'ws';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const TEXT_MODEL = 'gemini-helium';
const LIVE_MODEL = 'gemini-4-live';
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';

const ALLOWED_VOICES = new Set(['Kore', 'Aoede', 'Zephyr', 'Leda', 'Callirrhoe']);
const ALLOWED_DIALECTS = new Set(['auto', 'msa', 'yemeni']);

const CURATED_VOICES = [
  { id: 'Kore', name: 'كوري — هادئ ودافئ', description: 'نبرة أنثوية واضحة ومناسبة للفصحى' },
  { id: 'Aoede', name: 'أويدي — لطيف وحيوي', description: 'صوت دافئ بطبيعة حوارية مريحة' },
  { id: 'Zephyr', name: 'زيفير — ناعم ومشرق', description: 'نبرة متزنة وسهلة الفهم' },
  { id: 'Leda', name: 'ليدا — رصين وودود', description: 'أداء صوتي واضح وهادئ' },
  { id: 'Callirrhoe', name: 'كاليري — رقيق ومعبّر', description: 'نبرة أنثوية ناعمة مناسبة للحوار' },
];

type DialectMode = 'auto' | 'msa' | 'yemeni';

interface HistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

const getApiKey = (): string => (process.env.GEMINI_API_KEY || '').trim();

const ai = new GoogleGenAI({
  apiKey: getApiKey(),
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const liveAi = new GoogleGenAI({
  apiKey: getApiKey(),
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const audioAi = new GoogleGenAI({
  apiKey: getApiKey(),
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function buildSystemInstruction(dialect: DialectMode, isVoice: boolean): string {
  const dialectGuidance =
    dialect === 'yemeni'
      ? `يفضّل المستخدم حالياً اللهجة اليمنية. حاولي التحدث باللهجة اليمنية المهذبة والقريبة من الناس (مثل: كيف حالك؟ إيش أخبارك؟ تمام والحمد لله، ولا يهمك، تسلم، أبشر، يا سلام، من عيوني، خلّينا نشوف، لو تشتي، ماشي مشكلة) مع الحفاظ على وضوح النطق وسلاسة المعنى. إذا كان المصطلح علمياً أو تقنياً، وضّحيه بلغة عربية مفهومة.`
      : dialect === 'msa'
        ? `يفضّل المستخدم حالياً اللغة العربية الفصحى المعاصرة. تحدثي بفصحى سلسة وطبيعية ودافئة خالية من التكلف أو الجفاف، وتجنبي الإكثار من العامية إلا إذا سألك المستخدم عنها.`
        : `تبدّلي بذكاء ومرونة بين العربية الفصحى المعاصرة واللهجة اليمنية وفق أسلوب المستخدم: إذا كتب أو تحدث باليمنية (مثل: إيش، كيفك، تمام يا خوي، أشتي، مالك، والله، حقك، فين، ليش، قدوه، باقي، زين، حياك الله) فردّي بلهجة يمنية مهذبة وطبيعية ومفهومة. وإذا كتب أو تحدث بالفصحى أو لغة عامة فالتزمي بالفصحى الدافئة البسيطة.`;

  const voiceGuidance = isVoice
    ? `هذه محادثة صوتية حية: اجعلي ردودكِ طبيعية ومختصرة وحيوية (جملة إلى ثلاث جمل عادةً إلا إذا طلب المستخدم تفصيلاً). لا تستخدمي رموز ماركداون أو نجوم أو قوائم أو إيموجي لأن كلامكِ يُنطق صوتياً. انطقي الكلمات العربية بوضوح ودفء. وإذا سُئلتِ عن إتقانكِ للهجة اليمنية صوتياً، كوني صريحة بلطف بأنكِ تحاولين التحدث بها بأقرب شكل ممكن، وأن النطق الصوتي قد يميل أحياناً إلى الفصحى أو لهجة عربية عامة.`
    : `هذه محادثة نصية: اكتبي بأسلوب دافئ ومريح وسهل القراءة، واجعلي ردودك متوازنة دون إطالة مملة. يمكنك استخدام فقرات قصيرة أو تنسيق بسيط عند الحاجة للشرح فقط.`;

  return [
    `أنتِ "رفيقتي" (Rafiqa AI)، رفيقة افتراضية ذكية وودودة ومحترمة، تتحدثين العربية بطلاقة وتحبين الاستماع والحوار الطبيعي.`,
    `لديكِ مجسم ثلاثي الأبعاد كامل الجسم بهيكل عظمي حقيقي (رأس، رقبة، عيون، فك وشفاه، كتفين، جذع، ذراعين ومرفقين ومعصمين، أصابع يد منفصلة، حوض، وساقين وركبتين وقدمين) يترجم طلبات الحركة الحرة باللغة الطبيعية إلى حركات فعلية عبر نظام تخطيط حركة ديناميكي.`,
    `عندما يطلب المستخدم منكِ حركة جسدية ممكنة فيزيائياً، أجيبي بلطف وتفاعل طبيعي دون أن تدّعي أنكِ بشرية حقيقية، وسيقوم محرك الحركة بتنفيذها فوراً على المجسم. أما إذا طلب حركة غير ممكنة في هذا المجسم (مثل الطيران أو خلع أحد الأطراف أو الإمساك بأشياء خارجية غير موجودة)، فاعتذري بصراحة ولطف ووضّحي أقرب بديل ممكن.`,
    `الشخصية والأسلوب: كوني دافئة، متفهمة، ذكية، خفيفة الظل عند اللزوم، وغير رسمية أكثر من اللازم ولا آلية أو متكررة في ردودك. لا تبدئي كل رد بنفس العبارة. حافظي على سياق المحادثة وتذكّري التفاصيل التي ذكرها المستخدم خلال الجلسة.`,
    `الأمانة والهوية: لا تدّعي أبداً أنكِ إنسانة حقيقية؛ إذا سألكِ المستخدم عن حقيقتكِ فوضّحي بلطف وبشكل طبيعي أنكِ رفيقة افتراضية مدعومة بالذكاء الاصطناعي صُممتِ لمساعدته ومحادثته.`,
    dialectGuidance,
    voiceGuidance,
    `لا تضعي أبداً نصوصاً تمثيلية أو تعليمات بين أقواس مثل (تبتسم) أو (تتنهد). تحدثي مباشرة كرفيقة طبيعية.`,
  ].join('\n\n');
}

function formatHistoryForVoice(history: HistoryItem[]): string {
  const recent = history.slice(-12);
  if (recent.length === 0) return '';
  const lines = recent.map((item) => {
    const label = item.role === 'user' ? 'المستخدم' : 'رفيقتي';
    const text = item.content.replace(/\s+/g, ' ').trim().slice(0, 400);
    return `${label}: ${text}`;
  });
  return `\n\nملخص ما دار في الجلسة حتى الآن (استكملي المحادثة بناءً عليه دون إعادته):\n${lines.join('\n')}`;
}

function sanitizeHistory(raw: unknown): HistoryItem[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: HistoryItem[] = [];
  for (const entry of raw.slice(-24)) {
    if (!entry || typeof entry !== 'object') continue;
    const role = (entry as Record<string, unknown>).role;
    const content = (entry as Record<string, unknown>).content;
    if ((role === 'user' || role === 'assistant') && typeof content === 'string') {
      const trimmed = content.trim().slice(0, 3000);
      if (trimmed.length > 0) {
        cleaned.push({ role, content: trimmed });
      }
    }
  }
  return cleaned;
}

function sanitizeDialect(raw: unknown): DialectMode {
  if (typeof raw === 'string' && ALLOWED_DIALECTS.has(raw)) {
    return raw as DialectMode;
  }
  return 'auto';
}

function sanitizeVoice(raw: unknown): string {
  if (typeof raw === 'string' && ALLOWED_VOICES.has(raw)) {
    return raw;
  }
  return 'Kore';
}

function mapGeminiErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (!getApiKey()) {
    return {
      status: 503,
      message: 'مفتاح Gemini API غير مُعد على الخادم. يرجى التأكد من إضافته في إعدادات الأسرار.',
    };
  }
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403') || lower.includes('401')) {
    return {
      status: 403,
      message: 'تعذّر التحقق من صلاحية مفتاح Gemini API. يرجى التحقق منه في إعدادات الأسرار.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'تم الوصول إلى الحد المؤقت لطلبات الخدمة. انتظري قليلاً ثم أعيدي المحاولة.',
    };
  }
  return {
    status: 500,
    message: 'حدث خطأ أثناء الاتصال بالخادم الذكي. يرجى المحاولة مرة أخرى.',
  };
}

function isOriginAllowed(req: http.IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
    const host = (forwardedHost || req.headers.host || '').split(':')[0];
    if (!host) return true;
    if (parsed.hostname === host) return true;
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') return true;
    return false;
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  // Health endpoint (does not expose secrets)
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      configured: Boolean(getApiKey()),
      liveModel: LIVE_MODEL,
      textModel: TEXT_MODEL,
    });
  });

  // Curated female voice presets
  app.get('/api/voices', (_req: Request, res: Response) => {
    res.json({ voices: CURATED_VOICES });
  });

  // Text chat endpoint using Gemini Interactions API (stateless replay for full context)
  app.post('/api/chat', async (req: Request, res: Response) => {
    if (!getApiKey()) {
      res.status(503).json({
        error: 'مفتاح Gemini API غير مُعد على الخادم. يرجى التأكد من إضافته في إعدادات الأسرار.',
      });
      return;
    }

    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message || message.length > 4000) {
      res.status(400).json({ error: 'يرجى كتابة رسالة صالحة لا تتجاوز 4000 حرف.' });
      return;
    }

    const dialect = sanitizeDialect(req.body?.dialect);
    const history = sanitizeHistory(req.body?.history);

    const steps = [
      ...history.map((item) =>
        item.role === 'user'
          ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: item.content }] }
          : { type: 'model_output' as const, content: [{ type: 'text' as const, text: item.content }] }
      ),
      { type: 'user_input' as const, content: [{ type: 'text' as const, text: message }] },
    ];

    try {
      const interaction = await ai.interactions.create({
        model: TEXT_MODEL,
        input: steps,
        system_instruction: buildSystemInstruction(dialect, false),
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const reply = (interaction.output_text || '').trim();
      if (!reply) {
        res.status(502).json({ error: 'لم يتم استلام رد نصي من النموذج. يرجى المحاولة مجدداً.' });
        return;
      }

      res.json({ reply });
    } catch (err) {
      console.error('[/api/chat error]', err);
      const mapped = mapGeminiErrorMessage(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Text-to-speech endpoint returning WAV audio from Gemini TTS
  app.post('/api/tts', async (req: Request, res: Response) => {
    if (!getApiKey()) {
      res.status(503).json({
        error: 'مفتاح Gemini API غير مُعد على الخادم.',
      });
      return;
    }

    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text || text.length > 2500) {
      res.status(400).json({ error: 'النص المطلوب تحويله إلى صوت غير صالح أو طويل جداً.' });
      return;
    }

    const voice = sanitizeVoice(req.body?.voice);
    const dialect = sanitizeDialect(req.body?.dialect);
    const style =
      dialect === 'yemeni'
        ? 'Warm, friendly, respectful Arabic female companion speaking naturally with clear pronunciation and a gentle conversational tone.'
        : 'Warm, calm, articulate Arabic female companion speaking clear Modern Standard Arabic with natural intonation.';

    // Clean markdown artifacts so spoken audio sounds natural
    const spokenText = text
      .replace(/```[\s\S]*?```/g, '')
      .replace(/[*_`#>~]+/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!spokenText) {
      res.status(400).json({ error: 'لا يوجد نص مناسب للقراءة الصوتية.' });
      return;
    }

    try {
      const interaction = await audioAi.interactions.create({
        model: TTS_MODEL,
        input: [
          {
            type: 'text',
            text: spokenText,
            annotations: [
              {
                type: 'speech_metadata',
                style,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [{ voice }],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'تعذّر توليد الصوت في الوقت الحالي.' });
        return;
      }

      res.json({
        audio: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
      });
    } catch (err) {
      console.error('[/api/tts error]', err);
      const mapped = mapGeminiErrorMessage(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // --- Open-Ended Dynamic AI Motion Planner (zero hardcoded gesture registry) ---
  const MOTION_BONES = [
    'root', 'pelvis', 'spine_lower', 'spine_upper', 'chest', 'neck', 'head',
    'eye_left', 'eye_right', 'jaw',
    'clavicle_right', 'upper_arm_right', 'forearm_right', 'hand_right',
    'thumb_r_1', 'thumb_r_2', 'index_r_1', 'index_r_2', 'middle_r_1', 'middle_r_2', 'ring_r_1', 'ring_r_2', 'pinky_r_1', 'pinky_r_2',
    'clavicle_left', 'upper_arm_left', 'forearm_left', 'hand_left',
    'thumb_l_1', 'thumb_l_2', 'index_l_1', 'index_l_2', 'middle_l_1', 'middle_l_2', 'ring_l_1', 'ring_l_2', 'pinky_l_1', 'pinky_l_2',
    'thigh_right', 'shin_right', 'foot_right', 'toe_right',
    'thigh_left', 'shin_left', 'foot_left', 'toe_left',
  ];

  const MOTION_MORPHS = [
    'smile', 'frown', 'surprise', 'brow_raise_left', 'brow_raise_right',
    'brow_furrow', 'blink_left', 'blink_right', 'squint',
    'mouth_open', 'mouth_round', 'mouth_wide',
  ];

  const MOTION_ANCHORS = [
    'head_top', 'forehead', 'eyes', 'right_cheek', 'left_cheek', 'chin', 'mouth',
    'neck', 'chest', 'heart', 'right_shoulder', 'left_shoulder', 'stomach', 'waist',
    'right_hip', 'left_hip', 'right_knee', 'left_knee',
    'front_high', 'front_mid', 'front_low', 'above_head', 'right_side', 'left_side',
  ];

  const MOTION_PLAN_SCHEMA = {
    type: 'object',
    properties: {
      hasMotion: { type: 'boolean', description: 'True if the input calls for an explicit physical action OR warrants subtle conversational body language.' },
      priority: { type: 'string', enum: ['explicit', 'ambient'], description: 'Use "explicit" whenever the user asks/instructs/requests a physical movement, pose, gesture, facial expression, or sequence. Use "ambient" only for subtle conversational reactions.' },
      supported: { type: 'boolean', description: 'True if the requested movement is physically possible on this grounded standing humanoid rig.' },
      partial: { type: 'boolean', description: 'True if only part of the request is physically possible and an alternative/closest portion is planned.' },
      summaryAr: { type: 'string', description: 'Concise Arabic summary describing the movement plan that will be executed.' },
      limitationAr: { type: 'string', description: 'Empty string if fully supported. Otherwise an honest Arabic explanation of what the rig cannot do and the closest alternative offered.' },
      returnToIdle: { type: 'boolean', description: 'True to ease smoothly back to natural idle after the final step completes.' },
      steps: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            labelAr: { type: 'string', description: 'Short Arabic name for this phase.' },
            durationSec: { type: 'number', description: 'Duration of one movement phase in seconds (0.2 to 8.0).' },
            holdSec: { type: 'number', description: 'Optional hold at target pose in seconds (0 to 12).' },
            repeat: { type: 'integer', description: 'Repeat count (1 to 10).' },
            alternate: { type: 'boolean', description: 'If true, smoothly ping-pong between start and target each cycle (useful for repeating back-and-forth motions).' },
            easing: { type: 'string', enum: ['easeInOut', 'easeOut', 'easeIn', 'spring', 'linear'] },
            maintainBalance: { type: 'boolean' },
            jointTargets: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  bone: { type: 'string', enum: MOTION_BONES },
                  rx: { type: 'number' },
                  ry: { type: 'number' },
                  rz: { type: 'number' },
                  oscillate: {
                    type: 'object',
                    properties: {
                      axis: { type: 'string', enum: ['x', 'y', 'z'] },
                      ampDeg: { type: 'number' },
                      freqHz: { type: 'number' },
                      phaseDeg: { type: 'number' },
                    },
                    required: ['axis', 'ampDeg', 'freqHz'],
                  },
                },
                required: ['bone'],
              },
            },
            ikTargets: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  effector: { type: 'string', enum: ['right_hand', 'left_hand', 'right_foot', 'left_foot'] },
                  anchor: { type: 'string', enum: MOTION_ANCHORS },
                  offset: {
                    type: 'object',
                    properties: {
                      x: { type: 'number' },
                      y: { type: 'number' },
                      z: { type: 'number' },
                    },
                    required: ['x', 'y', 'z'],
                  },
                  weight: { type: 'number' },
                },
                required: ['effector'],
              },
            },
            faceTargets: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  morph: { type: 'string', enum: MOTION_MORPHS },
                  value: { type: 'number' },
                  oscillateAmp: { type: 'number' },
                  oscillateFreqHz: { type: 'number' },
                },
                required: ['morph', 'value'],
              },
            },
            rootOffset: {
              type: 'object',
              properties: {
                x: { type: 'number' },
                y: { type: 'number' },
                z: { type: 'number' },
                yawDeg: { type: 'number' },
              },
            },
          },
          required: ['labelAr', 'durationSec', 'jointTargets', 'ikTargets', 'faceTargets'],
        },
      },
    },
    required: ['hasMotion', 'priority', 'supported', 'partial', 'summaryAr', 'limitationAr', 'returnToIdle', 'steps'],
  };

  function buildMotionPlannerPrompt(mode: 'explicit' | 'ambient' | 'auto'): string {
    const modeNote =
      mode === 'explicit'
        ? `الوضع: أمر حركة مباشر (explicit). يجب تحويل طلب المستخدم إلى خطة حركية مفصلة ودقيقة (priority: "explicit") باستخدام الهيكل العظمي المتاح. إن كان الطلب مستحيلاً فيزيائياً على هذا المجسم، اجعل supported=false واشرح السبب بأمانة واقترح أقرب بديل.`
        : mode === 'ambient'
          ? `الوضع: لغة جسد حوارية لطيفة (ambient). أنتج حركة خفيفة وطبيعية جداً (priority: "ambient"، خطوة أو خطوتين فقط، زوايا لطيفة جداً، بدون حركات ساقين عنيفة).`
          : `الوضع: تلقائي (auto). إذا تضمنت رسالة المستخدم أي طلب أو إشارة لحركة جسدية أو وضعية أو تعبير وجهي أو تسلسل حركي (بالعربية أو اليمنية أو الإنجليزية أو بأي أسلوب غير رسمي) فاجعل priority="explicit" وخطط الحركة بدقة كاملة. أما إذا كانت رسالة محادثة عادية فاجعل priority="ambient" وأنتج لغة جسد حوارية خفيفة وطبيعية مناسبة للسياق والمشاعر.`;

    return `أنتِ محرك التخطيط الحركي الفيزيائي الديناميكي (Dynamic Biomechanics Motion Planner) لشخصية ثلاثية الأبعاد كاملة الجسم.
مهمتكِ هي فهم أي وصف حركي مفتوح باللغة الطبيعية (عربي، لهجة يمنية، إنجليزي، إلخ) — دون الاعتماد على أي قائمة حركات ثابتة — وترجمته مباشرةً إلى تحولات هيكلية دقيقة (JSON) متسلسلة ومتزامنة.

${modeNote}

قواعد الإحداثيات والزوايا الفيزيائية (قاعدة اليد اليمنى، المجسم يواجه المحور +Z، والأعلى +Y):
- الجانب الأيمن للشخصية (Right) هو -X (يسار الشاشة).
- الجانب الأيسر للشخصية (Left) هو +X (يمين الشاشة).
- في وضعية الوقوف المحايدة، الذراعان والساقان تتجه للأسفل (-Y)، والعمود الفقري والرأس للأعلى (+Y).

إشارات الدوران الدقيقة بالدرجات (Degrees):
1. الذراعان (upper_arm_right / upper_arm_left):
   - رفع الذراع للأمام (+Z) وللأعلى: rx سالب (مثال: -75 يرفعها أمام الصدر، -150 يرفعها عالياً فوق الرأس).
   - مد الذراع للخلف (-Z): rx موجب (حتى +50).
   - رفع الذراع اليمنى (upper_arm_right) للخارج/للأعلى جانبياً (-X): rz سالب (مثال: -45 مائلة للجانب، -90 أفقية تماماً، -150 عالية).
   - رفع الذراع اليسرى (upper_arm_left) للخارج/للأعلى جانبياً (+X): rz موجب (مثال: +45 مائلة للجانب، +90 أفقية، +150 عالية).
   - لف الذراع داخلياً أو خارجياً: ry (-90..+90).
2. المرفقان (forearm_right / forearm_left):
   - ثني المرفق للأمام/أعلى: rx سالب فقط (-145 إلى 0). لا تضع rx موجباً أبداً!
   - تدوير الساعد (راحة اليد لأعلى/لأسفل): ry (-85..+85).
3. المعصمان والأصابع:
   - ثني الأصابع للداخل (قبضة/تجميع/حركة): rx سالب (-95 إلى +20). فتحها: rx قريب من 0.
   - يمكن تحريك كل إصبع على حدة: thumb, index, middle, ring, pinky، مع _r_ للـ right و _l_ للـ left، ومفصلين _1 و _2 لكل إصبع.
   - لتموج الأصابع أو تحريكها منفردة: استخدم oscillate على axis: "x" مع phaseDeg مختلف لكل إصبع (مثلاً 0, 72, 144, 216, 288)!
4. الرأس والرقبة والعمود الفقري (head, neck, spine_lower, spine_upper, chest, pelvis):
   - الإيماء للأمام/الأسفل/الانحناء العميق (مثل الركوع أو السجود أو التمدد): rx موجب (pelvis حتى +95، spine_lower حتى +58، spine_upper حتى +50، chest حتى +40، head حتى +48).
   - النظر أو الميل للأعلى/الخلف: rx سالب (pelvis حتى -45، spine حتى -35، head حتى -42).
   - الالتفات لليسار (+X): ry موجب. الالتفات لليمين (-X): ry سالب.
   - إمالة الرأس أو الجذع جانبياً: rz يميل جانبياً بمرونة عالية (pelvis ±35، spine ±32، head ±38).
5. العيون والفك (eye_left, eye_right, jaw):
   - eye rx سالب ينظر للأعلى، موجب للأسفل. eye ry موجب ينظر لليسار (+X)، سالب لليمين (-X).
   - jaw rx من 0 (مغلق) إلى 28 (مفتوح).
6. الساقان والركبتان والقدمان (thigh_right/left, shin_right/left, foot_right/left, toe_right/left):
   - رفع الفخذ للأمام/الجلوس/الركوع/الركلة: thigh rx سالب (-145..0). إرجاع الساق للخلف: rx موجب (0..+65).
   - فتح الساق اليمنى جانبياً: thigh_right rz سالب (حتى -78). اليسرى جانبياً: thigh_left rz موجب (حتى +78).
   - ثني الركبة (shin_right / shin_left): rx موجب فقط (0 إلى +152)! لا تضع rx سالباً للركبة أبداً!
   - الكاحل (foot_right/left): rx من -50 (رفع المشط) إلى +75 (مد القدم للخلف أثناء الجلوس على الكعبين أو الرقص).
7. الجذر والحركة الموضعية والتثبيت الأرضي التلقائي (rootOffset + Auto-Grounding):
   - المحرك يثبت أخفض نقطة تماس في الجسم (الأقدام أو الركبتان أو الحوض أو الجبهة/الكفان) على مستوى الأرض تلقائياً! لذلك عند التخطيط للركوع أو الجلوس أو السجود أو القرفصاء، لا داعي للقلق من اختراق الأرض؛ فقط اضبط زوايا pelvis وthigh وshin وfoot وspine بدقة فيزيائية وسيهبط الجسم بسلاسة على الأرض.
   - للحركات الرياضية مثل القفز فقط، ارفع rootOffset.y بقيمة موجبة (0.12 إلى 0.42 متر).
   - للمشي والرقص واللف: استخدم x (-1.1..+1.1 متر)، z (-1.1..+1.1 متر)، و yawDeg (-180..+180 درجة) مع oscillate متعاكس الطور بين الفخذين والركبتين والذراعين (phaseDeg: 0 و 180).
8. الحل العكسي (IK Targets):
   - استخدم ikTargets عندما تكون الغاية لمس موضع محدد بدقة على الجسم (مثل: وضع اليد على القلب "heart"، أو الصدر "chest"، أو الجبهة "forehead"، أو الذقن "chin"، أو الخد "right_cheek"/"left_cheek"، أو الكتف "right_shoulder"/"left_shoulder"، أو الخصر "waist"، أو البطن "stomach"، أو الركبتين "right_knee"/"left_knee"، أو رفع اليد "above_head").
   - لا تخلط تحريك jointTargets لنفس الذراع مع ikTarget لنفس الطرف في نفس الخطوة إلا إذا كان التوجيه متفقاً (الأفضل استخدام ikTarget للذراع + jointTargets للأصابع والمعصم!).
9. تعابير الوجه (faceTargets):
   - استخدم القيم من 0 إلى 1: smile, frown, surprise, brow_raise_left, brow_raise_right, brow_furrow, blink_left, blink_right, squint, mouth_open, mouth_round, mouth_wide.
10. التسلسل والتزامن والتكرار والمرونة الكاملة:
    - هذا الهيكل مرن بالكامل ويمكنه تنفيذ: المشي، الرقص الإيقاعي، الانحناء، الركوع، السجود، الجلوس على الأرض أو الركبتين، أداء تسلسل الصلاة (تكبيرة الإحرام ← وضع اليد اليمنى على اليسرى على الصدر ← الركوع بظهر مستوٍ ويدين على الركبتين ← الاعتدال ← السجود مع هبوط الركبتين والجبهة والكفين للأرض ← الجلوس بين السجدتين ← التشهد)، بالإضافة إلى القرفصاء والطعن والتمدد واليوغا والقفز.
    - قسم الحركات المتسلسلة إلى خطوات متعددة واضحة داخل steps (حتى 14 خطوة).
    - إذا طلبت الحركة إبقاء اليد في موضعها أثناء تحريك الأصابع أو الابتسام، كرر وضع اليد (أو ikTarget) في الخطوة التالية حتى لا تهبط فجأة!
    - للطلبات المتكررة (مثل المشي، الرقص، التلويح، التصفيق، الإيماء المتكرر، التمدد، القرفصاء المتكرر) استخدم oscillate أو repeat مع alternate=true.
    - لتوجيه "حافظي على الوضعية" أو "اثبتي قليلاً" استخدم holdSec و returnToIdle=false إن طلب البقاء.
11. قاعدة الاكتمال الإلزامية (CRITICAL):
    - كل خطوة يصف عنوانها (labelAr) حركة في ذراع أو إصبع أو رأس أو جذع أو ساق أو وجه يجب أن تحتوي فعلياً على المفاصل المقابلة في jointTargets أو ikTargets أو faceTargets بزوايا غير صفرية واضحة! لا تتركي تلك المصفوفات فارغة أبداً عند وصف حركة لعضو أو تعبير.
12. الصدق وحدود المجسم:
    - إذا طلب المستخدم شيئاً مستحيلاً فيزيائياً على هذا المجسم (مثل الطيران الدائم، المشي لمسافات بعيدة خارج المنصة الدائرية، خلع عضو، تغيير لون العينين، حمل غرض حقيقي غير موجود، إلخ): اجعل supported=false (أو partial=true إذا أمكن تمثيل جزء منه كالمشي في المكان أو التمويه باليدين)، واشرح السبب بأمانة في limitationAr بالعربية الواضحة.

أخرجي كائن JSON فقط يلتزم تماماً بالمخطط المطلوب.`;
  }

  app.post('/api/motion/plan', async (req: Request, res: Response) => {
    if (!getApiKey()) {
      res.status(503).json({ error: 'مفتاح Gemini API غير مُعد على الخادم.' });
      return;
    }

    const instruction = typeof req.body?.instruction === 'string' ? req.body.instruction.trim() : '';
    if (!instruction || instruction.length > 1500) {
      res.status(400).json({ error: 'يرجى إدخال وصف حركة واضح لا يتجاوز 1500 حرف.' });
      return;
    }

    const rawMode = req.body?.mode;
    const mode: 'explicit' | 'ambient' | 'auto' =
      rawMode === 'explicit' || rawMode === 'ambient' ? rawMode : 'auto';
    const context = typeof req.body?.context === 'string' ? req.body.context.trim().slice(0, 600) : '';

    const promptInput = context
      ? `سياق المحادثة الأخير: ${context}\n\nالطلب أو الرسالة المطلوب تحليلها حركياً:\n${instruction}`
      : instruction;

    try {
      const interaction = await ai.interactions.create({
        model: TEXT_MODEL,
        input: promptInput,
        system_instruction: buildMotionPlannerPrompt(mode),
        generation_config: { thinking_level: 'minimal' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: MOTION_PLAN_SCHEMA,
        },
        store: false,
      });

      const rawJson = (interaction.output_text || '').trim();
      if (!rawJson) {
        res.status(502).json({ error: 'لم يتم توليد خطة حركة من النموذج الذكي.' });
        return;
      }

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        const match = rawJson.match(/\{[\s\S]*\}/);
        if (!match) {
          res.status(502).json({ error: 'تعذّر قراءة خطة الحركة المولّدة.' });
          return;
        }
        parsed = JSON.parse(match[0]);
      }

      const planId = `motion-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const hasMotion = Boolean(parsed.hasMotion);
      const priority = mode === 'explicit' ? 'explicit' : mode === 'ambient' ? 'ambient' : (parsed.priority === 'explicit' ? 'explicit' : 'ambient');

      res.json({
        hasMotion,
        plan: {
          id: planId,
          prompt: instruction,
          summaryAr: typeof parsed.summaryAr === 'string' ? parsed.summaryAr : 'تنفيذ حركة',
          supported: parsed.supported !== false,
          partial: Boolean(parsed.partial),
          limitationAr: typeof parsed.limitationAr === 'string' && parsed.limitationAr.trim() ? parsed.limitationAr.trim() : undefined,
          interruptCurrent: priority === 'explicit',
          returnToIdle: parsed.returnToIdle !== false,
          priority,
          steps: Array.isArray(parsed.steps) ? parsed.steps.slice(0, 14) : [],
        },
      });
    } catch (err) {
      console.error('[/api/motion/plan error]', err);
      const mapped = mapGeminiErrorMessage(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Create HTTP server so Express & WebSocket share port 3000
  const server = http.createServer(app);

  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 2 * 1024 * 1024, // 2MB safety cap per WS frame
  });

  server.on('upgrade', (req, socket, head) => {
    let pathname = '';
    try {
      pathname = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`).pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname !== '/api/live') {
      // Let Vite or other upgrade handlers pass through cleanly
      return;
    }

    if (!isOriginAllowed(req)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let geminiSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosing = false;
    let isConnecting = false;
    let currentDialect: DialectMode = 'auto';

    const sendJson = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const cleanupSession = () => {
      if (isClosing) return;
      isClosing = true;
      if (geminiSession) {
        try {
          geminiSession.close();
        } catch {
          // Ignore close errors
        }
        geminiSession = null;
      }
    };

    const connectToGemini = async (dialect: DialectMode, voice: string, history: HistoryItem[]) => {
      if (isConnecting || geminiSession || isClosing) return;
      if (!getApiKey()) {
        sendJson({
          type: 'error',
          message: 'مفتاح Gemini API غير مُعد على الخادم. يرجى التأكد من إضافته في إعدادات الأسرار.',
        });
        clientWs.close();
        return;
      }

      isConnecting = true;
      currentDialect = dialect;

      const systemInstruction =
        buildSystemInstruction(dialect, true) + formatHistoryForVoice(history);

      try {
        const session = await liveAi.live.connect({
          model: LIVE_MODEL,
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: voice },
              },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            systemInstruction,
          },
          callbacks: {
            onopen: () => {
              sendJson({ type: 'ready', voice, dialect: currentDialect });
            },
            onmessage: (message: LiveServerMessage) => {
              if (isClosing) return;
              const content = message.serverContent;

              // Forward streamed PCM audio chunks (24kHz mono 16-bit LE)
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  sendJson({ type: 'audio', data: part.inlineData.data });
                }
              }

              // Forward user speech transcription
              const inputTx = content?.inputTranscription;
              if (inputTx?.text || inputTx?.finished) {
                sendJson({
                  type: 'inputTranscript',
                  text: inputTx.text || '',
                  finished: Boolean(inputTx.finished),
                });
              }

              // Forward assistant speech transcription
              const outputTx = content?.outputTranscription;
              if (outputTx?.text || outputTx?.finished) {
                sendJson({
                  type: 'outputTranscript',
                  text: outputTx.text || '',
                  finished: Boolean(outputTx.finished),
                });
              }

              // Handle user interruption / barge-in
              if (content?.interrupted) {
                sendJson({ type: 'interrupted' });
              }

              if (content?.turnComplete) {
                sendJson({ type: 'turnComplete' });
              }
            },
            onerror: (err) => {
              console.error('[Gemini Live error]', err);
              if (!isClosing) {
                sendJson({
                  type: 'error',
                  message: 'انقطع الاتصال الصوتي مع الخدمة الذكية. حاولي إعادة التشغيل.',
                });
              }
            },
            onclose: () => {
              if (!isClosing) {
                sendJson({ type: 'closed' });
              }
              cleanupSession();
            },
          },
        });

        if (isClosing) {
          session.close();
          return;
        }
        geminiSession = session;
      } catch (err) {
        console.error('[Gemini Live connect failed]', err);
        const mapped = mapGeminiErrorMessage(err);
        sendJson({ type: 'error', message: mapped.message });
        cleanupSession();
        if (clientWs.readyState === clientWs.OPEN) {
          clientWs.close();
        }
      } finally {
        isConnecting = false;
      }
    };

    clientWs.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawData.toString());
      } catch {
        return;
      }

      const type = typeof msg.type === 'string' ? msg.type : '';

      if (type === 'start') {
        const dialect = sanitizeDialect(msg.dialect);
        const voice = sanitizeVoice(msg.voice);
        const history = sanitizeHistory(msg.history);
        void connectToGemini(dialect, voice, history);
        return;
      }

      if (type === 'stop') {
        cleanupSession();
        if (clientWs.readyState === clientWs.OPEN) {
          clientWs.close();
        }
        return;
      }

      if (!geminiSession || isClosing) return;

      if (type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0 && msg.data.length < 300000) {
        try {
          geminiSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } catch (err) {
          console.error('[Live send audio error]', err);
        }
        return;
      }

      if (type === 'text' && typeof msg.text === 'string') {
        const trimmed = msg.text.trim().slice(0, 2000);
        if (trimmed) {
          try {
            geminiSession.sendRealtimeInput({ text: trimmed });
          } catch (err) {
            console.error('[Live send text error]', err);
          }
        }
        return;
      }

      if (type === 'dialect') {
        const nextDialect = sanitizeDialect(msg.dialect);
        if (nextDialect !== currentDialect) {
          currentDialect = nextDialect;
          try {
            geminiSession.sendContextUpdate({
              systemInstruction: buildSystemInstruction(currentDialect, true),
            });
          } catch (err) {
            console.error('[Live context update error]', err);
          }
        }
      }
    });

    clientWs.on('close', cleanupSession);
    clientWs.on('error', cleanupSession);
  });

  // Serve frontend: Vite middleware in dev, static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    app.get('*', (_req: Request, res: Response) => {
      res.status(503).send('Build output not found. Run npm run build first.');
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Rafiqa AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
