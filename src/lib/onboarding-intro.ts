const LEGACY_INTRO_STORAGE_KEY = 'campus_life_intro_completed_v1';

// Pure in-memory flag: resets automatically on every fresh app launch,
// browser reload, new tab, or installed PWA reopen, while staying true
// during internal SPA navigation between app screens.
let launchIntroShownThisSession = false;

// Clean up the legacy localStorage flag so old devices never permanently hide the intro.
try {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(LEGACY_INTRO_STORAGE_KEY);
  }
} catch {
  // Ignore storage access restrictions
}

export function hasShownLaunchIntro(): boolean {
  return launchIntroShownThisSession;
}

export function markLaunchIntroShown(): void {
  launchIntroShownThisSession = true;
}

export function resetLaunchIntro(): void {
  launchIntroShownThisSession = false;
}
