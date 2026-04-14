export interface TranscriptMessage {
  role: "user" | "assistant";
  text: string;
}

export interface VoiceHookState {
  isAvailable: boolean;
  isSpeaking: boolean;
  isConnecting: boolean;
  isConnected: boolean;
  transcript: TranscriptMessage[];
  startCall: () => void;
  endCall: () => void;
  speakText: (message: string) => void;
  appendAssistantMessage: (message: string) => void;
  interruptAssistant: () => void;
}
