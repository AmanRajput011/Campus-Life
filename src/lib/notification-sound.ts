const PLAYED_KEYS_STORAGE = 'campus_life_played_notif_keys_v1';
const MAX_STORED_KEYS = 100;

let sharedAudioCtx: AudioContext | null = null;
const memoryPlayedKeys = new Set<string>();

function loadPlayedKeys(): Set<string> {
  if (memoryPlayedKeys.size > 0) return memoryPlayedKeys;
  try {
    const raw = localStorage.getItem(PLAYED_KEYS_STORAGE);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const k of parsed) {
          if (typeof k === 'string') memoryPlayedKeys.add(k);
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return memoryPlayedKeys;
}

function savePlayedKey(key: string) {
  const keys = loadPlayedKeys();
  keys.add(key);
  const capped = Array.from(keys).slice(-MAX_STORED_KEYS);
  memoryPlayedKeys.clear();
  for (const k of capped) memoryPlayedKeys.add(k);
  try {
    localStorage.setItem(PLAYED_KEYS_STORAGE, JSON.stringify(capped));
  } catch {
    // ignore storage errors
  }
}

export function hasNotificationSoundPlayed(dedupeKey: string): boolean {
  return loadPlayedKeys().has(dedupeKey);
}

export function resetNotificationSoundState(): void {
  memoryPlayedKeys.clear();
  try {
    localStorage.removeItem(PLAYED_KEYS_STORAGE);
  } catch {
    // ignore storage errors
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

/**
 * Unlocks Web Audio on first user interaction so future foreground chimes work smoothly.
 */
export function primeNotificationAudio() {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  } catch {
    // ignore
  }
}

/**
 * Plays a crisp, pleasant notification chime via Web Audio API.
 * - Distinct urgent 3-note chime for urgent_alert / priority='urgent'
 * - Warm 2-note chime for admission alerts and normal updates
 * - Respects deduplication key so the same alert NEVER chimes twice
 * - Silently ignores autoplay/silent-mode blocks without crashing
 */
export function playNotificationSound(options: {
  dedupeKey?: string;
  priority?: string | null;
  category?: string | null;
  enabled?: boolean;
  force?: boolean;
}): boolean {
  if (options.enabled === false) return false;

  const key = options.dedupeKey?.trim();
  if (key && !options.force && hasNotificationSoundPlayed(key)) {
    return false;
  }

  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    if (ctx.state !== 'running') {
      // Respect browser autoplay / silent policies without throwing
      return false;
    }

    const now = ctx.currentTime;
    const isUrgent = options.priority === 'urgent' || options.category === 'urgent_alert';
    const notes = isUrgent
      ? [
          { freq: 880, start: 0, dur: 0.14, gain: 0.16 },
          { freq: 1174.66, start: 0.16, dur: 0.14, gain: 0.16 },
          { freq: 880, start: 0.34, dur: 0.24, gain: 0.18 },
        ]
      : [
          { freq: 659.25, start: 0, dur: 0.16, gain: 0.14 },
          { freq: 987.77, start: 0.13, dur: 0.28, gain: 0.13 },
        ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isUrgent ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(note.gain, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.03);
    }

    if (key && !options.force) {
      savePlayedKey(key);
    }
    return true;
  } catch {
    return false;
  }
}
