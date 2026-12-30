// Fixed-template Egyptian Arabic Text-to-Speech via browser Web Speech API.
// Zero LLM calls — speaks only verified templates stored in SQLite.

let lastSpokenText = '';
let lastSpokenAt = 0;

function pickArabicVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  return (
    voices.find((v) => v.lang.toLowerCase() === 'ar-eg') ??
    voices.find((v) => v.lang.toLowerCase().startsWith('ar-')) ??
    voices.find((v) => v.lang.toLowerCase() === 'ar') ??
    null
  );
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeech(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore speech synthesis errors on restricted browsers
  }
}

export function speakArabicTemplate(
  text: string,
  enabled: boolean,
  options?: { force?: boolean; cooldownMs?: number; rate?: number }
): void {
  if (!enabled || !text.trim() || !isSpeechSupported()) return;

  const now = Date.now();
  const cooldownMs = options?.cooldownMs ?? 3800;
  if (!options?.force && text === lastSpokenText && now - lastSpokenAt < cooldownMs) {
    return;
  }

  lastSpokenText = text;
  lastSpokenAt = now;

  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const voice = pickArabicVoice();
    if (voice) {
      utter.voice = voice;
      utter.lang = voice.lang;
    } else {
      utter.lang = 'ar-EG';
    }
    utter.rate = options?.rate ?? 0.96;
    utter.pitch = 1.02;
    utter.volume = 1;
    window.speechSynthesis.speak(utter);
  } catch {
    // Gracefully skip if speechSynthesis is blocked
  }
}
