import { create } from 'zustand';
import type { HighScoreEntry, MasteryEntry, WrongAnswerEntry, SessionRecord } from '../data/repository';
import { getRepository } from '../data/repositoryProvider';
import { CATEGORIES, DIFFICULTIES, XP_PER_LEVEL, type Category, type Difficulty } from '../constants/config';

// ─── State shape ─────────────────────────────────────────────────────────────

export interface ProgressState {
  // Cached in-memory view of DB state (for instant UI reads)
  xp: number;
  level: number;
  totalGames: number;
  masteryByTopic: Record<string, MasteryEntry>;
  wrongAnswerLog: WrongAnswerEntry[];
  /** Wrong answers from the most recently completed game. */
  lastSessionWrongAnswers: WrongAnswerEntry[];
  sessionHistory: SessionRecord[];
  highScores: HighScoreEntry[];
  lastGameNewHighScore: boolean;
  selectedCategory: Category;
  categoryDifficulties: Record<Category, Difficulty>;

  // Settings / Accessibility
  adaptiveModeEnabled: boolean;
  hapticsEnabled: boolean;
  gameplayTutorialSeen: boolean;
  swipeHintSeen: boolean;

  /** True once the initial DB load has completed */
  loaded: boolean;

  // ── Actions ────────────────────────────────────────────────────────────────

  /** Hydrate in-memory state from the database. Call once on app start. */
  load: () => Promise<void>;

  /** Record a correct answer for a topic */
  recordCorrect: (topic: string) => Promise<void>;

  /** Record a wrong answer */
  recordWrong: (entry: Omit<WrongAnswerEntry, 'id'>) => Promise<void>;

  /** Persist a completed game session and refresh session history */
  recordSession: (score: number, accuracy: number) => Promise<void>;
  loadHighScores: () => Promise<void>;
  submitHighScore: (category: Category, difficulty: Difficulty, score: number) => Promise<boolean>;
  clearLastGameHighScoreNotice: () => void;

  /** Add XP and recompute level */
  addXP: (amount: number) => Promise<void>;

  /** Toggle adaptive practice mode */
  toggleAdaptiveMode: () => Promise<void>;

  /** Toggle haptic feedback setting */
  toggleHaptics: () => Promise<void>;
  markGameplayTutorialSeen: () => Promise<void>;
  markSwipeHintSeen: () => Promise<void>;
  selectCategory: (category: Category) => Promise<void>;
  selectCategoryDifficulty: (category: Category, difficulty: Difficulty) => Promise<void>;

  /** Clear the wrong-answer log */
  clearWrongLog: () => Promise<void>;
  setLastSessionWrongAnswers: (entries: WrongAnswerEntry[]) => void;

  /** Hard reset — wipes all DB data and resets in-memory state */
  clearAll: () => Promise<void>;
}

// ─── Level formula ────────────────────────────────────────────────────────────

function xpToLevel(xp: number): number {
  return Math.floor(xp / XP_PER_LEVEL) + 1;
}

interface ModeSelection {
  category: Category;
  difficulties: Record<Category, Difficulty>;
}

const DEFAULT_MODE_SELECTION: ModeSelection = {
  category: 'arithmetic',
  difficulties: { arithmetic: 'easy', algebra: 'easy', systems: 'easy' },
};

function isCategory(value: unknown): value is Category {
  return typeof value === 'string' && CATEGORIES.includes(value as Category);
}

function isDifficulty(value: unknown): value is Difficulty {
  return typeof value === 'string' && DIFFICULTIES.includes(value as Difficulty);
}

function parseModeSelection(raw: string): ModeSelection {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_MODE_SELECTION;
    const record = parsed as Record<string, unknown>;
    const storedDifficulties = typeof record.difficulties === 'object' && record.difficulties !== null
      ? record.difficulties as Record<string, unknown>
      : {};
    return {
      category: isCategory(record.category) ? record.category : DEFAULT_MODE_SELECTION.category,
      difficulties: {
        arithmetic: isDifficulty(storedDifficulties.arithmetic) ? storedDifficulties.arithmetic : 'easy',
        algebra: isDifficulty(storedDifficulties.algebra) ? storedDifficulties.algebra : 'easy',
        systems: isDifficulty(storedDifficulties.systems) ? storedDifficulties.systems : 'easy',
      },
    };
  } catch {
    return DEFAULT_MODE_SELECTION;
  }
}

// ─── Store ────────────────────────────────────────────────────────────────────

export const useProgressStore = create<ProgressState>((set, get) => ({
  xp: 0,
  level: 1,
  totalGames: 0,
  masteryByTopic: {},
  wrongAnswerLog: [],
  lastSessionWrongAnswers: [],
  sessionHistory: [],
  highScores: [],
  lastGameNewHighScore: false,
  selectedCategory: DEFAULT_MODE_SELECTION.category,
  categoryDifficulties: DEFAULT_MODE_SELECTION.difficulties,
  adaptiveModeEnabled: false,
  hapticsEnabled: true,
  gameplayTutorialSeen: false,
  swipeHintSeen: false,
  loaded: false,

  // ── load ──────────────────────────────────────────────────────────────────

  load: async () => {
    const repo = getRepository();
    const [xp, totalGames, masteryByTopic, wrongAnswerLog, sessionHistory, highScores, adaptiveRaw, hapticsRaw, tutorialRaw, swipeRaw, modeRaw] =
      await Promise.all([
        repo.getXP(),
        repo.getTotalGames(),
        repo.getMasteryByTopic(),
        repo.getWrongAnswers(200),
        repo.getSessions(30),
        repo.getHighScores(),
        repo.getPreference('adaptive_mode', 'false'),
        repo.getPreference('haptics_enabled', 'true'),
        repo.getPreference('gameplay_tutorial_seen', 'false'),
        repo.getPreference('swipe_hint_seen', 'false'),
        repo.getPreference('mode_selection_v1', JSON.stringify(DEFAULT_MODE_SELECTION)),
      ]);
    const modeSelection = parseModeSelection(modeRaw);

    set({
      xp,
      level: xpToLevel(xp),
      totalGames,
      masteryByTopic,
      wrongAnswerLog,
      sessionHistory,
      highScores,
      selectedCategory: modeSelection.category,
      categoryDifficulties: modeSelection.difficulties,
      adaptiveModeEnabled: adaptiveRaw === 'true',
      hapticsEnabled: hapticsRaw === 'true',
      gameplayTutorialSeen: tutorialRaw === 'true',
      swipeHintSeen: swipeRaw === 'true',
      loaded: true,
    });
  },

  // ── recordCorrect ─────────────────────────────────────────────────────────

  recordCorrect: async (topic) => {
    const repo = getRepository();
    await repo.updateMastery(topic, true);

    // Optimistic in-memory update
    set(s => {
      const existing = s.masteryByTopic[topic] ?? { attempts: 0, correct: 0 };
      return {
        masteryByTopic: {
          ...s.masteryByTopic,
          [topic]: {
            attempts: existing.attempts + 1,
            correct: existing.correct + 1,
          },
        },
      };
    });
  },

  // ── recordWrong ───────────────────────────────────────────────────────────

  recordWrong: async (entry) => {
    const repo = getRepository();
    await Promise.all([
      repo.recordWrongAnswer(entry),
      repo.updateMastery(entry.topic, false),
    ]);

    set(s => {
      const existing = s.masteryByTopic[entry.topic] ?? { attempts: 0, correct: 0 };
      return {
        masteryByTopic: {
          ...s.masteryByTopic,
          [entry.topic]: { ...existing, attempts: existing.attempts + 1 },
        },
        wrongAnswerLog: [
          { ...entry, id: Date.now() }, // optimistic id
          ...s.wrongAnswerLog,
        ].slice(0, 200),
      };
    });
  },

  // ── recordSession ─────────────────────────────────────────────────────────

  recordSession: async (score, accuracy) => {
    const repo = getRepository();
    await repo.recordSession(score, accuracy);

    const [totalGames, sessionHistory] = await Promise.all([
      repo.getTotalGames(),
      repo.getSessions(30),
    ]);

    set({ totalGames, sessionHistory });
  },

  submitHighScore: async (category, difficulty, score) => {
    const repo = getRepository();
    const isNewRecord = await repo.submitHighScore(category, difficulty, score);
    const highScores = await repo.getHighScores();
    set({ highScores, lastGameNewHighScore: isNewRecord });
    return isNewRecord;
  },

  loadHighScores: async () => {
    const highScores = await getRepository().getHighScores();
    set({ highScores });
  },

  clearLastGameHighScoreNotice: () => set({ lastGameNewHighScore: false }),

  // ── addXP ─────────────────────────────────────────────────────────────────

  addXP: async (amount) => {
    const repo = getRepository();
    await repo.addXP(amount);

    set(s => {
      const xp = s.xp + amount;
      return { xp, level: xpToLevel(xp) };
    });
  },

  // ── toggleAdaptiveMode ────────────────────────────────────────────────────

  toggleAdaptiveMode: async () => {
    const nextVal = !get().adaptiveModeEnabled;
    await getRepository().setPreference('adaptive_mode', String(nextVal));
    set({ adaptiveModeEnabled: nextVal });
  },

  // ── toggleHaptics ─────────────────────────────────────────────────────────

  toggleHaptics: async () => {
    const nextVal = !get().hapticsEnabled;
    await getRepository().setPreference('haptics_enabled', String(nextVal));
    set({ hapticsEnabled: nextVal });
  },

  markGameplayTutorialSeen: async () => {
    if (get().gameplayTutorialSeen) return;
    await getRepository().setPreference('gameplay_tutorial_seen', 'true');
    set({ gameplayTutorialSeen: true });
  },

  markSwipeHintSeen: async () => {
    if (get().swipeHintSeen) return;
    await getRepository().setPreference('swipe_hint_seen', 'true');
    set({ swipeHintSeen: true });
  },

  selectCategory: async (category) => {
    const next = { ...get(), selectedCategory: category };
    const modeSelection: ModeSelection = {
      category,
      difficulties: next.categoryDifficulties,
    };
    await getRepository().setPreference('mode_selection_v1', JSON.stringify(modeSelection));
    set({ selectedCategory: category });
  },

  selectCategoryDifficulty: async (category, difficulty) => {
    const categoryDifficulties = { ...get().categoryDifficulties, [category]: difficulty };
    const modeSelection: ModeSelection = { category, difficulties: categoryDifficulties };
    await getRepository().setPreference('mode_selection_v1', JSON.stringify(modeSelection));
    set({ selectedCategory: category, categoryDifficulties });
  },

  // ── clearWrongLog ─────────────────────────────────────────────────────────

  clearWrongLog: async () => {
    await getRepository().clearWrongAnswers();
    set({ wrongAnswerLog: [], lastSessionWrongAnswers: [] });
  },

  setLastSessionWrongAnswers: (entries) => set({ lastSessionWrongAnswers: entries }),

  // ── clearAll ──────────────────────────────────────────────────────────────

  clearAll: async () => {
    await getRepository().clearAll();
    set({
      xp: 0,
      level: 1,
      totalGames: 0,
      masteryByTopic: {},
      wrongAnswerLog: [],
      lastSessionWrongAnswers: [],
      sessionHistory: [],
      highScores: [],
      lastGameNewHighScore: false,
    });
  },

}));
