import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { Colors, FontSize, Spacing, Radius } from '../constants/theme';
import type { Difficulty } from '../constants/config';
import { triggerImpactHaptic } from '../utils/haptics';
import { useFontFamily } from '../store/progressStore';

interface Props {
  difficulty: Difficulty;
  correctAnswer: string;
  onSubmit: (answer: string) => void;
  disabled?: boolean;
}

const KEYS = [
  ['7', '8', '9'],
  ['4', '5', '6'],
  ['1', '2', '3'],
  ['-', '0', '⌫'],
];

export default function Keypad({ difficulty, correctAnswer, onSubmit, disabled }: Props) {
  const [xVal, setXVal] = useState('');
  const [yVal, setYVal] = useState('');
  const [activeField, setActiveField] = useState<'x' | 'y'>('x');
  const { width, height } = useWindowDimensions();
  const compact = height < 850;

  const isHard = difficulty === 'hard';
  const monoFont = useFontFamily('mono');
  const monoBoldFont = useFontFamily('monoBold');
  const wrongAnswerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (wrongAnswerTimer.current) clearTimeout(wrongAnswerTimer.current);
  }, []);

  useEffect(() => {
    if (wrongAnswerTimer.current) clearTimeout(wrongAnswerTimer.current);
    wrongAnswerTimer.current = null;
    setXVal('');
    setYVal('');
    setActiveField('x');
  }, [correctAnswer]);

  const resetAnswer = () => {
    setXVal('');
    setYVal('');
    setActiveField('x');
  };

  const parseExpected = (): Record<string, string> => {
    if (!correctAnswer.includes('=')) return { value: correctAnswer.trim() };
    return Object.fromEntries(
      correctAnswer.split(',').map(part => {
        const [key, ...value] = part.split('=');
        return [key.trim().toUpperCase(), value.join('=').trim()];
      }),
    );
  };

  const getAnswer = (x: string, y: string) => {
    if (isHard) return `X=${x},Y=${y}`;
    if (difficulty === 'medium') return `X=${x}`;
    return x;
  };

  const handleKey = (key: string) => {
    if (disabled) return;
    triggerImpactHaptic();
    if (wrongAnswerTimer.current) {
      clearTimeout(wrongAnswerTimer.current);
      wrongAnswerTimer.current = null;
    }

    const current = isHard && activeField === 'y' ? yVal : xVal;
    const next = key === '⌫' ? current.slice(0, -1) : current.length < 6 ? current + key : current;
    if (next === current) return;
    if (isHard && activeField === 'y') setYVal(next);
    else setXVal(next);

    const expected = parseExpected();
    const activeKey = isHard && activeField === 'y' ? 'Y' : difficulty === 'medium' || isHard ? 'X' : 'value';
    const target = expected[activeKey]?.toUpperCase();
    const normalized = next.toUpperCase();
    const candidateX = activeField === 'x' ? next : xVal;
    const candidateY = activeField === 'y' ? next : yVal;
    const otherValueComplete = !isHard || (activeField === 'x' ? candidateY === expected.Y : candidateX === expected.X);

    if (target && normalized === target && otherValueComplete) {
      const answer = getAnswer(candidateX, candidateY);
      onSubmit(answer);
      resetAnswer();
      return;
    }

    // Let a valid multi-digit answer be entered without an explicit submit.
    // If the entry cannot be a prefix of the answer, treat it as a wrong try
    // after a short pause so a quick correction does not cost a life.
    if (next && target && (
      !target.startsWith(normalized) ||
      (isHard && activeField === 'y' && normalized === target && !otherValueComplete)
    )) {
      wrongAnswerTimer.current = setTimeout(() => {
        wrongAnswerTimer.current = null;
        onSubmit(getAnswer(candidateX, candidateY));
        resetAnswer();
      }, 650);
    }
  };

  const keyHandlerRef = useRef<(key: string) => void>(() => {});
  keyHandlerRef.current = handleKey;

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.isContentEditable || ['INPUT', 'TEXTAREA'].includes(target?.tagName ?? '')) return;
      if (/^[0-9-]$/.test(event.key)) {
        event.preventDefault();
        keyHandlerRef.current(event.key);
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        keyHandlerRef.current('⌫');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const keypadW = Math.min(width * 0.85, 420);

  return (
    <View style={[styles.container, {
      width: keypadW,
      padding: compact ? Spacing.sm : Spacing.md,
      gap: compact ? Spacing.xs : Spacing.sm,
    }]}>
      {/* Display row */}
      {isHard ? (
        <View style={styles.displayRow}>
          <TouchableOpacity
            style={[styles.displayField, activeField === 'x' && styles.displayFieldActive]}
            onPress={() => {
              triggerImpactHaptic();
              setActiveField('x');
            }}
          >
            <Text style={[styles.displayLabel, { fontFamily: monoFont }]}>X =</Text>
            <Text style={[styles.displayValue, { fontFamily: monoBoldFont }]}>{xVal || '?'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.displayField, activeField === 'y' && styles.displayFieldActive]}
            onPress={() => {
              triggerImpactHaptic();
              setActiveField('y');
            }}
          >
            <Text style={[styles.displayLabel, { fontFamily: monoFont }]}>Y =</Text>
            <Text style={[styles.displayValue, { fontFamily: monoBoldFont }]}>{yVal || '?'}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.displayRow}>
          <View style={[styles.displayField, styles.displayFieldActive, { flex: 1 }]}>
            {difficulty === 'medium' && (
              <Text style={[styles.displayLabel, { fontFamily: monoFont }]}>X =</Text>
            )}
            <Text style={[styles.displayValue, { fontFamily: monoBoldFont }]}>{xVal || '?'}</Text>
          </View>
        </View>
      )}

      {/* Key grid */}
      {KEYS.map((row, ri) => (
        <View key={ri} style={styles.keyRow}>
          {row.map(key => (
            <TouchableOpacity
              key={key}
              style={[styles.key, { paddingVertical: compact ? Spacing.sm : Spacing.md }, disabled && styles.keyDisabled]}
              onPress={() => handleKey(key)}
              activeOpacity={0.7}
            >
              <Text style={[styles.keyText, { fontFamily: monoBoldFont }]}>{key}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ))}

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'center',
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.xl,
    padding: Spacing.md,
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
  },
  displayRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  displayField: {
    flex: 1,
    backgroundColor: Colors.board,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderColor: Colors.bgBorder,
    padding: Spacing.sm,
    alignItems: 'center',
  },
  displayFieldActive: {
    borderColor: Colors.primary,
  },
  displayLabel: {
    color: Colors.muted,
    fontSize: FontSize.xs,
  },
  displayValue: {
    color: Colors.white,
    fontSize: FontSize.xl,
    marginTop: 2,
  },
  keyRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  key: {
    flex: 1,
    backgroundColor: Colors.board,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md,
  },
  keyDisabled: {
    opacity: 0.4,
  },
  keyText: {
    color: Colors.offWhite,
    fontSize: FontSize.lg,
  },
});
