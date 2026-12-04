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
import { useProgressStore, useFontFamily } from '../store/progressStore';
import type { WrongAnswerEntry } from '../data/repository';
import GameBoard from '../components/GameBoard';
import Keypad from '../components/Keypad';
import HUD from '../components/HUD';
import HintModal from '../components/HintModal';
import LevelUpOverlay from '../components/LevelUpOverlay';
import { getWeightedTopicList } from '../engine/mlModel';
import { triggerSuccessHaptic, triggerErrorHaptic, triggerImpactHaptic } from '../utils/haptics';
import {
  applyGridGravity,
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
  COMBO_MULTIPLIER,
  COMBO_THRESHOLD,
  FREEZE_DURATION_MS,
  GRID_COLS,
  GRID_ROWS,
  HINT_SCORE_COST,
  LOCK_DELAY_MS,
  MAX_RETRIES,
  SCORE,
  TICK_INTERVAL_MS,
  XP_PER_CORRECT,
  XP_PER_ROW_CLEAR,
} from '../constants/config';
import { Colors, FontSize, Radius, Spacing } from '../constants/theme';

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

  const headingFont = useFontFamily('heading');
  const bodyFont = useFontFamily('body');
  const monoBoldFont = useFontFamily('monoBold');

  // Subscribe only to values used by the UI. Simulation state remains in refs.
  const phase = useGameStore(state => state.phase);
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
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [feedbackColor, setFeedbackColor] = useState(Colors.success);
  const [bursts, setBursts] = useState<BurstCellData[]>([]);
  const [levelUpActive, setLevelUpActive] = useState(false);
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
    void playSound('gameover');

    const totalAnswers = simulation.correctCount + simulation.wrongCount;
    const accuracy = totalAnswers > 0 ? simulation.correctCount / totalAnswers : 0;
    const finalScore = useGameStore.getState().score;
    useProgressStore.getState().setLastSessionWrongAnswers(simulation.wrongAnswers);

    try {
      await useProgressStore.getState().recordSession(finalScore, accuracy);
    } catch (error) {
      console.error('[Mathris] Could not save game session:', error);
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
    const baseInterval = TICK_INTERVAL_MS[state.difficulty];
    let equation: Equation;

    if (state.practiceTopic) {
      equation = generateEquation(state.difficulty, state.practiceTopic);
    } else if (progress.adaptiveModeEnabled) {
      const weightedTopics = getWeightedTopicList(state.difficulty, progress.masteryByTopic);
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
        equation = generateEquation(state.difficulty, topic as Parameters<typeof generateEquation>[1]);
      } else {
        equation = generateEquation(state.difficulty);
      }
    } else {
      equation = generateEquation(state.difficulty);
    }

    const tetromino = randomTetromino();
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

    if (result.linesCleared > 0) {
      void playSound('clear');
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
    if (simulation.phase !== 'playing' || levelUpRef.current || endedRef.current) return;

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
    if (simulation.phase !== 'playing' || levelUpRef.current || !simulation.brick) return;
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
      triggerSuccessHaptic();
      triggerBurstAnimation(getBrickCells(brick), brick.tetromino.color);
      useGameStore.getState().incrementCombo();
      useGameStore.getState().incrementCorrectCount();
      const points = awardPoints(SCORE.lockCorrect);
      reportBackgroundFailure('Correct-answer record', useProgressStore.getState().recordCorrect(brick.equation.topic));
      reportBackgroundFailure('Correct-answer XP', useProgressStore.getState().addXP(XP_PER_CORRECT));
      showFeedback(`✓ Solved in Air! +${points}`, Colors.success);
      void playSound('clear');
      return;
    }

    let matchingPieceId: string | null = null;
    let matchingColor = Colors.primary;
    let matchingTopic: string | null = null;
    for (let row = 0; row < GRID_ROWS && matchingPieceId === null; row++) {
      for (let col = 0; col < GRID_COLS; col++) {
        const cell = simulation.grid[row][col];
        if (cell && validateAnswer(cell.equation, input)) {
          matchingPieceId = cell.pieceId;
          matchingColor = cell.color;
          matchingTopic = cell.equation.topic;
          break;
        }
      }
    }

    if (matchingPieceId && matchingTopic) {
      triggerSuccessHaptic();
      const cellsToBurst: Array<{ row: number; col: number }> = [];
      const nextGrid = simulation.grid.map((gridRow, row) => gridRow.map((cell, col) => {
        if (cell?.pieceId === matchingPieceId) {
          cellsToBurst.push({ row, col });
          return null;
        }
        return cell;
      }));
      triggerBurstAnimation(cellsToBurst, matchingColor);
      useGameStore.getState().incrementCombo();
      useGameStore.getState().incrementCorrectCount();
      simulation.correctCount++;
      const points = awardPoints(5);
      reportBackgroundFailure('Correct-answer record', useProgressStore.getState().recordCorrect(matchingTopic));
      reportBackgroundFailure('Correct-answer XP', useProgressStore.getState().addXP(3));
      showFeedback(`✓ Solved on Ground! +${points}`, Colors.success);
      void playSound('clear');

      const collapsedGrid = applyGridGravity(nextGrid);
      const result = clearLinesChain(collapsedGrid);
      publishGrid(result.grid);
      if (result.linesCleared > 0) {
        void playSound('clear');
        awardPoints(SCORE.rowClearMulti(result.linesCleared));
        useGameStore.getState().incrementLines(result.linesCleared);
        reportBackgroundFailure('Row-clear XP', useProgressStore.getState().addXP(result.linesCleared * XP_PER_ROW_CLEAR));
        triggerBurstAnimation(result.clearedCellPositions, Colors.white);
      }
      return;
    }

    simulation.wrongCount++;
    triggerErrorHaptic();
    useGameStore.getState().resetCombo();
    useGameStore.getState().setWrongAnswerFlash(true);
    simulation.wrongFlashRemainingMs = WRONG_FLASH_MS;
    const wrongEntry: Omit<WrongAnswerEntry, 'id'> = {
      equation: brick.equation.display,
      userAnswer: input,
      correctAnswer: brick.equation.answer,
      topic: brick.equation.topic,
      difficulty: brick.equation.difficulty,
      timestamp: now,
    };
    simulation.wrongAnswers.push(wrongEntry);
    reportBackgroundFailure('Wrong-answer record', useProgressStore.getState().recordWrong(wrongEntry));
    if (brick.retries < MAX_RETRIES) publishBrick(applySpeedPenalty(brick));
    showFeedback('✗ No matching equation!', Colors.danger);
    void playSound('wrong');
  }, [awardPoints, publishBrick, publishGrid, showFeedback, triggerBurstAnimation]);

  const moveLeft = useCallback(() => {
    const simulation = simulationRef.current;
    if (simulation.phase !== 'playing' || levelUpRef.current || !simulation.brick) return;
    void unlockAudio();
    triggerImpactHaptic();
    if (isValidPosition(simulation.grid, simulation.brick, 0, -1)) {
      simulation.lockAccumulatorMs = 0;
      publishBrick({ ...simulation.brick, col: simulation.brick.col - 1 });
    }
  }, [publishBrick]);

  const moveRight = useCallback(() => {
    const simulation = simulationRef.current;
    if (simulation.phase !== 'playing' || levelUpRef.current || !simulation.brick) return;
    void unlockAudio();
    triggerImpactHaptic();
    if (isValidPosition(simulation.grid, simulation.brick, 0, 1)) {
      simulation.lockAccumulatorMs = 0;
      publishBrick({ ...simulation.brick, col: simulation.brick.col + 1 });
    }
  }, [publishBrick]);

  const rotateBrick = useCallback(() => {
    const simulation = simulationRef.current;
    if (simulation.phase !== 'playing' || levelUpRef.current || !simulation.brick) return;
    void unlockAudio();
    triggerImpactHaptic();
    const rotated = tryRotate(simulation.grid, simulation.brick);
    if (rotated) {
      simulation.lockAccumulatorMs = 0;
      publishBrick(rotated);
    }
  }, [publishBrick]);

  const hardDrop = useCallback(() => {
    const simulation = simulationRef.current;
    if (simulation.phase !== 'playing' || levelUpRef.current || !simulation.brick) return;
    void unlockAudio();
    triggerImpactHaptic();
    const landingRow = getGhostRow(simulation.grid, simulation.brick);
    simulation.brick = { ...simulation.brick, row: landingRow };
    useGameStore.getState().setCurrentBrick(simulation.brick);
    lockCurrentBrick();
  }, [lockCurrentBrick]);

  const handleFreeze = useCallback(() => {
    const simulation = simulationRef.current;
    if (
      simulation.phase !== 'playing' || levelUpRef.current ||
      useGameStore.getState().freezeTokens <= 0 || simulation.freezeRemainingMs > 0 || !simulation.brick
    ) return;
    void unlockAudio();
    triggerImpactHaptic();
    useGameStore.getState().useFreeze();
    simulation.freezeRemainingMs = FREEZE_DURATION_MS;
    publishBrick({ ...simulation.brick, frozen: true });
    void playSound('freeze');
  }, [publishBrick]);

  const handleHint = useCallback(() => {
    const simulation = simulationRef.current;
    if (
      simulation.phase !== 'playing' || levelUpRef.current ||
      useGameStore.getState().hintTokens <= 0 || !simulation.brick
    ) return;
    void unlockAudio();
    triggerImpactHaptic();
    useGameStore.getState().useHint();
    useGameStore.getState().addScore(-HINT_SCORE_COST);
    void playSound('hint');
    setHintVisible(true);
  }, []);

  const handleCloseLevelUp = useCallback(() => {
    setLevelUpActive(false);
    triggerImpactHaptic();
  }, []);

  const handleExit = useCallback(() => {
    triggerImpactHaptic();
    const simulation = simulationRef.current;
    simulation.phase = 'paused';
    useGameStore.getState().setPhase('paused');
    router.back();
  }, [router]);

  const controlsRef = useRef({ moveLeft, moveRight, rotateBrick, hardDrop });
  controlsRef.current = { moveLeft, moveRight, rotateBrick, hardDrop };
  const boardPanResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_event, gesture) =>
      Math.abs(gesture.dx) > 12 || Math.abs(gesture.dy) > 12,
    onPanResponderRelease: (_event, gesture) => {
      if (Math.abs(gesture.dx) > Math.abs(gesture.dy) && Math.abs(gesture.dx) > 24) {
        const moves = Math.min(4, Math.max(1, Math.floor(Math.abs(gesture.dx) / 48)));
        const move = gesture.dx < 0 ? controlsRef.current.moveLeft : controlsRef.current.moveRight;
        for (let index = 0; index < moves; index++) move();
      } else if (gesture.dy > 32) {
        controlsRef.current.hardDrop();
      } else if (gesture.dy < -32) {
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
      if (key === 'arrowleft' || key === 'a') controls.moveLeft();
      else if (key === 'arrowright' || key === 'd') controls.moveRight();
      else if (key === 'arrowup' || key === 'w') controls.rotateBrick();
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
        <TouchableOpacity onPress={handleExit} style={styles.backBtn} accessibilityLabel="Leave game">
          <Text style={styles.backBtnText}>✕</Text>
        </TouchableOpacity>
      </View>

      <HUD
        score={score}
        level={level}
        combo={combo}
        isHotStreak={isHotStreak}
        freezeTokens={freezeTokens}
        hintTokens={hintTokens}
      />

      <View style={styles.chalkStrip}>
        <Text style={[styles.chalkLabel, { fontFamily: bodyFont }]}>EQUATION</Text>
        <Text style={[styles.chalkEquation, { fontFamily: monoBoldFont }]} numberOfLines={2}>
          {currentBrick ? currentBrick.equation.display.replace(/\n/g, '   |   ') : '—'}
        </Text>
      </View>

      <View style={styles.boardWrapper} {...boardPanResponder.panHandlers}>
        <GameBoard grid={grid} currentBrick={currentBrick} wrongFlash={wrongAnswerFlash} bursts={bursts} />
      </View>

      {feedbackMsg && (
        <Animated.View style={[styles.feedbackBanner, { opacity: feedbackAnim, borderColor: feedbackColor }]}>
          <Text style={[styles.feedbackText, { fontFamily: headingFont }]}>{feedbackMsg}</Text>
        </Animated.View>
      )}

      <View style={styles.controlsRow}>
        <View style={styles.controlsGroup}>
          <TouchableOpacity style={styles.controlBtn} onPress={moveLeft} accessibilityLabel="Move left">
            <Text style={[styles.controlText, { fontFamily: monoBoldFont }]}>◀</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.controlBtn} onPress={rotateBrick} accessibilityLabel="Rotate brick">
            <Text style={[styles.controlText, { fontFamily: monoBoldFont }]}>↻</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.controlBtn} onPress={hardDrop} accessibilityLabel="Hard drop">
            <Text style={[styles.controlText, { fontFamily: monoBoldFont }]}>▼▼</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.controlBtn} onPress={moveRight} accessibilityLabel="Move right">
            <Text style={[styles.controlText, { fontFamily: monoBoldFont }]}>▶</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.powerGroup}>
          <TouchableOpacity
            style={[styles.powerBtn, freezeTokens === 0 && styles.powerBtnDim]}
            onPress={handleFreeze}
            disabled={freezeTokens === 0}
          >
            <Text style={[styles.powerLabel, { fontFamily: bodyFont }]}>Freeze ({freezeTokens})</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.powerBtn, hintTokens === 0 && styles.powerBtnDim]}
            onPress={handleHint}
            disabled={hintTokens === 0}
          >
            <Text style={[styles.powerLabel, { fontFamily: bodyFont }]}>Hint ({hintTokens})</Text>
          </TouchableOpacity>
        </View>
      </View>

      <Keypad difficulty={difficulty} onSubmit={handleAnswer} disabled={phase !== 'playing' || levelUpActive} />

      <HintModal
        visible={hintVisible}
        hints={currentBrick?.equation.hints ?? []}
        scoreDeduction={HINT_SCORE_COST}
        onClose={() => setHintVisible(false)}
      />

      {levelUpActive && <LevelUpOverlay newLevel={level} onClose={handleCloseLevelUp} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg, justifyContent: 'space-between' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs,
  },
  backBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
  },
  backBtnText: { color: Colors.muted, fontSize: FontSize.md },
  boardWrapper: { alignItems: 'center', marginVertical: Spacing.xs },
  chalkStrip: {
    backgroundColor: Colors.primary,
    marginHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing.xs,
    borderWidth: 1,
    borderColor: Colors.primaryLight,
  },
  chalkLabel: { color: 'rgba(232, 228, 220, 0.75)', fontSize: FontSize.xs, letterSpacing: 1.5, marginBottom: 2 },
  chalkEquation: { color: Colors.white, fontSize: FontSize.lg, letterSpacing: 0.5, textAlign: 'center' },
  feedbackBanner: {
    position: 'absolute',
    top: 100,
    alignSelf: 'center',
    backgroundColor: Colors.bgCard,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    borderWidth: 1,
    zIndex: 20,
  },
  feedbackText: { color: Colors.white, fontSize: FontSize.md },
  controlsRow: { flexDirection: 'row', gap: Spacing.sm, paddingHorizontal: Spacing.xl, marginVertical: Spacing.xs },
  controlsGroup: { flex: 3, flexDirection: 'row', gap: Spacing.xs },
  controlBtn: {
    flex: 1,
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.bgBorder,
  },
  controlText: { color: Colors.offWhite, fontSize: FontSize.md },
  powerGroup: { flex: 2, flexDirection: 'column', gap: Spacing.xs },
  powerBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
  },
  powerBtnDim: { opacity: 0.35 },
  powerLabel: { color: Colors.offWhite, fontSize: FontSize.xs - 1 },
});
