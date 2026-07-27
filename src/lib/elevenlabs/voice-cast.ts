import type { Character } from "@/lib/types/database";
import { formatAccentLabel } from "@/lib/elevenlabs/voice-accents";
import {
  normalizeVoiceSettings,
  presetForCharacterRole,
  resolveVoiceSettings,
  type VoiceSettings,
} from "@/lib/elevenlabs/voice-settings";

export type VoiceCastConfig = {
  voice_id: string;
  language_code?: string;
  voice_settings?: VoiceSettings;
};

export type VoicePreviewPayload = VoiceCastConfig & {
  text: string;
};

export function voiceCastFromCharacter(
  char: Pick<
    Character,
    "elevenlabs_voice_id" | "voice_language" | "voice_settings" | "role"
  >
): VoiceCastConfig | null {
  if (!char.elevenlabs_voice_id) return null;
  const settings = resolveVoiceSettings(char.voice_settings, char.role);
  return {
    voice_id: char.elevenlabs_voice_id,
    ...(char.voice_language ? { language_code: char.voice_language } : {}),
    voice_settings: settings,
  };
}

export function voicePlaybackFromCharacter(
  char:
    | Pick<Character, "voice_language" | "voice_settings" | "role">
    | null
    | undefined
): Omit<VoiceCastConfig, "voice_id"> | null {
  if (!char) return null;
  const settings = resolveVoiceSettings(char.voice_settings, char.role);
  const language = char.voice_language;
  if (!language && !normalizeVoiceSettings(char.voice_settings) && !char.role) {
    return null;
  }
  return {
    ...(language ? { language_code: language } : {}),
    voice_settings: settings,
  };
}

export function voicePreviewPayload(
  char: Pick<
    Character,
    "elevenlabs_voice_id" | "voice_language" | "voice_settings" | "role"
  >,
  text: string
): VoicePreviewPayload | null {
  const cast = voiceCastFromCharacter(char);
  if (!cast) return null;
  return { ...cast, text };
}

/** Seed settings for casting UI when the character has none saved. */
export function initialVoiceSettingsForCharacter(
  char: Pick<Character, "voice_settings" | "role">
): VoiceSettings {
  const saved = normalizeVoiceSettings(char.voice_settings);
  if (saved) return { ...saved };
  return presetForCharacterRole(char.role);
}

export function formatVoiceCastSummary(
  char: Pick<
    Character,
    | "elevenlabs_voice_name"
    | "voice_style"
    | "voice_accent"
    | "voice_locale"
  >
): string {
  const parts: string[] = [];
  if (char.elevenlabs_voice_name) parts.push(char.elevenlabs_voice_name);
  if (char.voice_accent) parts.push(formatAccentLabel(char.voice_accent));
  if (char.voice_style) parts.push(char.voice_style);
  if (char.voice_locale && !char.voice_accent) parts.push(char.voice_locale);
  return parts.join(" · ") || "—";
}
