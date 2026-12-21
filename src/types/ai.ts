export type AIMode =
  | 'brainstorm'
  | 'image'
  | 'video'
  | 'design'
  | 'presentation'
  | 'writer'
  | 'brand'
  | 'edit';

export interface ProviderCapabilityStatus {
  id: string;
  name: string;
  kind: 'text' | 'image' | 'video';
  configured: boolean;
  envVars: string[];
  isLocal?: boolean;
  model?: string;
  notes: string;
  docsUrl: string;
}

export interface ProvidersResponse {
  text: { configured: boolean; activeProvider: string | null; providers: ProviderCapabilityStatus[] };
  image: { configured: boolean; activeProvider: string | null; providers: ProviderCapabilityStatus[] };
  video: { configured: boolean; activeProvider: string | null; providers: ProviderCapabilityStatus[] };
  checkedAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  mode: AIMode;
  content: string;
  createdAt: string;
  suggestedRoute?: { label: string; href: string };
  provider?: string;
  isError?: boolean;
}

export interface ImageGenerationRecord {
  id: string;
  prompt: string;
  negativePrompt: string;
  aspectRatio: string;
  width: number;
  height: number;
  style: string;
  provider: string;
  imageUrl: string;
  createdAt: string;
}

export interface VideoGenerationJob {
  id: string;
  mode: 'text-to-video' | 'image-to-video';
  prompt: string;
  aspectRatio: string;
  durationSec: number;
  style: string;
  cameraMovement: string;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'unconfigured';
  provider: string | null;
  videoUrl?: string;
  referenceName?: string;
  error?: string;
  createdAt: string;
}
