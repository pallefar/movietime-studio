import type { AspectRatio, MotionControlConfig } from "../types";

export interface TextGenRequest {
  systemPrompt: string;
  userPrompt: string;
  jsonMode?: boolean;
}

export interface ImageGenRequest {
  prompt: string;
  outputAbsPath: string;
  aspectRatio: AspectRatio;
  referenceImageAbsPaths?: string[];
  label?: string;
  subtitle?: string;
  accentColor?: string;
}

export interface VideoGenRequest {
  prompt: string;
  outputAbsPath: string;
  durationSec: number;
  aspectRatio: AspectRatio;
  referenceImageAbsPaths?: string[];
  referenceAudioAbsPaths?: string[];
  referenceVideoAbsPaths?: string[];
  /** Director's ordered cast portraits, followed by one layout still and optionally one motion guide. */
  directorReferences?: { portraitCount: number; motion: boolean };
  speakerFrameAbsPaths?: string[];
  storyboardImageAbsPath?: string;
  keyframeImageAbsPaths?: string[];
  keyframePrompts?: string[];
  dialogueAudioAbsPaths?: string[];
  motionControl?: MotionControlConfig;
  shotIndex?: number;
  cameraMove?: string;
  loopMode?: boolean;
}

export interface TtsGenRequest {
  text: string;
  voiceId: string;
  tone?: string;
  outputAbsPath: string;
}

export interface MediaGenResult {
  absPath: string;
  providerUsed: string;
  durationSec?: number;
}
