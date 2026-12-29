import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { History, SlidersHorizontal } from 'lucide-react';
import {
  DEFAULT_VOICE_OPTIONS,
  PORTRAIT_IMAGE_PATH,
  type ChatMessage,
  type CompanionSession,
  type DialectMode,
  type VoiceOption,
} from './types';
import { generateId } from './utils/audio';
import { useLiveVoice } from './hooks/useLiveVoice';
import { AvatarStage } from './components/AvatarStage';
import { ChatPanel } from './components/ChatPanel';
import { HistoryDrawer } from './components/HistoryDrawer';
import { SettingsDrawer } from './components/SettingsDrawer';
import type { Rafiqa3DHandle } from './components/Rafiqa3DViewport';
import type { MotionPlan } from './motion/types';

const STORAGE_KEY_SESSIONS = 'rafiqa_sessions_v1';
const STORAGE_KEY_PREFS = 'rafiqa_prefs_v1';

function createEmptySession(): CompanionSession {
  const now = new Date().toISOString();
  return {
    id: generateId(),
    title: 'محادثة جديدة',
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

function loadInitialSessions(): CompanionSession[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_SESSIONS);
    if (!raw) return [createEmptySession()];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // Fallback to clean session
  }
  return [createEmptySession()];
}

function loadInitialPrefs(): { dialect: DialectMode; voice: string; autoSpeak: boolean } {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_PREFS);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        dialect: parsed.dialect === 'msa' || parsed.dialect === 'yemeni' ? parsed.dialect : 'auto',
        voice: typeof parsed.voice === 'string' && parsed.voice ? parsed.voice : 'Kore',
        autoSpeak: Boolean(parsed.autoSpeak),
      };
    }
  } catch {
    // Ignore
  }
  return { dialect: 'auto', voice: 'Kore', autoSpeak: false };
}

export default function App() {
  const initialSessions = useMemo(() => loadInitialSessions(), []);
  const initialPrefs = useMemo(() => loadInitialPrefs(), []);

  const [sessions, setSessions] = useState<CompanionSession[]>(initialSessions);
  const [activeSessionId, setActiveSessionId] = useState<string>(initialSessions[0].id);
  const [dialect, setDialect] = useState<DialectMode>(initialPrefs.dialect);
  const [selectedVoice, setSelectedVoice] = useState<string>(initialPrefs.voice);
  const [autoSpeak, setAutoSpeak] = useState<boolean>(initialPrefs.autoSpeak);
  const [voices, setVoices] = useState<VoiceOption[]>(DEFAULT_VOICE_OPTIONS);

  const [mobileView, setMobileView] = useState<'companion' | 'chat'>('companion');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const [loadingTtsId, setLoadingTtsId] = useState<string | null>(null);
  const [ttsLevel, setTtsLevel] = useState(0);

  const [isPlanningMotion, setIsPlanningMotion] = useState(false);
  const [lastMotionPlan, setLastMotionPlan] = useState<MotionPlan | null>(null);
  const [motionError, setMotionError] = useState<string | null>(null);

  const avatar3DRef = useRef<Rafiqa3DHandle | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const ttsAudioCtxRef = useRef<AudioContext | null>(null);
  const ttsRafRef = useRef<number>(0);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? sessions[0],
    [sessions, activeSessionId]
  );

  // Persist sessions & preferences locally
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_SESSIONS, JSON.stringify(sessions.slice(0, 30)));
    } catch {
      // Storage quota full — ignore gracefully
    }
  }, [sessions]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY_PREFS,
        JSON.stringify({ dialect, voice: selectedVoice, autoSpeak })
      );
    } catch {
      // Ignore
    }
  }, [dialect, selectedVoice, autoSpeak]);

  // Fetch curated voices from server
  useEffect(() => {
    let cancelled = false;
    fetch('/api/voices')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.voices && Array.isArray(data.voices) && data.voices.length > 0) {
          setVoices(data.voices);
        }
      })
      .catch(() => {
        // Keep defaults silently
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const appendMessageToSession = useCallback(
    (sessionId: string, message: ChatMessage) => {
      setSessions((prev) =>
        prev.map((session) => {
          if (session.id !== sessionId) return session;
          const nextMessages = [...session.messages, message];
          const shouldTitle = session.messages.length === 0 && message.role === 'user';
          const title = shouldTitle
            ? message.content.replace(/\s+/g, ' ').trim().slice(0, 38)
            : session.title;
          return {
            ...session,
            title: title || session.title,
            updatedAt: message.timestamp,
            messages: nextMessages,
          };
        })
      );
    },
    []
  );

  const stopTts = useCallback(() => {
    if (ttsRafRef.current) {
      cancelAnimationFrame(ttsRafRef.current);
      ttsRafRef.current = 0;
    }
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (ttsAudioRef.current) {
      try {
        ttsAudioRef.current.pause();
        ttsAudioRef.current.src = '';
      } catch {
        // Ignore
      }
      ttsAudioRef.current = null;
    }
    if (ttsAudioCtxRef.current) {
      try {
        void ttsAudioCtxRef.current.close();
      } catch {
        // Ignore
      }
      ttsAudioCtxRef.current = null;
    }
    setTtsLevel(0);
    setPlayingMessageId(null);
    setLoadingTtsId(null);
  }, []);

  const planAndExecuteMotion = useCallback(
    async (instruction: string, mode: 'explicit' | 'auto' | 'ambient', context?: string) => {
      const trimmed = instruction.trim();
      if (!trimmed) return;

      if (mode === 'explicit') {
        setIsPlanningMotion(true);
        setMotionError(null);
      }

      try {
        const res = await fetch('/api/motion/plan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ instruction: trimmed, mode, context }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'تعذّر تخطيط الحركة المطلوبة.');
        }

        const plan = data?.plan as MotionPlan | undefined;
        if (!plan) return;

        if (data?.hasMotion || mode === 'explicit') {
          setLastMotionPlan(plan);
          avatar3DRef.current?.executePlan(plan);
        }
      } catch (err) {
        if (mode === 'explicit') {
          setMotionError(
            err instanceof Error ? err.message : 'حدث خطأ أثناء تخطيط الحركة.'
          );
        }
      } finally {
        if (mode === 'explicit') {
          setIsPlanningMotion(false);
        }
      }
    },
    []
  );

  const handleTranscriptCommit = useCallback(
    (role: 'user' | 'assistant', text: string) => {
      const msg: ChatMessage = {
        id: generateId(),
        role,
        content: text,
        timestamp: new Date().toISOString(),
        source: 'voice',
        dialect,
      };
      appendMessageToSession(activeSession.id, msg);

      // Drive dynamic 3D motions from live spoken instructions and conversation context
      if (role === 'user') {
        void planAndExecuteMotion(text, 'auto');
      }
    },
    [activeSession.id, appendMessageToSession, dialect, planAndExecuteMotion]
  );

  const liveVoice = useLiveVoice({
    dialect,
    voice: selectedVoice,
    history: activeSession.messages,
    onTranscriptCommit: handleTranscriptCommit,
  });

  const handleDialectChange = useCallback(
    (nextDialect: DialectMode) => {
      setDialect(nextDialect);
      liveVoice.updateDialect(nextDialect);
    },
    [liveVoice]
  );

  const handlePlayMessage = useCallback(
    async (message: ChatMessage) => {
      stopTts();
      const controller = new AbortController();
      ttsAbortRef.current = controller;
      setLoadingTtsId(message.id);
      setChatError(null);

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            text: message.content,
            voice: selectedVoice,
            dialect: message.dialect ?? dialect,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'تعذّر توليد الصوت لهذه الرسالة.');
        }

        if (!data?.audio) {
          throw new Error('لم يتم استلام بيانات صوتية.');
        }

        if (controller.signal.aborted) return;

        const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audio}`);
        ttsAudioRef.current = audio;

        // Wire real-time RMS analyser so 3D jaw & lips sync seamlessly with TTS playback
        try {
          const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          const ctx = new AudioCtx();
          ttsAudioCtxRef.current = ctx;
          const src = ctx.createMediaElementSource(audio);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          analyser.connect(ctx.destination);
          const buf = new Uint8Array(analyser.frequencyBinCount);

          const sampleLoop = () => {
            if (ttsAudioRef.current !== audio || audio.paused || audio.ended) {
              setTtsLevel(0);
              return;
            }
            analyser.getByteTimeDomainData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i++) {
              const v = (buf[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.min(1, Math.sqrt(sum / buf.length) * 4.2);
            setTtsLevel(rms);
            ttsRafRef.current = requestAnimationFrame(sampleLoop);
          };
          audio.onplay = () => {
            if (ctx.state === 'suspended') void ctx.resume();
            sampleLoop();
          };
        } catch {
          // Graceful fallback if analyser isn't permitted
        }

        audio.onended = () => {
          if (ttsAudioRef.current === audio) {
            stopTts();
          }
        };
        audio.onerror = () => {
          if (ttsAudioRef.current === audio) {
            stopTts();
            setChatError('تعذّر تشغيل المقطع الصوتي في المتصفح.');
          }
        };

        setLoadingTtsId(null);
        setPlayingMessageId(message.id);
        await audio.play();
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        setLoadingTtsId(null);
        setPlayingMessageId(null);
        setChatError(err instanceof Error ? err.message : 'تعذّر تشغيل الصوت.');
      }
    },
    [dialect, selectedVoice, stopTts]
  );

  const handleSendMessage = useCallback(
    async (text: string) => {
      const targetSessionId = activeSession.id;
      const historySnapshot = activeSession.messages.slice(-20).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      setChatError(null);
      setIsSending(true);

      const userMsg: ChatMessage = {
        id: generateId(),
        role: 'user',
        content: text,
        timestamp: new Date().toISOString(),
        source: 'text',
        dialect,
      };
      appendMessageToSession(targetSessionId, userMsg);

      // Run open-ended motion planning concurrently with chat reply (zero added chat lag!)
      const recentContext = historySnapshot
        .slice(-3)
        .map((m) => `${m.role === 'user' ? 'المستخدم' : 'رفيقتي'}: ${m.content.slice(0, 120)}`)
        .join(' | ');
      void planAndExecuteMotion(text, 'auto', recentContext);

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            history: historySnapshot,
            dialect,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'حدث خطأ أثناء إرسال الرسالة.');
        }

        const assistantMsg: ChatMessage = {
          id: generateId(),
          role: 'assistant',
          content: String(data.reply || '').trim(),
          timestamp: new Date().toISOString(),
          source: 'text',
          dialect,
        };
        appendMessageToSession(targetSessionId, assistantMsg);

        if (autoSpeak && !liveVoice.isActive) {
          void handlePlayMessage(assistantMsg);
        }
      } catch (err) {
        setChatError(
          err instanceof Error ? err.message : 'تعذّر الاتصال بالخادم. يرجى المحاولة مرة أخرى.'
        );
      } finally {
        setIsSending(false);
      }
    },
    [activeSession.id, activeSession.messages, appendMessageToSession, autoSpeak, dialect, handlePlayMessage, liveVoice.isActive]
  );

  const handleStartVoice = useCallback(() => {
    stopTts();
    void liveVoice.start();
  }, [liveVoice, stopTts]);

  const handleInterrupt = useCallback(() => {
    if (liveVoice.state === 'speaking') {
      liveVoice.interrupt();
    }
    if (playingMessageId) {
      stopTts();
    }
  }, [liveVoice, playingMessageId, stopTts]);

  const handleClearConversation = useCallback(() => {
    stopTts();
    liveVoice.stop();
    setChatError(null);
    const now = new Date().toISOString();
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? { ...s, title: 'محادثة جديدة', updatedAt: now, messages: [] }
          : s
      )
    );
  }, [activeSession.id, liveVoice, stopTts]);

  const handleNewSession = useCallback(() => {
    stopTts();
    liveVoice.stop();
    setChatError(null);
    const fresh = createEmptySession();
    setSessions((prev) => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
  }, [liveVoice, stopTts]);

  const handleSelectSession = useCallback(
    (id: string) => {
      if (id === activeSessionId) return;
      stopTts();
      liveVoice.stop();
      setChatError(null);
      setActiveSessionId(id);
    },
    [activeSessionId, liveVoice, stopTts]
  );

  const handleDeleteSession = useCallback(
    (id: string) => {
      setSessions((prev) => {
        const remaining = prev.filter((s) => s.id !== id);
        if (remaining.length === 0) {
          const fresh = createEmptySession();
          setActiveSessionId(fresh.id);
          return [fresh];
        }
        if (activeSessionId === id) {
          setActiveSessionId(remaining[0].id);
        }
        return remaining;
      });
    },
    [activeSessionId]
  );

  useEffect(() => {
    return () => {
      stopTts();
    };
  }, [stopTts]);

  return (
    <div dir="rtl" className="h-[100dvh] w-full flex flex-col bg-[#09080f] text-[#f4f2fa] overflow-hidden">
      {/* Compact single-row top bar */}
      <header className="shrink-0 h-[56px] px-4 lg:px-6 flex items-center justify-between gap-4 border-b border-violet-300/12 bg-[#0b0913]/95 backdrop-blur-md">
        <span className="font-display text-lg font-semibold text-white whitespace-nowrap shrink-0 tracking-tight">
          رفيقتي
        </span>

        {/* Mobile segmented view switch */}
        <div
          role="tablist"
          aria-label="التبديل بين العرض الصوتي والمحادثة"
          className="flex lg:hidden items-center gap-1 p-1 rounded-xl bg-[#151224] border border-violet-300/12"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileView === 'companion'}
            onClick={() => setMobileView('companion')}
            className={`min-h-[34px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mobileView === 'companion' ? 'bg-violet-600 text-white' : 'text-[#b7b1cb]'
            }`}
          >
            الرفيقة
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileView === 'chat'}
            onClick={() => setMobileView('chat')}
            className={`min-h-[34px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mobileView === 'chat' ? 'bg-violet-600 text-white' : 'text-[#b7b1cb]'
            }`}
          >
            المحادثة
          </button>
        </div>

        {/* Utility triggers */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            aria-label="سجل المحادثات"
            className="min-h-[40px] px-3 rounded-xl text-xs font-medium text-[#c9c3de] hover:text-white hover:bg-white/[0.06] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
          >
            <History className="w-4 h-4" />
            <span className="hidden sm:inline">السجل</span>
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="إعدادات الصوت واللهجة"
            className="min-h-[40px] px-3 rounded-xl text-xs font-medium text-[#c9c3de] hover:text-white hover:bg-white/[0.06] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="hidden sm:inline">الصوت</span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="flex-1 min-h-0 w-full grid grid-cols-1 lg:grid-cols-[minmax(420px,50%)_1fr] overflow-hidden">
        {/* Companion 3D Avatar & Live Voice Stage (RTL Right Column on Desktop) */}
        <div
          className={`h-full min-h-0 ${
            mobileView === 'companion' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <AvatarStage
            ref={avatar3DRef}
            portraitUrl={PORTRAIT_IMAGE_PATH}
            state={liveVoice.state}
            isMuted={liveVoice.isMuted}
            inputLevel={liveVoice.inputLevel}
            outputLevel={liveVoice.outputLevel}
            outputLevelRef={liveVoice.outputLevelRef}
            liveUserTranscript={liveVoice.liveUserTranscript}
            liveAssistantTranscript={liveVoice.liveAssistantTranscript}
            errorMessage={liveVoice.errorMessage}
            dialect={dialect}
            autoSpeak={autoSpeak}
            isTtsSpeaking={Boolean(playingMessageId)}
            ttsLevel={ttsLevel}
            isPlanningMotion={isPlanningMotion}
            lastMotionPlan={lastMotionPlan}
            motionError={motionError}
            onExecuteMotionInstruction={(instruction) => {
              void planAndExecuteMotion(instruction, 'explicit');
            }}
            onClearMotionError={() => setMotionError(null)}
            onStartVoice={handleStartVoice}
            onStopVoice={liveVoice.stop}
            onToggleMute={liveVoice.toggleMute}
            onInterrupt={handleInterrupt}
            onDialectChange={handleDialectChange}
            onToggleAutoSpeak={() => setAutoSpeak((prev) => !prev)}
            onClearError={liveVoice.clearError}
          />
        </div>

        {/* Conversation & History Column (RTL Left Column on Desktop) */}
        <div
          className={`h-full min-h-0 ${
            mobileView === 'chat' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <ChatPanel
            messages={activeSession.messages}
            isSending={isSending}
            playingMessageId={playingMessageId}
            loadingTtsId={loadingTtsId}
            liveUserTranscript={liveVoice.liveUserTranscript}
            liveAssistantTranscript={liveVoice.liveAssistantTranscript}
            chatError={chatError}
            onSendMessage={handleSendMessage}
            onPlayMessage={handlePlayMessage}
            onStopTts={stopTts}
            onClearConversation={handleClearConversation}
            onDismissError={() => setChatError(null)}
          />
        </div>
      </main>

      <HistoryDrawer
        open={historyOpen}
        sessions={sessions}
        activeSessionId={activeSession.id}
        onClose={() => setHistoryOpen(false)}
        onSelectSession={handleSelectSession}
        onNewSession={handleNewSession}
        onDeleteSession={handleDeleteSession}
      />

      <SettingsDrawer
        open={settingsOpen}
        voices={voices}
        selectedVoice={selectedVoice}
        dialect={dialect}
        autoSpeak={autoSpeak}
        onClose={() => setSettingsOpen(false)}
        onSelectVoice={setSelectedVoice}
        onSelectDialect={handleDialectChange}
        onToggleAutoSpeak={() => setAutoSpeak((prev) => !prev)}
      />
    </div>
  );
}
