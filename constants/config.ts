// Mathris Game Configuration

export const GRID_COLS = 10;
export const GRID_ROWS = 14;
export const SYSTEMS_MIN_BRICK_WIDTH = 3;

export const LOCK_DELAY_MS = 500;
export const WRONG_ANSWER_SPEED_PENALTY = 0.12; // +12% faster per wrong answer
export const MAX_RETRIES = 1;

export const FREEZE_DURATION_MS = 10_000; // 10 seconds
export const FREEZE_TOKENS_PER_GAME = 3;
export const HINT_TOKENS_PER_GAME = 3;
export const HINT_SCORE_COST = 50;

export const COMBO_THRESHOLD = 3; // consecutive correct to trigger Hot Streak
export const COMBO_MULTIPLIER = 2;

export const SCORE = {
  lockCorrect: 10,
  rowClear: 100,
  rowClearMulti: (rows: number) => [0, 100, 250, 400, 600][rows] ?? 600,
  perfectClear: 1000,
  speedBonus: (msLeft: number) => Math.floor(msLeft / 100),
} as const;

export const XP_PER_CORRECT = 5;
export const XP_PER_ROW_CLEAR = 20;
export const XP_PER_LEVEL = 200;

export const STARS = {
  three: 0.9,  // ≥90% accuracy
  two: 0.65,   // ≥65% accuracy
  one: 0,      // any
} as const;

export type Difficulty = 'easy' | 'medium' | 'hard';

export type Category = 'arithmetic' | 'algebra' | 'systems';

export type EquationTopic =
  | 'addition'
  | 'subtraction'
  | 'multiplication'
  | 'division'
  | 'mixed'
  | 'algebra-one-step'
  | 'algebra-two-step'
  | 'algebra-rational'
  | 'systems-integer'
  | 'systems-decimal';

export const CATEGORIES: readonly Category[] = ['arithmetic', 'algebra', 'systems'];
export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];

export const CATEGORY_LABELS: Record<Category, string> = {
  arithmetic: 'Arithmetic',
  algebra: 'Solve for X',
  systems: 'X & Y Systems',
};

/** The difficulty ladder selects a sub-level inside each math category. */
export const EQUATION_TOPICS_BY_MODE: Record<Category, Record<Difficulty, readonly EquationTopic[]>> = {
  arithmetic: {
    easy: ['addition', 'subtraction'],
    medium: ['multiplication', 'division'],
    hard: ['addition', 'subtraction', 'multiplication', 'division'],
  },
  algebra: {
    easy: ['algebra-one-step'],
    medium: ['algebra-two-step'],
    hard: ['algebra-rational'],
  },
  systems: {
    easy: ['systems-integer'],
    medium: ['systems-integer'],
    hard: ['systems-decimal'],
  },
};

/** Numeric exercise ranges and fall speed, grouped by category and difficulty. */
export const GAME_TUNING = {
  fallIntervalMs: {
    arithmetic: { easy: 800, medium: 700, hard: 600 },
    algebra: { easy: 800, medium: 700, hard: 600 },
    systems: { easy: 1000, medium: 900, hard: 800 },
  },
  arithmetic: {
    easy: { addMin: 1, addMax: 10, sumMax: 20, factorMin: 2, factorMax: 5, divisionMin: 2, divisionMax: 5 },
    medium: { addMin: 10, addMax: 49, sumMax: 99, factorMin: 2, factorMax: 10, divisionMin: 2, divisionMax: 10 },
    hard: { addMin: 10, addMax: 99, sumMax: 198, factorMin: 3, factorMax: 15, divisionMin: 2, divisionMax: 15 },
  },
  algebra: {
    oneStep: { constantMin: 2, constantMax: 20, coefficientMin: 2, coefficientMax: 10, solutionMin: 2, solutionMax: 20 },
    twoStep: { coefficientMin: 2, coefficientMax: 8, constantMin: 1, constantMax: 15, solutionMin: 1, solutionMax: 10 },
    rational: { divisorMin: 2, divisorMax: 10, solutionMin: 2, solutionMax: 10 },
  },
  systems: {
    easy: { solutionMax: 4, coefficientMax: 3 },
    medium: { solutionMax: 6, coefficientMax: 5 },
    hard: { solutionMax: 5, coefficientMax: 2, decimalCoefficientMaxHalfSteps: 3 },
  },
} as const;

export const FALL_INTERVAL_MS: Record<Category, Record<Difficulty, number>> = GAME_TUNING.fallIntervalMs;

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};
