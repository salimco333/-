import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatMessage, DialectMode, VoiceConnectionState } from '../types';
import {
  computeRmsLevel,
  downsampleTo16k,
  float32ToPcm16Base64,
  pcm16Base64ToFloat32,
} from '../utils/audio';

interface UseLiveVoiceOptions {
  dialect: DialectMode;
  voice: string;
  history: ChatMessage[];
  onTranscriptCommit: (role: 'user' | 'assistant', text: string) => void;
}

interface UseLiveVoiceReturn {
  state: VoiceConnectionState;
  isActive: boolean;
  isMuted: boolean;
  inputLevel: number;
  outputLevel: number;
  outputLevelRef: { current: number };
  liveUserTranscript: string;
  liveAssistantTranscript: string;
  errorMessage: string | null;
  start: () => Promise<void>;
  stop: () => void;
  toggleMute: () => void;
  interrupt: () => void;
  updateDialect: (dialect: DialectMode) => void;
  clearError: () => void;
}

export function useLiveVoice({
  dialect,
  voice,
  history,
  onTranscriptCommit,
}: UseLiveVoiceOptions): UseLiveVoiceReturn {
  const [state, setState] = useState<VoiceConnectionState>('idle');
  const [isMuted, setIsMuted] = useState(false);
  const [inputLevel, setInputLevel] = useState(0);
  const [outputLevel, setOutputLevel] = useState(0);
  const [liveUserTranscript, setLiveUserTranscript] = useState('');
  const [liveAssistantTranscript, setLiveAssistantTranscript] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorNodeRef = useRef<ScriptProcessorNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const isMutedRef = useRef<boolean>(false);
  const isSessionReadyRef = useRef<boolean>(false);
  const pendingUserTextRef = useRef<string>('');
  const pendingAssistantTextRef = useRef<string>('');
  const onCommitRef = useRef(onTranscriptCommit);
  const historyRef = useRef(history);
  const voiceRef = useRef(voice);
  const dialectRef = useRef(dialect);
  const speakingTimerRef = useRef<number | null>(null);
  // Speech level scheduled against the output AudioContext clock: each
  // segment becomes visible to the lips only when its audio actually plays,
  // not when the chunk arrives over the network.
  const outputLevelRef = useRef(0);
  const levelSegmentsRef = useRef<{ start: number; end: number; level: number }[]>([]);
  const levelRafRef = useRef<number | null>(null);
  const lastLevelStateAtRef = useRef(0);

  useEffect(() => {
    onCommitRef.current = onTranscriptCommit;
  }, [onTranscriptCommit]);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    voiceRef.current = voice;
  }, [voice]);

  useEffect(() => {
    dialectRef.current = dialect;
  }, [dialect]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  const stopPlaybackQueue = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Node may already have finished
      }
    }
    activeSourcesRef.current.clear();
    if (outputAudioCtxRef.current) {
      nextStartTimeRef.current = outputAudioCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    if (speakingTimerRef.current !== null) {
      window.clearTimeout(speakingTimerRef.current);
      speakingTimerRef.current = null;
    }
    levelSegmentsRef.current = [];
    if (levelRafRef.current !== null) {
      cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    outputLevelRef.current = 0;
    setOutputLevel(0);
  }, []);

  const commitPendingTranscripts = useCallback(() => {
    const userText = pendingUserTextRef.current.trim();
    if (userText) {
      pendingUserTextRef.current = '';
      setLiveUserTranscript('');
      onCommitRef.current('user', userText);
    }
    const assistantText = pendingAssistantTextRef.current.trim();
    if (assistantText) {
      pendingAssistantTextRef.current = '';
      setLiveAssistantTranscript('');
      onCommitRef.current('assistant', assistantText);
    }
  }, []);

  const teardownResources = useCallback(
    (preserveError: boolean) => {
      isSessionReadyRef.current = false;
      commitPendingTranscripts();
      stopPlaybackQueue();

      if (processorNodeRef.current) {
        try {
          processorNodeRef.current.onaudioprocess = null;
          processorNodeRef.current.disconnect();
        } catch {
          // Ignore
        }
        processorNodeRef.current = null;
      }

      if (sourceNodeRef.current) {
        try {
          sourceNodeRef.current.disconnect();
        } catch {
          // Ignore
        }
        sourceNodeRef.current = null;
      }

      if (silentGainRef.current) {
        try {
          silentGainRef.current.disconnect();
        } catch {
          // Ignore
        }
        silentGainRef.current = null;
      }

      if (mediaStreamRef.current) {
        for (const track of mediaStreamRef.current.getTracks()) {
          track.stop();
        }
        mediaStreamRef.current = null;
      }

      if (inputAudioCtxRef.current) {
        try {
          void inputAudioCtxRef.current.close();
        } catch {
          // Ignore
        }
        inputAudioCtxRef.current = null;
      }

      if (outputAudioCtxRef.current) {
        try {
          void outputAudioCtxRef.current.close();
        } catch {
          // Ignore
        }
        outputAudioCtxRef.current = null;
      }

      if (wsRef.current) {
        const ws = wsRef.current;
        wsRef.current = null;
        try {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'stop' }));
          }
          ws.onopen = null;
          ws.onmessage = null;
          ws.onerror = null;
          ws.onclose = null;
          ws.close();
        } catch {
          // Ignore
        }
      }

      setInputLevel(0);
      setOutputLevel(0);
      setLiveUserTranscript('');
      setLiveAssistantTranscript('');
      setIsMuted(false);
      isMutedRef.current = false;

      if (!preserveError) {
        setState('idle');
      }
    },
    [commitPendingTranscripts, stopPlaybackQueue]
  );

  const pumpScheduledLevel = useCallback(() => {
    const ctx = outputAudioCtxRef.current;
    if (!ctx) {
      levelRafRef.current = null;
      return;
    }
    const now = ctx.currentTime;
    const segments = levelSegmentsRef.current;
    while (segments.length > 0 && segments[0].end <= now) segments.shift();
    const current = segments.find((s) => now >= s.start && now < s.end);
    const level = current ? current.level : 0;
    outputLevelRef.current = level;
    // State copy only for coarse UI (speaking ring); throttled to avoid
    // re-rendering React on every animation frame while she speaks.
    if (now - lastLevelStateAtRef.current > 0.1) {
      lastLevelStateAtRef.current = now;
      setOutputLevel(level);
    }
    if (segments.length > 0 || activeSourcesRef.current.size > 0) {
      levelRafRef.current = requestAnimationFrame(pumpScheduledLevel);
    } else {
      levelRafRef.current = null;
      outputLevelRef.current = 0;
      setOutputLevel(0);
    }
  }, []);

  const playPcmChunk = useCallback((base64Data: string) => {
    const ctx = outputAudioCtxRef.current;
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const float32 = pcm16Base64ToFloat32(base64Data);
    if (float32.length === 0) return;

    setState('speaking');

    const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    const startTime = Math.max(ctx.currentTime + 0.02, nextStartTimeRef.current);
    nextStartTimeRef.current = startTime + audioBuffer.duration;
    activeSourcesRef.current.add(source);

    // Schedule the lip level in ~40ms windows aligned to this chunk's
    // actual playback start, so queued audio never moves the mouth early.
    const windowSamples = Math.floor(24000 * 0.04);
    for (let offset = 0; offset < float32.length; offset += windowSamples) {
      const slice = float32.subarray(offset, Math.min(float32.length, offset + windowSamples));
      levelSegmentsRef.current.push({
        start: startTime + offset / 24000,
        end: startTime + (offset + slice.length) / 24000,
        level: computeRmsLevel(slice),
      });
    }
    if (levelRafRef.current === null) {
      levelRafRef.current = requestAnimationFrame(pumpScheduledLevel);
    }

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        setOutputLevel(0);
        if (speakingTimerRef.current !== null) {
          window.clearTimeout(speakingTimerRef.current);
        }
        speakingTimerRef.current = window.setTimeout(() => {
          if (activeSourcesRef.current.size === 0 && isSessionReadyRef.current) {
            setState('listening');
          }
        }, 250);
      }
    };

    source.start(startTime);
  }, [pumpScheduledLevel]);

  const stop = useCallback(() => {
    setErrorMessage(null);
    teardownResources(false);
  }, [teardownResources]);

  const interrupt = useCallback(() => {
    stopPlaybackQueue();
    if (pendingAssistantTextRef.current.trim()) {
      const text = pendingAssistantTextRef.current.trim();
      pendingAssistantTextRef.current = '';
      setLiveAssistantTranscript('');
      onCommitRef.current('assistant', text);
    }
    if (isSessionReadyRef.current) {
      setState('listening');
    }
  }, [stopPlaybackQueue]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      if (next) {
        setInputLevel(0);
      }
      return next;
    });
  }, []);

  const updateDialect = useCallback((nextDialect: DialectMode) => {
    dialectRef.current = nextDialect;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'dialect', dialect: nextDialect }));
    }
  }, []);

  const clearError = useCallback(() => {
    setErrorMessage(null);
    setState('idle');
  }, []);

  const start = useCallback(async () => {
    if (wsRef.current || state === 'connecting') return;

    setErrorMessage(null);
    setState('connecting');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMessage('متصفحكِ لا يدعم الوصول إلى الميكروفون. جرّبي متصفحاً حديثاً مثل Chrome أو Edge.');
      setState('error');
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setErrorMessage('تم رفض إذن الميكروفون. يرجى السماح بالوصول إلى الميكروفون من إعدادات المتصفح ثم المحاولة مجدداً.');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setErrorMessage('لم يتم العثور على ميكروفون متصل بجهازك.');
      } else {
        setErrorMessage('تعذّر تشغيل الميكروفون. تأكدي من عدم استخدامه في تطبيق آخر.');
      }
      setState('error');
      return;
    }

    mediaStreamRef.current = stream;

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const inputCtx = new AudioCtx({ sampleRate: 16000 });
      const outputCtx = new AudioCtx({ sampleRate: 24000 });
      inputAudioCtxRef.current = inputCtx;
      outputAudioCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      if (inputCtx.state === 'suspended') {
        await inputCtx.resume();
      }
      if (outputCtx.state === 'suspended') {
        await outputCtx.resume();
      }

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      // Route through a zero-gain node so mic audio is processed without echoing back to speakers
      const silentGain = inputCtx.createGain();
      silentGain.gain.value = 0;

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(inputCtx.destination);

      sourceNodeRef.current = source;
      processorNodeRef.current = processor;
      silentGainRef.current = silentGain;

      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${wsProtocol}//${window.location.host}/api/live`);
      wsRef.current = ws;

      processor.onaudioprocess = (event: AudioProcessingEvent) => {
        const channelData = event.inputBuffer.getChannelData(0);
        if (isMutedRef.current) {
          setInputLevel(0);
          return;
        }

        const level = computeRmsLevel(channelData);
        setInputLevel(level);

        if (ws.readyState === WebSocket.OPEN && isSessionReadyRef.current) {
          const resampled = downsampleTo16k(channelData, inputCtx.sampleRate);
          const base64 = float32ToPcm16Base64(resampled);
          ws.send(JSON.stringify({ type: 'audio', data: base64 }));
        }
      };

      ws.onopen = () => {
        const compactHistory = historyRef.current.slice(-12).map((m) => ({
          role: m.role,
          content: m.content,
        }));
        ws.send(
          JSON.stringify({
            type: 'start',
            dialect: dialectRef.current,
            voice: voiceRef.current,
            history: compactHistory,
          })
        );
      };

      ws.onmessage = (event: MessageEvent) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }

        switch (msg.type) {
          case 'ready':
            isSessionReadyRef.current = true;
            setState('listening');
            break;

          case 'audio':
            if (typeof msg.data === 'string') {
              playPcmChunk(msg.data);
            }
            break;

          case 'inputTranscript':
            if (typeof msg.text === 'string') {
              const incoming = msg.text;
              if (incoming.trim()) {
                const prev = pendingUserTextRef.current;
                if (!prev) {
                  pendingUserTextRef.current = incoming.trimStart();
                } else if (incoming.startsWith(prev)) {
                  pendingUserTextRef.current = incoming;
                } else {
                  pendingUserTextRef.current = `${prev}${prev.endsWith(' ') || incoming.startsWith(' ') ? '' : ' '}${incoming.trimStart()}`;
                }
                setLiveUserTranscript(pendingUserTextRef.current.trim());
              }
              if (msg.finished && pendingUserTextRef.current.trim()) {
                const text = pendingUserTextRef.current.trim();
                pendingUserTextRef.current = '';
                setLiveUserTranscript('');
                onCommitRef.current('user', text);
                if (activeSourcesRef.current.size === 0) {
                  setState('thinking');
                }
              }
            }
            break;

          case 'outputTranscript':
            if (typeof msg.text === 'string') {
              const chunk = msg.text;
              if (chunk.trim()) {
                const prev = pendingAssistantTextRef.current;
                if (!prev) {
                  pendingAssistantTextRef.current = chunk.trimStart();
                } else if (chunk.startsWith(prev)) {
                  pendingAssistantTextRef.current = chunk;
                } else {
                  pendingAssistantTextRef.current = `${prev}${prev.endsWith(' ') || chunk.startsWith(' ') ? '' : ' '}${chunk.trimStart()}`;
                }
                setLiveAssistantTranscript(pendingAssistantTextRef.current.trim());
              }
              if (msg.finished && pendingAssistantTextRef.current.trim()) {
                const text = pendingAssistantTextRef.current.trim();
                pendingAssistantTextRef.current = '';
                setLiveAssistantTranscript('');
                onCommitRef.current('assistant', text);
              }
            }
            break;

          case 'interrupted':
            stopPlaybackQueue();
            if (pendingAssistantTextRef.current.trim()) {
              const text = pendingAssistantTextRef.current.trim();
              pendingAssistantTextRef.current = '';
              setLiveAssistantTranscript('');
              onCommitRef.current('assistant', text);
            }
            setState('listening');
            break;

          case 'turnComplete':
            commitPendingTranscripts();
            if (activeSourcesRef.current.size === 0 && isSessionReadyRef.current) {
              setState('listening');
            }
            break;

          case 'error':
            setErrorMessage(
              typeof msg.message === 'string'
                ? msg.message
                : 'تعذّر إكمال المحادثة الصوتية. يرجى المحاولة مجدداً.'
            );
            setState('error');
            teardownResources(true);
            break;

          case 'closed':
            teardownResources(false);
            break;

          default:
            break;
        }
      };

      ws.onerror = () => {
        setErrorMessage('حدث خطأ في الاتصال الصوتي المباشر. تأكدي من الاتصال وحاولي مجدداً.');
        setState('error');
        teardownResources(true);
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          teardownResources(false);
        }
      };
    } catch {
      setErrorMessage('تعذّر تهيئة الصوت في المتصفح. يرجى إعادة المحاولة.');
      setState('error');
      teardownResources(true);
    }
  }, [commitPendingTranscripts, playPcmChunk, state, stopPlaybackQueue, teardownResources]);

  useEffect(() => {
    return () => {
      teardownResources(true);
    };
  }, [teardownResources]);

  return {
    state,
    isActive: state === 'connecting' || state === 'listening' || state === 'thinking' || state === 'speaking',
    isMuted,
    inputLevel,
    outputLevel,
    outputLevelRef,
    liveUserTranscript,
    liveAssistantTranscript,
    errorMessage,
    start,
    stop,
    toggleMute,
    interrupt,
    updateDialect,
    clearError,
  };
}
