export type AspectRatioOption = '16:9' | '9:16' | '1:1' | '4:5' | '3:2';

export type CameraMovement =
  | 'Static'
  | 'Pan Left'
  | 'Pan Right'
  | 'Tilt Up'
  | 'Tilt Down'
  | 'Dolly In'
  | 'Dolly Out'
  | 'Orbit'
  | 'Crane Up'
  | 'Handheld Tracking';

export type FlowStylePreset =
  | 'Cinematic'
  | 'Photorealistic'
  | '3D Render'
  | 'Editorial'
  | 'Luxury Commercial'
  | 'Anime'
  | 'Neon Cyberpunk'
  | 'Minimalist Studio'
  | 'Documentary'
  | 'Illustration';

export interface FlowScene {
  id: string;
  title: string;
  prompt: string;
  description: string;
  mode: 'text-to-image' | 'image-to-image' | 'text-to-video' | 'image-to-video';
  aspectRatio: AspectRatioOption;
  durationSec: number;
  cameraMovement: CameraMovement;
  style: FlowStylePreset;
  characterRefId?: string;
  styleRefId?: string;
  sourceImageUrl?: string;
  generatedImageUrl?: string;
  generatedVideoUrl?: string;
  status: 'draft' | 'generating' | 'ready' | 'needs-provider' | 'error';
  statusMessage?: string;
  updatedAt: string;
}

export interface FlowReference {
  id: string;
  kind: 'character' | 'style';
  name: string;
  notes: string;
  imageUrl: string;
}

export interface FlowProject {
  id: string;
  title: string;
  logline: string;
  defaultAspectRatio: AspectRatioOption;
  defaultStyle: FlowStylePreset;
  scenes: FlowScene[];
  references: FlowReference[];
  updatedAt: string;
}
