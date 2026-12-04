import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

type SoundName = 'lock' | 'clear' | 'wrong' | 'streak' | 'freeze' | 'hint' | 'gameover';

const SOUND_FILES: Record<SoundName, number> = {
  lock: require('../assets/sounds/lock.mp3'),
  clear: require('../assets/sounds/clear.mp3'),
  wrong: require('../assets/sounds/wrong.mp3'),
  streak: require('../assets/sounds/streak.mp3'),
  freeze: require('../assets/sounds/freeze.mp3'),
  hint: require('../assets/sounds/hint.mp3'),
  gameover: require('../assets/sounds/gameover.mp3'),
};

const players: Partial<Record<SoundName, AudioPlayer>> = {};
const unlockTimers = new Set<ReturnType<typeof setTimeout>>();
let muted = false;
let soundsLoaded = false;
let loadingSounds: Promise<void> | null = null;
let audioUnlocked = false;

export function loadSounds(): Promise<void> {
  if (soundsLoaded) return Promise.resolve();
  if (loadingSounds) return loadingSounds;

  loadingSounds = (async () => {
    await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' });
    for (const name of Object.keys(SOUND_FILES) as SoundName[]) {
      if (players[name]) continue;
      try {
        // createAudioPlayer owns a persistent player; unloadSounds releases it.
        players[name] = createAudioPlayer(SOUND_FILES[name]);
      } catch {
        // Unsupported or missing sound assets are skipped without blocking boot.
      }
    }
    soundsLoaded = true;
  })().finally(() => {
    loadingSounds = null;
  });
  return loadingSounds;
}

/** Start muted playback during a user gesture to satisfy browser autoplay rules. */
export function unlockAudio(): Promise<void> {
  if (audioUnlocked || muted) return Promise.resolve();
  const player = players.lock;
  if (!player) return Promise.resolve();

  try {
    player.muted = true;
    void player.seekTo(0);
    // `play()` is called synchronously while the user's activation is live.
    player.play();
    audioUnlocked = true;
    const timer = setTimeout(() => {
      unlockTimers.delete(timer);
      player.pause();
      void player.seekTo(0);
      player.muted = muted;
    }, 80);
    unlockTimers.add(timer);
  } catch {
    // Native playback can proceed normally even if web-style unlocking fails.
  }
  return Promise.resolve();
}

export function playSound(name: SoundName): Promise<void> {
  if (muted) return Promise.resolve();
  const player = players[name];
  if (!player) return Promise.resolve();
  try {
    player.muted = false;
    return player.seekTo(0).then(() => {
      if (!muted) player.play();
    }).catch(() => {});
  } catch {
    return Promise.resolve();
  }
}

export function setMuted(value: boolean): void {
  muted = value;
  for (const player of Object.values(players)) {
    if (player) player.muted = value;
  }
}

export function isMuted(): boolean {
  return muted;
}

export function unloadSounds(): void {
  for (const timer of unlockTimers) clearTimeout(timer);
  unlockTimers.clear();
  for (const name of Object.keys(players) as SoundName[]) {
    players[name]?.remove();
    delete players[name];
  }
  soundsLoaded = false;
  audioUnlocked = false;
}
