export type DialectMode = 'auto' | 'msa' | 'yemeni';

export type MessageRole = 'user' | 'assistant';

export type MessageSource = 'text' | 'voice';

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  timestamp: string;
  source: MessageSource;
  dialect?: DialectMode;
}

export type VoiceConnectionState =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'error';

export interface VoiceOption {
  id: string;
  name: string;
  description: string;
}

export interface CompanionSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface AvatarRendererProps {
  portraitUrl: string;
  state: VoiceConnectionState;
  isMuted: boolean;
  inputLevel: number;
  outputLevel: number;
  outputLevelRef?: { current: number };
  liveUserTranscript: string;
  liveAssistantTranscript: string;
  errorMessage: string | null;
}

export const PORTRAIT_IMAGE_PATH = '/assets/aistudio/Meta_AI_982026745_2652606935252976_5749089901467583802_n_20261227_210445_2d156508.webp';
export const AVATAR_IMAGE_PATH = '/assets/aistudio/Meta_AI_982026745_2652606935252976_5749089901467583802_n_20261227_210445_2d156508.webp';

export const DEFAULT_VOICE_OPTIONS: VoiceOption[] = [
  { id: 'Kore', name: 'كوري — هادئ ودافئ', description: 'نبرة أنثوية واضحة ومناسبة للفصحى' },
  { id: 'Aoede', name: 'أويدي — لطيف وحيوي', description: 'صوت دافئ بطبيعة حوارية مريحة' },
  { id: 'Zephyr', name: 'زيفير — ناعم ومشرق', description: 'نبرة متزنة وسهلة الفهم' },
  { id: 'Leda', name: 'ليدا — رصين وودود', description: 'أداء صوتي واضح وهادئ' },
  { id: 'Callirrhoe', name: 'كاليري — رقيق ومعبّر', description: 'نبرة أنثوية ناعمة مناسبة للحوار' },
];
