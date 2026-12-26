import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  PanResponder,
  Platform,
  Text,
  TouchableOpacity,
  View,
  Animated,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useGameStore } from '../store/gameStore';
import { useProgressStore } from '../store/progressStore';
import type { WrongAnswerEntry } from '../data/repository';
import GameBoard from '../components/GameBoard';
import Keypad from '../components/Keypad';
import HUD from '../components/HUD';
import HintModal from '../components/HintModal';
import PauseSettingsModal from '../components/PauseSettingsModal';
import LevelUpOverlay from '../components/LevelUpOverlay';
import { getWeightedTopicList } from '../engine/mlModel';
import { triggerHaptic } from '../utils/haptics';
import {
  clearLinesChain,
  getBrickCells,
  getGhostRow,
  isGameOver,
  isValidPosition,
  lockBrick,
  tryRotate,
  type Grid,
} from '../engine/engine';
import {
  applySpeedPenalty,
  createFallingBrick,
  randomTetromino,
  type FallingBrick,
} from '../engine/bricks';
import { generateEquation, validateAnswer, type Equation } from '../engine/equations';
import { playSound, unlockAudio } from '../engine/audio';
import {
  CATEGORY_LABELS,
  COMBO_MULTIPLIER,
  COMBO_THRESHOLD,
  DIFFICULTY_LABELS,
  FREEZE_DURATION_MS,
  GRID_COLS,
  GRID_ROWS,
  HINT_SCORE_COST,
  LOCK_DELAY_MS,
  MAX_RETRIES,
  SCORE,
  FALL_INTERVAL_MS,
  XP_PER_CORRECT,
  XP_PER_ROW_CLEAR,
} from '../constants/config';
import { Colors, FontFamily, FontSize, Radius, Spacing } from '../constants/theme';
import {
  BackChevronIcon,
  DropIcon,
  FreezeIcon,
  GearIcon,
  HintIcon,
  RotateIcon,
} from '../components/Icons';

const MAX_FRAME_DELTA_SECONDS = 1 / 30;
const WRONG_FLASH_MS = 350;
const SPAWN_DELAY_MS = 100;

interface BurstCellData {
  id: string;
  row: number;
  col: number;
  color: string;
}

interface Simulation {
  grid: Grid;
  brick: FallingBrick | null;
  phase: 'idle' | 'playing' | 'paused' | 'answering' | 'gameover';
  fallAccumulatorMs: number;
  lockAccumulatorMs: number;
  spawnDelayMs: number;
  freezeRemainingMs: number;
  wrongFlashRemainingMs: number;
  correctCount: number;
  wrongCount: number;
  wrongAnswers: Array<Omit<WrongAnswerEntry, 'id'>>;
  pausedBySystem: boolean;
}

function makeSimulation(grid: Grid, brick: FallingBrick | null, phase: Simulation['phase']): Simulation {
  return {
    grid,
    brick,
    phase,
    fallAccumulatorMs: 0,
    lockAccumulatorMs: 0,
    spawnDelayMs: 0,
    freezeRemainingMs: 0,
    wrongFlashRemainingMs: 0,
    correctCount: 0,
    wrongCount: 0,
    wrongAnswers: [],
    pausedBySystem: false,
  };
}

function reportBackgroundFailure(label: string, operation: Promise<unknown>) {
  void operation.catch(error => console.error(`[Mathris] ${label} failed:`, error));
}

export default function GameScreen() {
  const router = useRouter();

  const headingFont = FontFamily.heading;
  const bodyFont = FontFamily.body;
  const monoBoldFont = FontFamily.monoBold;

  // Subscribe only to values used by the UI. Simulation state remains in refs.
  const phase = useGameStore(state => state.phase);
  const category = useGameStore(state => state.category);
  const difficulty = useGameStore(state => state.difficulty);
  const grid = useGameStore(state => state.grid);
  const currentBrick = useGameStore(state => state.currentBrick);
  const score = useGameStore(state => state.score);
  const level = useGameStore(state => state.level);
  const combo = useGameStore(state => state.combo);
  const isHotStreak = useGameStore(state => state.isHotStreak);
  const freezeTokens = useGameStore(state => state.freezeTokens);
  const hintTokens = useGameStore(state => state.hintTokens);
  const wrongAnswerFlash = useGameStore(state => state.wrongAnswerFlash);
  const [hintVisible, setHintVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [confirmExitOnOpen, setConfirmExitOnOpen] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [feedbackColor, setFeedbackColor] = useState(Colors.success);
  const [bursts, setBursts] = useState<BurstCellData[]>([]);
  const [levelUpActive, setLevelUpActive] = useState(false);
  const [tutorialVisible, setTutorialVisible] = useState(() => !useProgressStore.getState().gameplayTutorialSeen);
  const [swipeHintVisible, setSwipeHintVisible] = useState(() => !useProgressStore.getState().swipeHintSeen);
  const [boardLayout, setBoardLayout] = useState({ width: 0, height: 0 });
  const feedbackAnim = useRef(new Animated.Value(0)).current;

  const initialState = useGameStore.getState();
  const simulationRef = useRef<Simulation>(
    makeSimulation(initialState.grid, initialState.currentBrick, initialState.phase),
  );
  const frameRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);
  const mountedRef = useRef(false);
  const endedRef = useRef(false);
  const submissionCooldownUntilRef = useRef(0);
  const previousLevelRef = useRef(level);
  const burstIdRef = useRef(0);
  const timersRef = useRef(new Set<ReturnType<typeof setTimeout>>());
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stepRef = useRef<(deltaMs: number) => void>(() => {});
  const spawnBrickRef = useRef<() => void>(() => {});
  const endGameRef = useRef<() => void>(() => {});
  const levelUpRef = useRef(levelUpActive);
  levelUpRef.current = levelUpActive;
  const tutorialRef = useRef(tutorialVisible);
  tutorialRef.current = tutorialVisible;

  const publishBrick = useCallback((brick: FallingBrick | null) => {
    simulationRef.current.brick = brick;
    useGameStore.getState().setCurrentBrick(brick);
  }, []);

  const publishGrid = useCallback((nextGrid: Grid) => {
    simulationRef.current.grid = nextGrid;
    useGameStore.getState().setGrid(nextGrid);
  }, []);

  const addBurstTimeout = useCallback((callback: () => void, delay: number) => {
    const timer = setTimeout(() => {
      timersRef.current.delete(timer);
      callback();
    }, delay);
    timersRef.current.add(timer);
    return timer;
  }, []);

  const triggerBurstAnimation = useCallback((cells: Array<{ row: number; col: number }>, color: string) => {
    if (cells.length === 0) return;
    const newBursts = cells.map(({ row, col }) => ({
      id: `burst-${++burstIdRef.current}`,
      row,
      col,
      color,
    }));
    const ids = new Set(newBursts.map(burst => burst.id));
    setBursts(previous => [...previous, ...newBursts]);
    addBurstTimeout(() => {
      setBursts(previous => previous.filter(burst => !ids.has(burst.id)));
    }, 450);
  }, [addBurstTimeout]);

  const showFeedback = useCallback((message: string, color: string) => {
    setFeedbackMsg(message);
    setFeedbackColor(color);
    feedbackAnim.stopAnimation();
    feedbackAnim.setValue(1);
    Animated.timing(feedbackAnim, {
      toValue: 0,
      duration: 1500,
      useNativeDriver: true,
    }).start();
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => {
      feedbackTimerRef.current = null;
      setFeedbackMsg(null);
    }, 1500);
  }, [feedbackAnim]);

  const awardPoints = useCallback((basePoints: number) => {
    const currentCombo = useGameStore.getState().combo;
    const multiplier = currentCombo >= COMBO_THRESHOLD ? COMBO_MULTIPLIER : 1;
    const points = basePoints * multiplier;
    useGameStore.getState().addScore(points);
    return points;
  }, []);

  const endGame = useCallback(async () => {
    if (endedRef.current) return;
    endedRef.current = true;

    const simulation = simulationRef.current;
    simulation.phase = 'gameover';
    simulation.spawnDelayMs = 0;
    simulation.freezeRemainingMs = 0;
    useGameStore.getState().setPhase('gameover');
    triggerHaptic('game-over');
    void playSound('gameover');

    const totalAnswers = simulation.correctCount + simulation.wrongCount;
    const accuracy = totalAnswers > 0 ? simulation.correctCount / totalAnswers : 0;
    const finalGame = useGameStore.getState();
    const finalScore = finalGame.score;
    useProgressStore.getState().setLastSessionWrongAnswers(simulation.wrongAnswers);

    try {
      const progress = useProgressStore.getState();
      await Promise.all([
        progress.recordSession(finalScore, accuracy).catch(error => {
          console.error('[Mathris] Could not save game session:', error);
        }),
        progress.submitHighScore(finalGame.category, finalGame.difficulty, finalScore).catch(error => {
          console.error('[Mathris] Could not save personal high score:', error);
        }),
      ]);
    } finally {
      router.replace('/review');
    }
  }, [router]);
  endGameRef.current = () => { void endGame(); };

  const spawnBrick = useCallback(() => {
    const simulation = simulationRef.current;
    if (simulation.phase !== 'playing' || endedRef.current) return;

    const state = useGameStore.getState();
    const progress = useProgressStore.getState();
    const baseInterval = FALL_INTERVAL_MS[state.category][state.difficulty];
    let equation: Equation;

    if (state.practiceTopic) {
      equation = generateEquation(state.category, state.difficulty, state.practiceTopic);
    } else if (progress.adaptiveModeEnabled) {
      const weightedTopics = getWeightedTopicList(state.category, state.difficulty, progress.masteryByTopic);
      if (weightedTopics.length > 0) {
        let remainingWeight = Math.random() * weightedTopics.reduce((sum, item) => sum + item.weight, 0);
        let topic = weightedTopics[0].topic;
        for (const item of weightedTopics) {
          remainingWeight -= item.weight;
          if (remainingWeight <= 0) {
            topic = item.topic;
            break;
          }
        }
        equation = generateEquation(state.category, state.difficulty, topic);
      } else {
        equation = generateEquation(state.category, state.difficulty);
      }
    } else {
      equation = generateEquation(state.category, state.difficulty);
    }

    const tetromino = randomTetromino(state.category);
    const maxStartCol = GRID_COLS - tetromino.matrix.length;
    const columns = Array.from({ length: maxStartCol + 1 }, (_, index) => index);
    for (let index = columns.length - 1; index > 0; index--) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [columns[index], columns[swapIndex]] = [columns[swapIndex], columns[index]];
    }

    const pieceId = `piece-${Date.now()}-${++burstIdRef.current}`;
    let brick: FallingBrick | null = null;
    for (const startCol of columns) {
      const candidate = createFallingBrick(tetromino, equation, startCol, baseInterval, pieceId);
      if (isValidPosition(simulation.grid, candidate)) {
        brick = candidate;
        break;
      }
    }

    if (!brick) {
      endGameRef.current();
      return;
    }

    simulation.fallAccumulatorMs = 0;
    publishBrick(brick);
  }, [publishBrick]);
  spawnBrickRef.current = spawnBrick;

  const lockCurrentBrick = useCallback(() => {
    const simulation = simulationRef.current;
    const brick = simulation.brick;
    if (!brick || simulation.phase !== 'playing') return;

    const lockedGrid = lockBrick(simulation.grid, brick, brick.pieceId);
    const result = clearLinesChain(lockedGrid);
    publishGrid(result.grid);
    publishBrick(null);
    simulation.fallAccumulatorMs = 0;
    void playSound('lock');
    triggerHaptic('miss');

    if (result.linesCleared > 0) {
      void playSound('clear');
      setTimeout(() => triggerHaptic('clear'), 120);
      awardPoints(SCORE.rowClearMulti(result.linesCleared));
      useGameStore.getState().incrementLines(result.linesCleared);
      reportBackgroundFailure('Row-clear XP', useProgressStore.getState().addXP(result.linesCleared * XP_PER_ROW_CLEAR));
      triggerBurstAnimation(result.clearedCellPositions, Colors.white);
    }

    if (isGameOver(result.grid)) {
      endGameRef.current();
    } else {
      simulation.spawnDelayMs = SPAWN_DELAY_MS;
    }
  }, [awardPoints, publishBrick, publishGrid, triggerBurstAnimation]);

  const stepSimulation = useCallback((deltaMs: number) => {
    const simulation = simulationRef.current;
    if (simulation.phase !== 'playing' || levelUpRef.current || tutorialRef.current || endedRef.current) return;

    if (simulation.wrongFlashRemainingMs > 0) {
      simulation.wrongFlashRemainingMs = Math.max(0, simulation.wrongFlashRemainingMs - deltaMs);
      if (simulation.wrongFlashRemainingMs === 0) {
        useGameStore.getState().setWrongAnswerFlash(false);
      }
    }

    if (simulation.freezeRemainingMs > 0) {
      simulation.freezeRemainingMs = Math.max(0, simulation.freezeRemainingMs - deltaMs);
      if (simulation.freezeRemainingMs === 0 && simulation.brick) {
        publishBrick({ ...simulation.brick, frozen: false });
      }
      if (simulation.freezeRemainingMs > 0) return;
    }

    if (simulation.spawnDelayMs > 0) {
      simulation.spawnDelayMs = Math.max(0, simulation.spawnDelayMs - deltaMs);
      if (simulation.spawnDelayMs === 0) spawnBrickRef.current();
      return;
    }

    const brick = simulation.brick;
    if (!brick) {
      spawnBrickRef.current();
      return;
    }

    if (!isValidPosition(simulation.grid, brick, 1, 0)) {
      simulation.lockAccumulatorMs += deltaMs;
      if (simulation.lockAccumulatorMs >= LOCK_DELAY_MS) lockCurrentBrick();
      return;
    }

    simulation.lockAccumulatorMs = 0;
    simulation.fallAccumulatorMs += deltaMs;
    let steps = 0;
    while (simulation.brick && steps < GRID_ROWS && simulation.fallAccumulatorMs >= simulation.brick.fallInterval) {
      simulation.fallAccumulatorMs -= simulation.brick.fallInterval;
      steps++;
      const current = simulation.brick;
      if (isValidPosition(simulation.grid, current, 1, 0)) {
        publishBrick({ ...current, row: current.row + 1 });
      } else {
        simulation.lockAccumulatorMs = 0;
        break;
      }
    }
  }, [lockCurrentBrick, publishBrick]);
  stepRef.current = stepSimulation;

  useEffect(() => {
    if (level > previousLevelRef.current && phase === 'playing') {
      setLevelUpActive(true);
    }
    previousLevelRef.current = level;
  }, [level, phase]);

  // One animation loop owns all game timing. Grid collision is checked once per
  // cell of movement, so a fast frame cannot skip through an occupied cell.
  useEffect(() => {
    const state = useGameStore.getState();
    const simulation = simulationRef.current;

    if (state.phase === 'idle' || state.phase === 'gameover') {
      useProgressStore.getState().clearLastGameHighScoreNotice();
      Object.assign(simulation, makeSimulation(state.grid, null, 'playing'));
      endedRef.current = false;
      submissionCooldownUntilRef.current = 0;
      useProgressStore.getState().setLastSessionWrongAnswers([]);
      state.setPhase('playing');
      spawnBrickRef.current();
    } else {
      simulation.grid = state.grid;
      simulation.brick = state.currentBrick;
      simulation.phase = state.phase;
    }

    mountedRef.current = true;
    lastFrameTimeRef.current = null;
    const animate = (timestamp: number) => {
      if (!mountedRef.current) return;
      const previous = lastFrameTimeRef.current;
      const deltaSeconds = previous === null
        ? 0
        : Math.min((timestamp - previous) / 1000, MAX_FRAME_DELTA_SECONDS);
      lastFrameTimeRef.current = timestamp;
      stepRef.current(deltaSeconds * 1000);
      frameRef.current = requestAnimationFrame(animate);
    };
    frameRef.current = requestAnimationFrame(animate);

    return () => {
      mountedRef.current = false;
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      lastFrameTimeRef.current = null;
      for (const timer of timersRef.current) clearTimeout(timer);
      timersRef.current.clear();
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
      feedbackAnim.stopAnimation();
    };
  }, [feedbackAnim]);

  // Pause for native app backgrounding and for hidden Expo Web tabs.
  useEffect(() => {
    const pause = () => {
      const simulation = simulationRef.current;
      if (simulation.phase !== 'playing') return;
      simulation.phase = 'paused';
      simulation.pausedBySystem = true;
      lastFrameTimeRef.current = null;
      useGameStore.getState().setPhase('paused');
    };
    const resume = () => {
      const simulation = simulationRef.current;
      if (!simulation.pausedBySystem || simulation.phase !== 'paused') return;
      simulation.phase = 'playing';
      simulation.pausedBySystem = false;
      lastFrameTimeRef.current = null;
      useGameStore.getState().setPhase('playing');
    };

    const subscription = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') resume();
      else pause();
    });

    if (Platform.OS === 'web') {
      const onVisibilityChange = () => {
        if (document.visibilityState === 'hidden') pause();
        else resume();
      };
      document.addEventListener('visibilitychange', onVisibilityChange);
      return () => {
        subscription.remove();
        document.removeEventListener('visibilitychange', onVisibilityChange);
      };
    }

    return () => subscription.remove();
  }, []);

  // Expo Web generates the viewport tag; tighten it while the game is mounted
  // and restore the document after leaving the gameplay screen.
  useEffect(() => {
    if (Platform.OS !== 'web') return;

    const existingMeta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    const viewportMeta = existingMeta ?? document.createElement('meta');
    const oldViewportContent = existingMeta?.getAttribute('content') ?? null;
    if (!existingMeta) {
      viewportMeta.name = 'viewport';
      document.head.appendChild(viewportMeta);
    }
    viewportMeta.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';

    const htmlStyle = document.documentElement.style;
    const bodyStyle = document.body.style;
    const oldHtmlCssText = htmlStyle.cssText;
    const oldBodyCssText = bodyStyle.cssText;

    htmlStyle.height = '100%';
    htmlStyle.overscrollBehavior = 'none';
    bodyStyle.height = '100dvh';
    bodyStyle.minHeight = '100dvh';
    bodyStyle.overflow = 'hidden';
    bodyStyle.overscrollBehavior = 'none';
    bodyStyle.setProperty('touch-action', 'none');
    bodyStyle.setProperty('user-select', 'none');
    bodyStyle.setProperty('-webkit-user-select', 'none');
    bodyStyle.setProperty('-webkit-touch-callout', 'none');

    const preventContextMenu = (event: Event) => event.preventDefault();
    document.addEventListener('contextmenu', preventContextMenu);

    return () => {
      document.removeEventListener('contextmenu', preventContextMenu);
      if (existingMeta) {
        if (oldViewportContent === null) viewportMeta.removeAttribute('content');
        else viewportMeta.content = oldViewportContent;
      } else {
        viewportMeta.remove();
      }
      htmlStyle.cssText = oldHtmlCssText;
      bodyStyle.cssText = oldBodyCssText;
    };
  }, []);

  const handleAnswer = useCallback((input: string) => {
    const simulation = simulationRef.current;
    if (simulation.phase !== 'playing' || levelUpRef.current || tutorialRef.current || !simulation.brick) return;
    const now = Date.now();
    if (now < submissionCooldownUntilRef.current) return;
    submissionCooldownUntilRef.current = now + 120;
    void unlockAudio();

    const brick = simulation.brick;
    if (validateAnswer(brick.equation, input)) {
      // Consume synchronously before awarding anything; repeated taps see null.
      publishBrick(null);
      simulation.spawnDelayMs = SPAWN_DELAY_MS;
      simulation.fallAccumulatorMs = 0;
      simulation.correctCount++;
      triggerHaptic('success');
      triggerBurstAnimation(getBrickCells(brick), brick.tetromino.color);
      useGameStore.getState().incrementCombo();
      useGameStore.getState().incrementCorrectCount();
      const points = awardPoints(SCORE.lockCorrect);
      reportBackgroundFailure('Correct-answer record', useProgressStore.getState().recordCorrect(brick.equation.topic));
      reportBackgroundFailure('Correct-answer XP', useProgressStore.getState().addXP(XP_PER_CORRECT));
      showFeedback(`✓ Nice! +${points}`, Colors.success);
      void playSound('clear');
      return;
    }

    simulation.wrongCount++;
    triggerHaptic('wrong');
    useGameStore.getState().resetCombo();
    useGameStore.getState().setWrongAnswerFlash(true);
    simulation.wrongFlashRemainingMs = WRONG_FLASH_MS;
    const wrongEntry: Omit<WrongAnswerEntry, 'id'> = {
      equation: brick.equation.display,
      userAnswer: input,
      correctAnswer: brick.equation.answer,
      topic: brick.equation.topic,
      category: brick.equation.category,
      difficulty: brick.equation.difficulty,
      timestamp: now,
    };
    simulation.wrongAnswers.push(wrongEntry);
    reportBackgroundFailure('Wrong-answer record', useProgressStore.getState().recordWrong(wrongEntry));
    if (brick.retries < MAX_RETRIES) publishBrick(applySpeedPenalty(brick));
    showFeedback('✗ Try again!', Colors.danger);
    void playSound('wrong');
  }, [awardPoints, publishBrick, showFeedback, triggerBurstAnimation]);

  const dismissSwipeHint = useCallback(() => {
    setSwipeHintVisible(current => {
      if (!current) return false;
      reportBackgroundFailure('Swipe hint preference', useProgressStore.getState().markSwipeHintSeen());
      return false;
    });
  }, []);

  const rotateBrick = useCallback(() => {
    const simulation = simulationRef.current;
    if (simulation.phase !== 'playing' || levelUpRef.current || tutorialRef.current || !simulation.brick) return;
    void unlockAudio();
    triggerHaptic('impact');
    dismissSwipeHint();
    const rotated = tryRotate(simulation.grid, simulation.brick);
    if (rotated) {
      simulation.lockAccumulatorMs = 0;
      publishBrick(rotated);
    }
  }, [dismissSwipeHint, publishBrick]);

  const hardDrop = useCallback(() => {
    const simulation = simulationRef.current;
    if (simulation.phase !== 'playing' || levelUpRef.current || tutorialRef.current || !simulation.brick) return;
    void unlockAudio();
    triggerHaptic('impact');
    dismissSwipeHint();
    const landingRow = getGhostRow(simulation.grid, simulation.brick);
    simulation.brick = { ...simulation.brick, row: landingRow };
    useGameStore.getState().setCurrentBrick(simulation.brick);
    lockCurrentBrick();
  }, [dismissSwipeHint, lockCurrentBrick]);

  const handleFreeze = useCallback(() => {
    const simulation = simulationRef.current;
    if (
      simulation.phase !== 'playing' || levelUpRef.current || tutorialRef.current ||
      useGameStore.getState().freezeTokens <= 0 || simulation.freezeRemainingMs > 0 || !simulation.brick
    ) return;
    void unlockAudio();
    triggerHaptic('impact');
    useGameStore.getState().useFreeze();
    simulation.freezeRemainingMs = FREEZE_DURATION_MS;
    publishBrick({ ...simulation.brick, frozen: true });
    void playSound('freeze');
  }, [publishBrick]);

  const handleHint = useCallback(() => {
    const simulation = simulationRef.current;
    if (
      simulation.phase !== 'playing' || levelUpRef.current || tutorialRef.current ||
      useGameStore.getState().hintTokens <= 0 || !simulation.brick
    ) return;
    void unlockAudio();
    triggerHaptic('impact');
    useGameStore.getState().useHint();
    useGameStore.getState().addScore(-HINT_SCORE_COST);
    void playSound('hint');
    setHintVisible(true);
  }, []);

  const handleDismissTutorial = useCallback(() => {
    triggerHaptic('impact');
    setTutorialVisible(false);
    reportBackgroundFailure('Tutorial preference', useProgressStore.getState().markGameplayTutorialSeen());
  }, []);

  const handleCloseLevelUp = useCallback(() => {
    setLevelUpActive(false);
    triggerHaptic('impact');
  }, []);

  const handleExit = useCallback(() => {
    triggerHaptic('impact');
    const simulation = simulationRef.current;
    simulation.phase = 'paused';
    useGameStore.getState().setPhase('paused');
    router.back();
  }, [router]);

  const handleOpenSettings = useCallback(() => {
    simulationRef.current.phase = 'paused';
    useGameStore.getState().setPhase('paused');
    setConfirmExitOnOpen(false);
    setSettingsVisible(true);
  }, []);

  const handleOpenExitConfirm = useCallback(() => {
    simulationRef.current.phase = 'paused';
    useGameStore.getState().setPhase('paused');
    setConfirmExitOnOpen(true);
    setSettingsVisible(true);
  }, []);

  const handleResume = useCallback(() => {
    simulationRef.current.phase = 'playing';
    useGameStore.getState().setPhase('playing');
    setSettingsVisible(false);
    setConfirmExitOnOpen(false);
  }, []);

  const controlsRef = useRef({ rotateBrick, hardDrop });
  controlsRef.current = { rotateBrick, hardDrop };
  const boardPanResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_event, gesture) =>
      Math.abs(gesture.dx) > 12 || Math.abs(gesture.dy) > 12,
    onPanResponderRelease: (_event, gesture) => {
      if (Math.abs(gesture.dy) > Math.abs(gesture.dx) && gesture.dy > 32) {
        controlsRef.current.hardDrop();
      } else if (Math.abs(gesture.dy) > Math.abs(gesture.dx) && gesture.dy < -32) {
        controlsRef.current.rotateBrick();
      }
    },
  }), []);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.isContentEditable || ['INPUT', 'TEXTAREA'].includes(target?.tagName ?? '')) return;
      const key = event.key.toLowerCase();
      const controls = controlsRef.current;
      if (key === 'arrowup' || key === 'w') controls.rotateBrick();
      else if (key === 'arrowdown' || key === ' ') controls.hardDrop();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={handleOpenExitConfirm} style={styles.iconHeaderBtn} accessibilityLabel="Exit game" activeOpacity={0.75}>
          <BackChevronIcon size={22} color={Colors.offWhite} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { fontFamily: FontFamily.headingMedium }]} numberOfLines={1}>
          {CATEGORY_LABELS[category]} · {DIFFICULTY_LABELS[difficulty]}
        </Text>
        <TouchableOpacity onPress={handleOpenSettings} style={styles.iconHeaderBtn} accessibilityLabel="Pause and settings" activeOpacity={0.75}>
          <GearIcon size={21} color={Colors.primaryLight} />
        </TouchableOpacity>
      </View>

      <HUD
        score={score}
        level={level}
        combo={combo}
        isHotStreak={isHotStreak}
      />

      <View style={styles.chalkStrip}>
        <Text
          style={[styles.chalkEquation, { fontFamily: monoBoldFont }]}
          numberOfLines={category === 'systems' ? 2 : 1}
          adjustsFontSizeToFit
          minimumFontScale={0.72}
          ellipsizeMode="clip"
        >
          {currentBrick?.equation.display ?? '—'}
        </Text>
      </View>

      <View
        style={styles.boardWrapper}
        onLayout={event => {
          const { width: nextWidth, height: nextHeight } = event.nativeEvent.layout;
          setBoardLayout(previous => (
            previous.width === nextWidth && previous.height === nextHeight
              ? previous
              : { width: nextWidth, height: nextHeight }
          ));
        }}
        {...boardPanResponder.panHandlers}
      >
        <GameBoard
          grid={grid}
          currentBrick={currentBrick}
          wrongFlash={wrongAnswerFlash}
          bursts={bursts}
          width={boardLayout.width}
          height={boardLayout.height}
        />

        {feedbackMsg && (
          <Animated.View style={[styles.feedbackBanner, { opacity: feedbackAnim, borderColor: feedbackColor }]}>
            <Text style={[styles.feedbackText, { fontFamily: headingFont }]}>{feedbackMsg}</Text>
          </Animated.View>
        )}

        {swipeHintVisible && !tutorialVisible && (
          <TouchableOpacity
            style={styles.swipeHintPill}
            onPress={dismissSwipeHint}
            activeOpacity={0.85}
          >
            <Text style={[styles.swipeHintText, { fontFamily: bodyFont }]}>
              Swipe ↑ rotate · ↓ drop · lanes auto-place
            </Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.controlsRow}>
        <View style={styles.controlsGroup}>
          <TouchableOpacity style={styles.controlBtn} onPress={rotateBrick} accessibilityLabel="Rotate falling piece" activeOpacity={0.75}>
            <RotateIcon size={22} color={Colors.offWhite} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.controlBtn} onPress={hardDrop} accessibilityLabel="Drop piece now" activeOpacity={0.75}>
            <DropIcon size={22} color={Colors.offWhite} />
          </TouchableOpacity>
        </View>

        <View style={styles.powerGroup}>
          <TouchableOpacity
            style={[styles.powerBtn, freezeTokens === 0 && styles.powerBtnDim]}
            onPress={handleFreeze}
            disabled={freezeTokens === 0}
            activeOpacity={0.75}
            accessibilityLabel={`Freeze, ${freezeTokens} left`}
          >
            <FreezeIcon size={20} color={Colors.brickI} />
            <Text style={[styles.powerLabel, { fontFamily: FontFamily.headingMedium }]}>Freeze</Text>
            <View style={styles.countBadge}>
              <Text style={[styles.countBadgeText, { fontFamily: monoBoldFont }]}>{freezeTokens}</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.powerBtn, hintTokens === 0 && styles.powerBtnDim]}
            onPress={handleHint}
            disabled={hintTokens === 0}
            activeOpacity={0.75}
            accessibilityLabel={`Hint, ${hintTokens} left`}
          >
            <HintIcon size={20} color={Colors.streak} />
            <Text style={[styles.powerLabel, { fontFamily: FontFamily.headingMedium }]}>Hint</Text>
            <View style={styles.countBadge}>
              <Text style={[styles.countBadgeText, { fontFamily: monoBoldFont }]}>{hintTokens}</Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      <Keypad
        category={category}
        correctAnswer={currentBrick?.equation.answer ?? ''}
        onSubmit={handleAnswer}
        disabled={phase !== 'playing' || levelUpActive || tutorialVisible || !currentBrick}
      />

      {tutorialVisible && (
        <View style={styles.tutorialOverlay}>
          <View style={styles.tutorialCard}>
            <Text style={[styles.tutorialEyebrow, { fontFamily: monoBoldFont }]}>HOW TO PLAY</Text>
            <Text style={[styles.tutorialTitle, { fontFamily: headingFont }]}>Quick controls</Text>
            <View style={styles.tutorialItems}>
              <Text style={[styles.tutorialItem, { fontFamily: bodyFont }]}>
                <Text style={{ fontFamily: FontFamily.headingMedium, color: Colors.white }}>Auto-submit: </Text>
                No submit button — typing the right answer clears the brick right away.
              </Text>
              <Text style={[styles.tutorialItem, { fontFamily: bodyFont }]}>
                <Text style={{ fontFamily: FontFamily.headingMedium, color: Colors.white }}>Rotate & drop: </Text>
                Swipe up or tap ↻ to rotate, swipe down or tap ▼ to drop. Bricks pick a lane automatically.
              </Text>
              <Text style={[styles.tutorialItem, { fontFamily: bodyFont }]}>
                <Text style={{ fontFamily: FontFamily.headingMedium, color: Colors.white }}>Power-ups: </Text>
                Freeze pauses the fall for 10s. Hint reveals steps (−{HINT_SCORE_COST} pts).
              </Text>
            </View>
            <TouchableOpacity style={styles.tutorialBtn} onPress={handleDismissTutorial} activeOpacity={0.85}>
              <Text style={[styles.tutorialBtnText, { fontFamily: headingFont }]}>Got it</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <HintModal
        visible={hintVisible}
        hints={currentBrick?.equation.hints ?? []}
        scoreDeduction={HINT_SCORE_COST}
        onClose={() => setHintVisible(false)}
      />

      <PauseSettingsModal
        visible={settingsVisible}
        confirmExitOnOpen={confirmExitOnOpen}
        onResume={handleResume}
        onExit={handleExit}
      />

      {levelUpActive && <LevelUpOverlay newLevel={level} onClose={handleCloseLevelUp} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg, paddingBottom: Spacing.xs },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    gap: Spacing.sm,
  },
  iconHeaderBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.bgSurface,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    color: Colors.white,
    fontSize: FontSize.md,
    letterSpacing: 0.4,
  },
  boardWrapper: {
    flex: 1,
    minHeight: 0,
    alignSelf: 'stretch',
    marginHorizontal: Spacing.sm,
    marginVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  chalkStrip: {
    backgroundColor: Colors.bgCard,
    marginHorizontal: Spacing.sm,
    paddingVertical: 7,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    borderWidth: 1.5,
    borderColor: Colors.primary,
  },
  chalkEquation: {
    width: '100%',
    color: Colors.white,
    fontSize: FontSize.xl,
    lineHeight: FontSize.xl + 4,
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  feedbackBanner: {
    position: 'absolute',
    top: 10,
    alignSelf: 'center',
    backgroundColor: Colors.bgCard,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs + 2,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    zIndex: 20,
  },
  feedbackText: { color: Colors.white, fontSize: FontSize.sm },
  swipeHintPill: {
    position: 'absolute',
    bottom: 8,
    alignSelf: 'center',
    backgroundColor: 'rgba(23, 27, 38, 0.9)',
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    zIndex: 15,
  },
  swipeHintText: {
    color: Colors.offWhite,
    fontSize: FontSize.xs,
    letterSpacing: 0.2,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    marginTop: 4,
    marginBottom: 6,
    alignItems: 'center',
  },
  controlsGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  controlBtn: {
    width: 50,
    height: 48,
    backgroundColor: Colors.bgSurface,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.bgBorder,
  },
  powerGroup: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  powerBtn: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.bgSurface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
    paddingHorizontal: Spacing.sm,
    position: 'relative',
  },
  powerBtnDim: { opacity: 0.4 },
  powerLabel: { color: Colors.white, fontSize: FontSize.sm },
  countBadge: {
    position: 'absolute',
    top: -6,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    borderWidth: 1.5,
    borderColor: Colors.bg,
  },
  countBadgeText: {
    color: Colors.bg,
    fontSize: 10,
    lineHeight: 12,
  },
  tutorialOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(10, 13, 22, 0.84)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    zIndex: 50,
  },
  tutorialCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.xl,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  tutorialEyebrow: {
    color: Colors.primaryLight,
    fontSize: FontSize.xs,
    letterSpacing: 1.6,
  },
  tutorialTitle: {
    color: Colors.white,
    fontSize: FontSize.xxl,
    marginTop: -Spacing.xs,
  },
  tutorialItems: {
    gap: Spacing.sm,
  },
  tutorialItem: {
    color: Colors.offWhite,
    fontSize: FontSize.sm,
    lineHeight: 20,
  },
  tutorialBtn: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.xs,
  },
  tutorialBtnText: {
    color: Colors.bg,
    fontSize: FontSize.md,
  },
});
