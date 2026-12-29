import { forwardRef, useState, type FormEvent } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Hand,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AvatarRendererProps, DialectMode, VoiceConnectionState } from '../types';
import type { MotionPlan } from '../motion/types';
import { Rafiqa3DViewport, type Rafiqa3DHandle } from './Rafiqa3DViewport';

interface AvatarStageProps extends AvatarRendererProps {
  dialect: DialectMode;
  autoSpeak: boolean;
  isTtsSpeaking: boolean;
  ttsLevel: number;
  isPlanningMotion: boolean;
  lastMotionPlan: MotionPlan | null;
  motionError: string | null;
  onExecuteMotionInstruction: (instruction: string) => void;
  onClearMotionError: () => void;
  onStartVoice: () => void;
  onStopVoice: () => void;
  onToggleMute: () => void;
  onInterrupt: () => void;
  onDialectChange: (mode: DialectMode) => void;
  onToggleAutoSpeak: () => void;
  onClearError: () => void;
}

const STATUS_LABELS: Record<VoiceConnectionState, string> = {
  idle: 'جاهزة للحديث والحركة',
  connecting: 'جارٍ الاتصال الصوتي...',
  listening: 'أستمع إليك الآن...',
  thinking: 'أفكر في رد مناسب...',
  speaking: 'رفيقتي تتحدث...',
  error: 'تعذّر الاتصال الصوتي',
};

const DIALECT_OPTIONS: { id: DialectMode; label: string }[] = [
  { id: 'auto', label: 'تلقائي' },
  { id: 'msa', label: 'فصحى' },
  { id: 'yemeni', label: 'يمني' },
];

export const AvatarStage = forwardRef<Rafiqa3DHandle, AvatarStageProps>(function AvatarStage(
  {
    portraitUrl,
    state,
    isMuted,
    inputLevel,
    outputLevel,
    outputLevelRef,
    liveUserTranscript,
    liveAssistantTranscript,
    errorMessage,
    dialect,
    autoSpeak,
    isTtsSpeaking,
    ttsLevel,
    isPlanningMotion,
    lastMotionPlan,
    motionError,
    onExecuteMotionInstruction,
    onClearMotionError,
    onStartVoice,
    onStopVoice,
    onToggleMute,
    onInterrupt,
    onDialectChange,
    onToggleAutoSpeak,
    onClearError,
  },
  avatar3DRef
) {
  const [viewMode, setViewMode] = useState<'3d' | 'portrait'>('3d');
  const [imageError, setImageError] = useState(false);
  const [motionInput, setMotionInput] = useState('');
  const [showPlanInspector, setShowPlanInspector] = useState(false);

  const isLiveActive =
    state === 'connecting' ||
    state === 'listening' ||
    state === 'thinking' ||
    state === 'speaking';

  const effectiveSpeaking = state === 'speaking' || isTtsSpeaking;
  const speechEnergy = isTtsSpeaking ? ttsLevel : outputLevel;
  const activeEnergy = effectiveSpeaking
    ? Math.max(0.18, speechEnergy)
    : state === 'listening' && !isMuted
      ? inputLevel
      : 0;

  const statusText =
    isTtsSpeaking && state === 'idle' ? 'رفيقتي تقرأ الرد...' : STATUS_LABELS[state];
  const captionText = liveAssistantTranscript || liveUserTranscript;
  const isCaptionUser = !liveAssistantTranscript && Boolean(liveUserTranscript);

  const handleMotionSubmit = (e: FormEvent) => {
    e.preventDefault();
    const text = motionInput.trim();
    if (!text || isPlanningMotion) return;
    if (viewMode !== '3d') {
      setViewMode('3d');
    }
    onExecuteMotionInstruction(text);
    setMotionInput('');
  };

  return (
    <section
      aria-label="منصة الرفيقة ثلاثية الأبعاد والصوتية"
      className="relative flex flex-col items-center justify-between h-full w-full px-4 py-3 lg:px-6 lg:py-4 overflow-y-auto"
    >
      {/* Top toolbar row: View mode switch + Dialect switch */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 w-full mb-2.5">
        <div
          role="group"
          aria-label="طريقة العرض"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#141122] border border-violet-300/12"
        >
          <button
            type="button"
            onClick={() => setViewMode('3d')}
            className={`min-h-[32px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === '3d' ? 'bg-violet-600 text-white' : 'text-[#b7b1cb] hover:text-white'
            }`}
          >
            مجسم 3D
          </button>
          <button
            type="button"
            onClick={() => setViewMode('portrait')}
            className={`min-h-[32px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'portrait' ? 'bg-violet-600 text-white' : 'text-[#b7b1cb] hover:text-white'
            }`}
          >
            صورة
          </button>
        </div>

        <div
          role="group"
          aria-label="اختيار اللهجة"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#141122] border border-violet-300/12"
        >
          {DIALECT_OPTIONS.map((opt) => {
            const active = dialect === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onDialectChange(opt.id)}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active ? 'bg-violet-600 text-white' : 'text-[#b7b1cb] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Avatar Viewport Area */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center w-full min-h-[290px]">
        {viewMode === '3d' ? (
          <div className="w-full h-full min-h-[300px] max-h-[560px]">
            <Rafiqa3DViewport
              ref={avatar3DRef}
              isSpeaking={effectiveSpeaking}
              isListening={state === 'listening' && !isMuted}
              speechLevel={speechEnergy}
              speechLevelRef={isTtsSpeaking ? undefined : outputLevelRef}
            />
          </div>
        ) : (
          <div className="relative flex items-center justify-center w-full max-w-[330px] aspect-[3/4] max-h-[460px]">
            <div
              className={`relative w-full h-full rounded-[28px] overflow-hidden bg-[#110f1d] border transition-colors duration-300 shadow-2xl shadow-black/55 ${
                effectiveSpeaking
                  ? 'border-violet-400/60'
                  : state === 'listening'
                    ? 'border-violet-300/40'
                    : 'border-violet-300/15'
              }`}
            >
              {!imageError ? (
                <img
                  src={portraitUrl}
                  alt="رفيقتي — صورة الرفيقة الافتراضية"
                  referrerPolicy="no-referrer"
                  onError={() => setImageError(true)}
                  className="w-full h-full object-cover object-top select-none"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-b from-[#1a1530] to-[#0c0a16] px-6 text-center">
                  <div className="w-24 h-24 rounded-full bg-violet-500/20 border border-violet-400/30 flex items-center justify-center mb-4">
                    <span className="font-display text-4xl font-semibold text-violet-200">ر</span>
                  </div>
                  <p className="font-display text-lg font-medium text-white">رفيقتي</p>
                </div>
              )}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-[#09080f]/95 via-[#09080f]/55 to-transparent pointer-events-none"
              />
            </div>
          </div>
        )}

        {/* Live caption line (shown cleanly below stage during voice interactions) */}
        {captionText && (
          <p
            className={`mt-2 text-xs leading-relaxed line-clamp-2 text-center max-w-[95%] ${
              isCaptionUser ? 'text-[#b7b1cb]' : 'text-violet-200 font-medium'
            }`}
          >
            {isCaptionUser ? `«${captionText}»` : captionText}
          </p>
        )}

        {/* Audio status line (quiet unboxed text, waveform bars when active) */}
        <div className="mt-2 flex items-center justify-center gap-2.5 text-xs text-[#b7b1cb]">
          {(isLiveActive || isTtsSpeaking) && (
            <div aria-hidden="true" className="flex items-center gap-0.5 h-3.5">
              {[0.55, 0.9, 1, 0.7].map((mul, idx) => (
                <span
                  key={idx}
                  className="w-1 rounded-full bg-violet-400 origin-center transition-transform duration-100"
                  style={{
                    height: '14px',
                    transform: `scaleY(${Math.max(0.22, Math.min(1, (0.2 + activeEnergy) * mul))})`,
                  }}
                />
              ))}
            </div>
          )}
          <span>{isMuted && state === 'listening' ? 'الميكروفون مكتوم' : statusText}</span>
        </div>

        {/* Open-Ended Natural Language Motion Bar (no fixed gesture menu!) */}
        <div className="mt-3 w-full max-w-[560px]">
          <form
            onSubmit={handleMotionSubmit}
            className="flex items-center gap-2 bg-[#141122] border border-violet-300/18 focus-within:border-violet-400/55 rounded-xl px-3 py-1.5 transition-colors"
          >
            <input
              type="text"
              value={motionInput}
              onChange={(e) => setMotionInput(e.target.value)}
              disabled={isPlanningMotion}
              placeholder="اطلبي أي حركة: المشي، الرقص، الركوع، الجلوس، الصلاة، الرياضة..."
              aria-label="أمر حركة باللغة الطبيعية للمجسم ثلاثي الأبعاد"
              className="flex-1 min-w-0 bg-transparent text-xs text-white placeholder-[#7f7896] focus:outline-none py-1.5"
            />
            <button
              type="submit"
              disabled={!motionInput.trim() || isPlanningMotion}
              aria-label="تنفيذ الحركة"
              className="min-h-[34px] px-3 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:bg-[#231e38] disabled:text-[#6e6685] text-white text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              {isPlanningMotion ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>تخطيط</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5 -scale-x-100" />
                  <span>نفّذ</span>
                </>
              )}
            </button>
          </form>

          {/* Motion error alert */}
          {motionError && (
            <div
              role="alert"
              className="mt-2 rounded-lg bg-rose-950/55 border border-rose-400/30 px-3 py-2 text-[11px] text-rose-100 flex items-center justify-between gap-2"
            >
              <span>{motionError}</span>
              <button
                type="button"
                onClick={onClearMotionError}
                className="underline underline-offset-2 whitespace-nowrap cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          )}

          {/* Collapsible Dynamic Motion Plan JSON Inspector */}
          {lastMotionPlan && (
            <div className="mt-1.5">
              <button
                type="button"
                onClick={() => setShowPlanInspector((v) => !v)}
                className="w-full flex items-center justify-between px-1 text-[11px] text-[#8f88a8] hover:text-violet-200 transition-colors cursor-pointer"
              >
                <span className="truncate">
                  آخر خطة حركة: {lastMotionPlan.summaryAr} ({lastMotionPlan.steps.length} خطوة)
                </span>
                {showPlanInspector ? (
                  <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                )}
              </button>
              {showPlanInspector && (
                <pre
                  dir="ltr"
                  className="mt-1.5 max-h-36 overflow-auto rounded-xl bg-[#0d0a18] border border-violet-300/12 p-2.5 text-[10px] leading-relaxed text-violet-100/90 text-left font-mono"
                >
                  {JSON.stringify(
                    {
                      supported: lastMotionPlan.supported,
                      priority: lastMotionPlan.priority,
                      limitationAr: lastMotionPlan.limitationAr,
                      steps: lastMotionPlan.steps.map((s) => ({
                        labelAr: s.labelAr,
                        durationSec: s.durationSec,
                        repeat: s.repeat,
                        holdSec: s.holdSec,
                        joints: s.jointTargets?.length || 0,
                        ik: s.ikTargets?.length || 0,
                        face: s.faceTargets?.length || 0,
                      })),
                    },
                    null,
                    2
                  )}
                </pre>
              )}
            </div>
          )}
        </div>

        {/* Voice error banner */}
        {errorMessage && (
          <div
            role="alert"
            className="mt-2.5 w-full max-w-[560px] rounded-xl bg-rose-950/55 border border-rose-400/30 px-4 py-2.5 text-xs text-rose-100 flex items-start justify-between gap-3"
          >
            <p className="leading-relaxed">{errorMessage}</p>
            <button
              type="button"
              onClick={onClearError}
              className="text-rose-200 hover:text-white whitespace-nowrap shrink-0 underline underline-offset-2 cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        )}
      </div>

      {/* Primary Voice Controls Deck */}
      <div className="relative z-10 w-full mt-3 pt-2 border-t border-violet-300/10 flex flex-col items-center gap-2">
        <div className="flex items-center justify-center gap-3.5">
          <button
            type="button"
            onClick={onToggleMute}
            disabled={!isLiveActive}
            aria-label={isMuted ? 'إلغاء كتم الميكروفون' : 'كتم الميكروفون'}
            title={isMuted ? 'إلغاء الكتم' : 'كتم الميكروفون'}
            className={`min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center border transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
              isMuted
                ? 'bg-rose-500/20 border-rose-400/40 text-rose-200 hover:bg-rose-500/30'
                : 'bg-[#171426] border-violet-300/18 text-[#c9c3de] hover:text-white hover:border-violet-300/35'
            }`}
          >
            {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          {!isLiveActive ? (
            <button
              type="button"
              onClick={onStartVoice}
              aria-label="بدء المحادثة الصوتية الحية"
              className="h-[52px] px-6 rounded-full bg-violet-600 hover:bg-violet-500 active:scale-[0.98] text-white font-medium text-sm flex items-center gap-2 shadow-lg shadow-violet-900/45 transition-all whitespace-nowrap cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              <span>ابدأ المحادثة</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStopVoice}
              aria-label="إنهاء المحادثة الصوتية"
              className="h-[52px] px-6 rounded-full bg-rose-600 hover:bg-rose-500 active:scale-[0.98] text-white font-medium text-sm flex items-center gap-2 shadow-lg shadow-rose-950/50 transition-all whitespace-nowrap cursor-pointer"
            >
              {state === 'connecting' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <PhoneOff className="w-4 h-4" />
              )}
              <span>{state === 'connecting' ? 'جارٍ الاتصال' : 'إنهاء'}</span>
            </button>
          )}

          {effectiveSpeaking ? (
            <button
              type="button"
              onClick={onInterrupt}
              aria-label="مقاطعة الرفيقة"
              title="مقاطعة الرد الصوتي"
              className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center bg-violet-500/25 border border-violet-300/45 text-violet-100 hover:bg-violet-500/35 transition-colors cursor-pointer"
            >
              <Hand className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleAutoSpeak}
              aria-label={autoSpeak ? 'إيقاف القراءة التلقائية للردود النصية' : 'تفعيل القراءة التلقائية للردود النصية'}
              title={autoSpeak ? 'القراءة التلقائية مفعّلة' : 'القراءة التلقائية متوقفة'}
              className={`min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
                autoSpeak
                  ? 'bg-violet-600/22 border-violet-400/40 text-violet-200 hover:bg-violet-600/32'
                  : 'bg-[#171426] border-violet-300/18 text-[#968fae] hover:text-white hover:border-violet-300/35'
              }`}
            >
              {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>
    </section>
  );
});
