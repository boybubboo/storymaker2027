import type { ProceduralTeethStyle } from '../motion';
import type { DialogueWord } from '../../three/animation/voiceDirector';

export type StoryVoiceSourceKind = 'record' | 'upload' | 'tts';

export interface StoryVoiceTake {
  id: string;
  name: string;
  source: StoryVoiceSourceKind;
  audioClipId?: string;
  durationSec: number;
  transcript: string;
  createdAt: string;
  ttsVoice?: string;
  ttsStyle?: string;
}

export interface StorySpeechTrackClip {
  id: string;
  characterId: string;
  /** Optional StoryWorldLocation.id this speech clip belongs to (undefined = primary world) */
  worldId?: string;
  name: string;
  source: StoryVoiceSourceKind;
  /** Audio clip stored in Audio Vault (present when audio is inserted) */
  audioClipId?: string;
  /** Normalized start position on the Story timeline (0..0.98) */
  startTimeNorm: number;
  /** Playback duration in seconds */
  durationSec: number;
  /** Full dialogue text */
  dialogueText: string;
  /** Word + phoneme/viseme breakdown aligned under the audio */
  words: DialogueWord[];
  /** Volume 0..1 */
  volume?: number;
  /** Mute audio while keeping visemes active */
  muted?: boolean;
  /** Per-clip lip-sync timing lead/lag in milliseconds (-200..+200). Negative opens mouth earlier (anticipation). */
  lipSyncOffsetMs?: number;
  /** Whether word & phoneme timestamps came from server AI alignment or local waveform fallback. */
  alignedBy?: 'ai' | 'local';
}

/** Per-character anatomical jaw limits (raw rig values) that remap the normalized [-1..0..+1] jaw spectrum. */
export interface StoryJawCalibration {
  /** Raw jaw value for anatomical full close (normalized -1 maps here, -1..1.2). */
  closePos?: number;
  /** Raw jaw value for comfortable neutral rest (normalized 0 maps here, -1..1.2). */
  restPos?: number;
  /** Raw jaw value for anatomical widest open jaw (normalized +1 maps here, -1..1.4). */
  openPos?: number;
}

/** Per-character mouth calibration profile so visemes fit unique head/muzzle/jaw proportions without hand-editing every word. */
export interface StoryLipSyncProfile {
  /** Overall character lip-sync intensity multiplier (0.2..1.8, default 1.0) */
  strength: number;
  /** Scales jaw drop / openAh / jawBoneAmount (0.2..1.8, default 1.0) */
  jawScale: number;
  /** Scales horizontal stretch / wideEe (0.2..1.8, default 1.0) */
  widthScale: number;
  /** Scales roundOo, pursed, mouthFunnelO, lip purse (0.2..1.8, default 1.0) */
  roundScale: number;
  /** Default timing lead/lag in milliseconds (-200..+200, default -40ms natural anticipation) */
  offsetMs: number;
  /** Co-articulation smoothing between adjacent phonemes (0..1, default 0.35) */
  smoothness: number;
  /** Optional saved anatomical jaw positions (Close / Rest / Max Open) that become the spectrum for all presets & lip-sync. */
  jawCalibration?: StoryJawCalibration;
}

export type StoryPbrChannelId =
  | 'map'
  | 'normalMap'
  | 'bumpMap'
  | 'roughnessMap'
  | 'metalnessMap'
  | 'alphaMap'
  | 'aoMap'
  | 'emissiveMap';

export interface StoryPbrChannelGrade {
  brightness?: number; // -1..1
  contrast?: number; // -1..1
  hueDeg?: number; // -180..180
  saturation?: number; // -1..1
}

export interface StoryPbrChannelPreview {
  id: StoryPbrChannelId;
  label: string;
  hasTexture: boolean;
  thumbnailUrl?: string;
  solidHex?: string;
  valueLabel?: string;
}

export interface StoryPbrMaterialSlot {
  key: string;
  label: string;
  channels: StoryPbrChannelPreview[];
}

export interface StoryFaceHeadPose {
  tiltLRDeg?: number;
  tiltFBDeg?: number;
  turnLRDeg?: number;
  shiftFB?: number;
  shiftLR?: number;
}

export interface StoryFaceTeethConfig {
  upperTeethStyle?: ProceduralTeethStyle;
  lowerTeethStyle?: ProceduralTeethStyle;
  upperTeethGap?: number;
  lowerTeethGap?: number;
  buckTeethSize?: number;
  buckTeethTopWidth?: number;
  buckTeethBottomWidth?: number;
  buckTeethFlatness?: number;
  fangSharpness?: number;
  fangSize?: number;
  lowerBuckTeethSize?: number;
  lowerBuckTeethTopWidth?: number;
  lowerBuckTeethBottomWidth?: number;
  lowerBuckTeethFlatness?: number;
  lowerFangSharpness?: number;
  lowerFangSize?: number;
}
