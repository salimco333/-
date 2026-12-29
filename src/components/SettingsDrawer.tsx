import { Check, Volume2, X } from 'lucide-react';
import type { DialectMode, VoiceOption } from '../types';

interface SettingsDrawerProps {
  open: boolean;
  voices: VoiceOption[];
  selectedVoice: string;
  dialect: DialectMode;
  autoSpeak: boolean;
  onClose: () => void;
  onSelectVoice: (voiceId: string) => void;
  onSelectDialect: (mode: DialectMode) => void;
  onToggleAutoSpeak: () => void;
}

const DIALECT_CARDS: { id: DialectMode; title: string; subtitle: string }[] = [
  {
    id: 'auto',
    title: 'تبديل تلقائي',
    subtitle: 'تتكيّف رفيقتي مع لغتك، سواء كتبت أو تحدثت بالفصحى أو اليمني.',
  },
  {
    id: 'msa',
    title: 'العربية الفصحى',
    subtitle: 'أسلوب فصيح وسلس وواضح في الكتابة والنطق.',
  },
  {
    id: 'yemeni',
    title: 'اللهجة اليمنية',
    subtitle: 'تحاول رفيقتي التحدث باللهجة اليمنية المهذبة قدر الإمكان.',
  },
];

export function SettingsDrawer({
  open,
  voices,
  selectedVoice,
  dialect,
  autoSpeak,
  onClose,
  onSelectVoice,
  onSelectDialect,
  onToggleAutoSpeak,
}: SettingsDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="إعدادات الصوت واللهجة"
    >
      <button
        type="button"
        aria-label="إغلاق الإعدادات"
        onClick={onClose}
        className="absolute inset-0 bg-black/65 backdrop-blur-sm cursor-default"
      />

      <aside className="relative z-10 w-[86vw] max-w-[360px] h-full bg-[#110f1d] border-r border-violet-300/15 flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-violet-300/12">
          <h2 className="font-display text-base font-semibold text-white">إعدادات الصوت واللهجة</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[#b7b1cb] hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto chat-scroll p-5 space-y-7">
          {/* Voice Selection */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Volume2 className="w-4 h-4 text-violet-300" />
              <h3 className="text-sm font-medium text-white">نبرة الصوت</h3>
            </div>
            <div className="space-y-2">
              {voices.map((v) => {
                const active = selectedVoice === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onSelectVoice(v.id)}
                    className={`w-full text-right px-4 py-3 rounded-xl border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                      active
                        ? 'bg-violet-600/20 border-violet-400/45 text-white'
                        : 'bg-[#171426] border-violet-300/10 text-[#c9c3de] hover:border-violet-300/25'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{v.name}</p>
                      <p className="mt-0.5 text-[11px] text-[#8f88a8]">{v.description}</p>
                    </div>
                    {active && <Check className="w-4 h-4 text-violet-300 shrink-0" />}
                  </button>
                );
              })}
            </div>
            <p className="mt-2.5 text-[11px] leading-relaxed text-[#7f7896]">
              يُطبَّق تغيير الصوت في الردود الصوتية التالية وعند بدء محادثة صوتية حية جديدة.
            </p>
          </div>

          {/* Dialect Preference */}
          <div className="border-t border-violet-300/10 pt-6">
            <h3 className="text-sm font-medium text-white mb-3">أسلوب اللغة واللهجة</h3>
            <div className="space-y-2">
              {DIALECT_CARDS.map((card) => {
                const active = dialect === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => onSelectDialect(card.id)}
                    className={`w-full text-right px-4 py-3 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'bg-violet-600/20 border-violet-400/45 text-white'
                        : 'bg-[#171426] border-violet-300/10 text-[#c9c3de] hover:border-violet-300/25'
                    }`}
                  >
                    <p className="text-sm font-medium">{card.title}</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#8f88a8]">{card.subtitle}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Auto-speak Toggle */}
          <div className="border-t border-violet-300/10 pt-6">
            <button
              type="button"
              onClick={onToggleAutoSpeak}
              className="w-full flex items-center justify-between gap-4 py-1 text-right cursor-pointer"
            >
              <div>
                <p className="text-sm font-medium text-white">قراءة الردود النصية تلقائياً</p>
                <p className="mt-0.5 text-[11px] text-[#8f88a8]">
                  تشغيل الصوت تلقائياً بعد كل رد نصي من رفيقتي
                </p>
              </div>
              <span
                dir="ltr"
                aria-hidden="true"
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                  autoSpeak ? 'bg-violet-600 justify-end' : 'bg-[#2a2540] justify-start'
                }`}
              >
                <span className="inline-block h-5 w-5 rounded-full bg-white shadow" />
              </span>
            </button>
          </div>

          {/* Transparency Note */}
          <div className="border-t border-violet-300/10 pt-6 text-[11px] leading-relaxed text-[#8f88a8]">
            ملاحظة: تعطي رفيقتي الأولوية لوضوح النطق العربي الفصيح، وتحاول التجاوب باللهجة اليمنية عندما تتحدث بها. قد يميل النطق الصوتي أحياناً إلى الفصحى أو لهجة عربية عامة تبعاً لطبيعة الصوت المختار.
          </div>
        </div>
      </aside>
    </div>
  );
}
