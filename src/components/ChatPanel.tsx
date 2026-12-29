import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  Loader2,
  Send,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { AVATAR_IMAGE_PATH, type ChatMessage } from '../types';
import { formatTimeAr } from '../utils/audio';

interface ChatPanelProps {
  messages: ChatMessage[];
  isSending: boolean;
  playingMessageId: string | null;
  loadingTtsId: string | null;
  liveUserTranscript: string;
  liveAssistantTranscript: string;
  chatError: string | null;
  onSendMessage: (text: string) => void;
  onPlayMessage: (message: ChatMessage) => void;
  onStopTts: () => void;
  onClearConversation: () => void;
  onDismissError: () => void;
}

const STARTER_PROMPTS = [
  'كيف حالك اليوم يا رفيقتي؟',
  'إيش أخبارك؟ خلّينا ندردش شوي باليمني',
  'اقترحي عليّ فكرة لطيفة لأمضية هذا المساء',
  'أحتاج إلى ترتيب أفكاري ومناقشة مشروع جديد',
];

export function ChatPanel({
  messages,
  isSending,
  playingMessageId,
  loadingTtsId,
  liveUserTranscript,
  liveAssistantTranscript,
  chatError,
  onSendMessage,
  onPlayMessage,
  onStopTts,
  onClearConversation,
  onDismissError,
}: ChatPanelProps) {
  const [draft, setDraft] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isSending, liveUserTranscript, liveAssistantTranscript]);

  useEffect(() => {
    if (!confirmClear) return;
    const timer = window.setTimeout(() => setConfirmClear(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmClear]);

  const handleSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || isSending) return;
    onSendMessage(text);
    setDraft('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleTextareaChange = (value: string) => {
    setDraft(value);
    const el = textareaRef.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = `${Math.min(132, el.scrollHeight)}px`;
    }
  };

  return (
    <section
      aria-label="المحادثة النصية"
      className="flex flex-col h-full w-full bg-[#110f1d]/85 lg:border-r border-violet-300/12"
    >
      {/* Clean conversation panel header */}
      <div className="shrink-0 flex items-center justify-between px-5 py-3.5 border-b border-violet-300/12">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="font-display text-sm font-semibold text-white whitespace-nowrap">
            المحادثة
          </h2>
          {messages.length > 0 && (
            <span className="text-xs text-[#8f88a8] tabular-nums whitespace-nowrap">
              · {messages.length} رسالة
            </span>
          )}
        </div>

        {messages.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs text-[#b7b1cb] hover:text-rose-200 hover:bg-rose-500/10 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>مسح المحادثة</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearConversation();
                    setConfirmClear(false);
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-600/85 hover:bg-rose-600 text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  تأكيد المسح
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs text-[#b7b1cb] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Scrollable messages stream */}
      <div className="flex-1 overflow-y-auto chat-scroll px-4 py-5 lg:px-6 space-y-5">
        {messages.length === 0 && !liveUserTranscript && !liveAssistantTranscript && (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto py-8">
            <div className="w-16 h-16 rounded-2xl overflow-hidden border border-violet-300/20 bg-[#171426] mb-4">
              {!avatarFailed ? (
                <img
                  src={AVATAR_IMAGE_PATH}
                  alt="رفيقتي"
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xl font-display text-violet-200">
                  ر
                </div>
              )}
            </div>

            <h3 className="font-display text-lg font-semibold text-white">
              أهلاً بك، أنا رفيقتي
            </h3>
            <p className="mt-2 text-sm text-[#a69fbd] leading-relaxed">
              رفيقتك الافتراضية المدعومة بالذكاء الاصطناعي. تحدّثي معي كتابةً أو بالصوت الحي بالفصحى أو باللهجة اليمنية وسأحاول مجاراتك بلطف وطبيعية.
            </p>

            <div className="mt-6 w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSendMessage(prompt)}
                  className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#171426] hover:bg-[#1f1b33] border border-violet-300/12 hover:border-violet-300/30 text-right text-xs text-[#d6d0e8] leading-relaxed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const isAssistant = msg.role === 'assistant';
          const isPlaying = playingMessageId === msg.id;
          const isLoadingTts = loadingTtsId === msg.id;

          return (
            <article
              key={msg.id}
              className={`flex items-start gap-3 animate-rafiqa-fade-up ${
                isAssistant ? 'justify-start' : 'justify-end'
              }`}
            >
              {isAssistant && (
                <div className="shrink-0 w-9 h-9 rounded-full overflow-hidden border border-violet-300/20 bg-[#171426] mt-0.5">
                  {!avatarFailed ? (
                    <img
                      src={AVATAR_IMAGE_PATH}
                      alt="رفيقتي"
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-sm font-display text-violet-200">
                      ر
                    </div>
                  )}
                </div>
              )}

              <div
                className={`max-w-[82%] lg:max-w-[78%] flex flex-col ${
                  isAssistant ? 'items-start' : 'items-end'
                }`}
              >
                <div
                  className={`px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                    isAssistant
                      ? 'rounded-2xl rounded-tr-sm bg-[#19152b] text-[#f0ecf8] border border-violet-300/14'
                      : 'rounded-2xl rounded-tl-sm bg-violet-600 text-white'
                  }`}
                >
                  {msg.content}
                </div>

                {/* Unboxed quiet metadata + TTS play control */}
                <div className="mt-1.5 px-1 flex items-center gap-2 text-[11px] text-[#7f7896]">
                  <span className="tabular-nums">{formatTimeAr(msg.timestamp)}</span>
                  {msg.source === 'voice' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>صوت حي</span>
                    </>
                  )}
                  {isAssistant && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => (isPlaying ? onStopTts() : onPlayMessage(msg))}
                        disabled={isLoadingTts}
                        className="inline-flex items-center gap-1 text-[#a8a0c2] hover:text-violet-300 transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-violet-400 rounded"
                      >
                        {isLoadingTts ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : isPlaying ? (
                          <Square className="w-3 h-3 fill-current" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                        <span>{isLoadingTts ? 'جارٍ التحضير' : isPlaying ? 'إيقاف' : 'استماع'}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </article>
          );
        })}

        {/* Active live voice transcripts */}
        {liveUserTranscript && (
          <div className="flex items-start justify-end gap-3">
            <div className="max-w-[80%] px-4 py-2.5 rounded-2xl rounded-tl-sm bg-violet-600/55 text-white/95 text-sm leading-relaxed border border-violet-400/25">
              {liveUserTranscript}
            </div>
          </div>
        )}

        {liveAssistantTranscript && (
          <div className="flex items-start justify-start gap-3">
            <div className="shrink-0 w-9 h-9 rounded-full overflow-hidden border border-violet-400/35 bg-[#171426] mt-0.5">
              {!avatarFailed ? (
                <img
                  src={AVATAR_IMAGE_PATH}
                  alt="رفيقتي"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-sm font-display text-violet-200">
                  ر
                </div>
              )}
            </div>
            <div className="max-w-[80%] px-4 py-2.5 rounded-2xl rounded-tr-sm bg-[#19152b] text-[#f0ecf8] text-sm leading-relaxed border border-violet-400/30">
              {liveAssistantTranscript}
            </div>
          </div>
        )}

        {/* Thinking indicator for text chat */}
        {isSending && (
          <div className="flex items-center gap-3">
            <div className="shrink-0 w-9 h-9 rounded-full overflow-hidden border border-violet-300/20 bg-[#171426]">
              {!avatarFailed ? (
                <img
                  src={AVATAR_IMAGE_PATH}
                  alt="رفيقتي"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-sm font-display text-violet-200">
                  ر
                </div>
              )}
            </div>
            <div className="px-4 py-3 rounded-2xl rounded-tr-sm bg-[#19152b] border border-violet-300/14 flex items-center gap-2 text-xs text-[#b7b1cb]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-400" />
              <span>تكتب رفيقتي...</span>
            </div>
          </div>
        )}

        {chatError && (
          <div
            role="alert"
            className="rounded-xl bg-rose-950/55 border border-rose-400/30 px-4 py-3 text-xs text-rose-100 flex items-center justify-between gap-3"
          >
            <span>{chatError}</span>
            <button
              type="button"
              onClick={onDismissError}
              className="text-rose-200 hover:text-white underline underline-offset-2 whitespace-nowrap cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Text input composer */}
      <form
        onSubmit={handleSubmit}
        className="shrink-0 border-t border-violet-300/12 bg-[#0e0c18]/95 px-4 py-3 pb-safe"
      >
        <div className="flex items-end gap-2.5 max-w-3xl mx-auto">
          <div className="flex-1 bg-[#171426] border border-violet-300/16 focus-within:border-violet-400/55 rounded-2xl px-4 py-2 transition-colors">
            <textarea
              ref={textareaRef}
              rows={1}
              value={draft}
              onChange={(e) => handleTextareaChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="اكتب رسالتك هنا بالفصحى أو باليمني..."
              aria-label="رسالتك إلى رفيقتي"
              disabled={isSending}
              className="w-full resize-none bg-transparent text-sm text-white placeholder-[#7f7896] focus:outline-none leading-relaxed max-h-[132px]"
            />
          </div>

          <button
            type="submit"
            disabled={!draft.trim() || isSending}
            aria-label="إرسال الرسالة"
            className="shrink-0 min-h-[44px] min-w-[44px] h-[44px] w-[44px] rounded-xl bg-violet-600 hover:bg-violet-500 disabled:bg-[#1f1b33] disabled:text-[#6f6886] text-white flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
          >
            {isSending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4 -scale-x-100" />
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
