import { useLivekit } from "./use-livekit";
import type { VoiceHookState } from "./voice-types";

export const useVoice = (): VoiceHookState => useLivekit();
