import type { Category, Difficulty } from '../constants/config';

/**
 * IRepository — the single contract every data backend must implement.
 *
 * Mathris data layer is fully behind this interface, meaning you can swap
 * the backing store (SQLite → Supabase, MMKV, in-memory) by providing a new
 * implementation and calling `setRepository(impl)` before the app starts.
 */

export interface MasteryEntry {
  attempts: number;
  correct: number;
}

export interface WrongAnswerEntry {
  id?: number;
  equation: string;
  userAnswer: string;
  correctAnswer: string;
  topic: string;
  category: Category;
  difficulty: string;
  timestamp: number; // unix ms
}

export interface IRepository {
  initialize(): Promise<void>;
  getXP(): Promise<number>;
  addXP(amount: number): Promise<void>;
  recordSession(score: number, accuracy: number): Promise<void>;
  getSessions(limit?: number): Promise<SessionRecord[]>;
  getTotalGames(): Promise<number>;
  updateMastery(topic: string, correct: boolean): Promise<void>;
  getMasteryByTopic(): Promise<Record<string, MasteryEntry>>;
  recordWrongAnswer(entry: Omit<WrongAnswerEntry, 'id'>): Promise<void>;
  getWrongAnswers(limit?: number): Promise<WrongAnswerEntry[]>;
  clearWrongAnswers(): Promise<void>;
  getPreference(key: string, defaultValue: string): Promise<string>;
  setPreference(key: string, value: string): Promise<void>;
  getHighScores(): Promise<HighScoreEntry[]>;
  submitHighScore(category: Category, difficulty: Difficulty, score: number): Promise<boolean>;
  clearAll(): Promise<void>;
}

export interface SessionRecord {
  id?: number;
  score: number;
  accuracy: number; // 0.0 – 1.0
  playedAt: number; // unix ms
}

export interface HighScoreEntry {
  category: Category;
  difficulty: Difficulty;
  score: number;
  achievedAt: number;
}

