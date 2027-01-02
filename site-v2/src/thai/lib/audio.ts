// Unified Thai Audio Engine:
// 1. Direct recording (44 consonants + 18 simple vowels)
// 2. Generated neural Thai TTS MP3s (from public/thai/audio/vocab/manifest.json)
// 3. Gesture-safe Web Speech API fallback (th-TH)

let currentAudio: HTMLAudioElement | null = null;
let manifestPromise: Promise<Record<string, string>> | null = null;
let manifestCache: Record<string, string> | null = null;
let cachedThaiVoice: SpeechSynthesisVoice | null = null;

function cleanThaiKey(text: string): string {
  return (text || '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/◌/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function loadAudioManifest(): Promise<Record<string, string>> {
  if (manifestCache) return manifestCache;
  if (!manifestPromise) {
    manifestPromise = fetch('./thai/audio/vocab/manifest.json')
      .then((r) => (r.ok ? r.json() : {}))
      .then((data: Record<string, string>) => {
        manifestCache = data || {};
        return manifestCache;
      })
      .catch(() => {
        manifestCache = {};
        return manifestCache;
      });
  }
  return manifestPromise;
}

// Preload manifest lazily on startup
void loadAudioManifest();

function findThaiVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  if (cachedThaiVoice) return cachedThaiVoice;
  const voices = window.speechSynthesis.getVoices();
  cachedThaiVoice =
    voices.find((v) => /^th(-|_|$)/i.test(v.lang)) ||
    voices.find((v) => /thai/i.test(v.name)) ||
    null;
  return cachedThaiVoice;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    cachedThaiVoice = null;
    findThaiVoice();
  };
}

export function stopThaiAudio() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function playMp3(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    stopThaiAudio();
    const audio = new Audio(url);
    currentAudio = audio;
    audio.onended = () => {
      if (currentAudio === audio) currentAudio = null;
      resolve(true);
    };
    audio.onerror = () => {
      if (currentAudio === audio) currentAudio = null;
      resolve(false);
    };
    audio.play().catch(() => {
      if (currentAudio === audio) currentAudio = null;
      resolve(false);
    });
  });
}

function speakWebSpeech(text: string, rate = 0.9): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve(false);
      return;
    }
    const clean = cleanThaiKey(text);
    if (!clean) {
      resolve(false);
      return;
    }
    window.speechSynthesis.cancel();
    // Chrome drops speak() if called synchronously right after cancel()
    setTimeout(() => {
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = 'th-TH';
      u.rate = rate;
      const voice = findThaiVoice();
      if (voice) u.voice = voice;
      u.onend = () => resolve(true);
      u.onerror = () => resolve(false);
      window.speechSynthesis.speak(u);
    }, 30);
  });
}

export async function playThaiAudio(
  text: string,
  options?: { mp3Url?: string; rate?: number }
): Promise<'mp3' | 'tts' | 'none'> {
  if (options?.mp3Url) {
    const ok = await playMp3(options.mp3Url);
    if (ok) return 'mp3';
  }

  const manifest = await loadAudioManifest();
  const trimmed = (text || '').trim();
  const cleaned = cleanThaiKey(trimmed);
  const mappedUrl = manifest[trimmed] || manifest[cleaned];
  if (mappedUrl) {
    const ok = await playMp3(mappedUrl);
    if (ok) return 'mp3';
  }

  const spoke = await speakWebSpeech(cleaned || trimmed, options?.rate ?? 0.9);
  return spoke ? 'tts' : 'none';
}

export function hasThaiBrowserVoice(): boolean {
  return Boolean(findThaiVoice());
}
