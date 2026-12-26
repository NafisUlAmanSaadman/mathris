import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { Colors, colorWithOpacity, FontFamily, FontSize, Spacing, Radius } from '../constants/theme';
import type { Category } from '../constants/config';
import { triggerHaptic } from '../utils/haptics';
import { BackspaceIcon } from './Icons';

interface Props {
  category: Category;
  correctAnswer: string;
  onSubmit: (answer: string) => void;
  disabled?: boolean;
}

const KEYS = [
  ['1', '2', '3', '4', '5', '-'],
  ['6', '7', '8', '9', '0', 'BACKSPACE'],
] as const;

export default function Keypad({ category, correctAnswer, onSubmit, disabled }: Props) {
  const [xVal, setXVal] = useState('');
  const [yVal, setYVal] = useState('');
  const [activeField, setActiveField] = useState<'x' | 'y'>('x');
  const { width, height } = useWindowDimensions();
  const compact = height < 720;

  const isSystems = category === 'systems';
  const isAlgebra = category === 'algebra';
  const monoFont = FontFamily.mono;
  const monoBoldFont = FontFamily.monoBold;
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

  const getAnswer = (x: string, y: string) => {
    if (isSystems) return `X=${x},Y=${y}`;
    if (isAlgebra) return `X=${x}`;
    return x;
  };

  const submitSystems = () => {
    if (disabled || !xVal || !yVal) return;
    triggerHaptic('key');
    onSubmit(getAnswer(xVal, yVal));
    resetAnswer();
  };

  const handleSystemsAction = () => {
    if (disabled) return;
    // Show "Next" until both X and Y are filled or focus is already on Y.
    if (activeField === 'x' && !yVal) {
      triggerHaptic('impact');
      setActiveField('y');
      return;
    }
    if (xVal && yVal) {
      submitSystems();
      return;
    }
    // If on Y with X still empty, jump back to X so the player can finish.
    if (!xVal) {
      triggerHaptic('impact');
      setActiveField('x');
    }
  };

  const handleKey = (key: string) => {
    if (disabled) return;
    triggerHaptic('key');
    if (wrongAnswerTimer.current) {
      clearTimeout(wrongAnswerTimer.current);
      wrongAnswerTimer.current = null;
    }

    const current = isSystems && activeField === 'y' ? yVal : xVal;
    const next = key === 'BACKSPACE' ? current.slice(0, -1) : current.length < 6 ? current + key : current;
    if (next === current) return;
    if (isSystems && activeField === 'y') setYVal(next);
    else setXVal(next);

    // Systems mode uses explicit Next / ✓ keys so answer length never spoils the puzzle.
    if (isSystems) return;

    const expected = correctAnswer.includes('=')
      ? correctAnswer.split('=')[1]?.trim().toUpperCase()
      : correctAnswer.trim().toUpperCase();
    const normalized = next.toUpperCase();

    if (expected && normalized === expected) {
      onSubmit(getAnswer(next, ''));
      resetAnswer();
      return;
    }

    if (next && expected && !expected.startsWith(normalized)) {
      wrongAnswerTimer.current = setTimeout(() => {
        wrongAnswerTimer.current = null;
        onSubmit(getAnswer(next, ''));
        resetAnswer();
      }, 650);
    }
  };

  const keyHandlerRef = useRef({ handleKey, handleSystemsAction, toggleField: () => {} });
  keyHandlerRef.current = {
    handleKey,
    handleSystemsAction,
    toggleField: () => setActiveField(f => (f === 'x' ? 'y' : 'x')),
  };

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.isContentEditable || ['INPUT', 'TEXTAREA'].includes(target?.tagName ?? '')) return;
      if (/^[0-9-]$/.test(event.key)) {
        event.preventDefault();
        keyHandlerRef.current.handleKey(event.key);
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        keyHandlerRef.current.handleKey('BACKSPACE');
      } else if (isSystems && event.key === 'Enter') {
        event.preventDefault();
        keyHandlerRef.current.handleSystemsAction();
      } else if (isSystems && event.key === 'Tab') {
        event.preventDefault();
        keyHandlerRef.current.toggleField();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSystems]);

  const keypadW = Math.min(width - Spacing.sm * 2, 460);
  const keyHeight = compact ? 42 : 46;
  const systemsCanSubmit = Boolean(xVal && yVal);
  const showNextLabel = activeField === 'x' && !yVal;

  return (
    <View style={[styles.container, { width: keypadW }]}>
      {/* Answer display */}
      {isSystems ? (
        <View style={styles.displayRow}>
          <TouchableOpacity
            style={[styles.displayField, styles.systemsField, activeField === 'x' && styles.displayFieldActive]}
            onPress={() => {
              triggerHaptic('impact');
              setActiveField('x');
            }}
            activeOpacity={0.8}
            accessibilityLabel={`X value, ${xVal || 'empty'}`}
          >
            <Text style={[styles.systemsVarLabel, activeField === 'x' && styles.systemsVarLabelActive, { fontFamily: monoBoldFont }]}>
              X =
            </Text>
            <Text style={[styles.displayValue, !xVal && styles.placeholderValue, { fontFamily: monoBoldFont }]}>
              {xVal || '?'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.displayField, styles.systemsField, activeField === 'y' && styles.displayFieldActive]}
            onPress={() => {
              triggerHaptic('impact');
              setActiveField('y');
            }}
            activeOpacity={0.8}
            accessibilityLabel={`Y value, ${yVal || 'empty'}`}
          >
            <Text style={[styles.systemsVarLabel, activeField === 'y' && styles.systemsVarLabelActive, { fontFamily: monoBoldFont }]}>
              Y =
            </Text>
            <Text style={[styles.displayValue, !yVal && styles.placeholderValue, { fontFamily: monoBoldFont }]}>
              {yVal || '?'}
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={[styles.displayField, styles.displayFieldActive, styles.singleDisplay]}>
          <View style={styles.singleLeft}>
            <Text style={[styles.displayLabel, { fontFamily: monoFont }]}>
              {isAlgebra ? 'X =' : 'ANS'}
            </Text>
            <Text style={[styles.displayValue, !xVal && styles.placeholderValue, { fontFamily: monoBoldFont }]}>
              {xVal || '?'}
            </Text>
          </View>
          <Text style={[styles.autoSubmitTag, { fontFamily: FontFamily.body }]}>auto-submit</Text>
        </View>
      )}

      {/* Compact 2-row keypad (+ tall Next / ✓ action button for X & Y Systems) */}
      <View style={styles.keypadBody}>
        <View style={styles.digitGrid}>
          {KEYS.map((row, ri) => (
            <View key={ri} style={styles.keyRow}>
              {row.map(key => {
                const isAction = key === '-' || key === 'BACKSPACE';
                return (
                  <TouchableOpacity
                    key={key}
                    style={[
                      styles.key,
                      { height: keyHeight },
                      isAction && styles.actionKey,
                      disabled && styles.keyDisabled,
                    ]}
                    onPress={() => handleKey(key)}
                    activeOpacity={0.7}
                    accessibilityLabel={key === 'BACKSPACE' ? 'Delete digit' : key === '-' ? 'Minus sign' : `Digit ${key}`}
                  >
                    {key === 'BACKSPACE' ? (
                      <BackspaceIcon size={21} color={Colors.offWhite} />
                    ) : (
                      <Text style={[styles.keyText, isAction && styles.actionKeyText, { fontFamily: monoBoldFont }]}>
                        {key === '-' ? '−' : key}
                      </Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>

        {isSystems && (
          <TouchableOpacity
            style={[
              styles.systemsActionBtn,
              { height: keyHeight * 2 + 5 },
              showNextLabel ? styles.systemsNextBtn : systemsCanSubmit ? styles.systemsSubmitBtn : styles.systemsActionBtnDim,
              disabled && styles.keyDisabled,
            ]}
            onPress={handleSystemsAction}
            disabled={disabled}
            activeOpacity={0.8}
            accessibilityLabel={showNextLabel ? 'Move to Y field' : systemsCanSubmit ? 'Submit answer' : 'Move to empty field'}
          >
            <Text
              style={[
                styles.systemsActionText,
                !showNextLabel && systemsCanSubmit && styles.systemsSubmitText,
                { fontFamily: showNextLabel ? FontFamily.headingMedium : monoBoldFont },
              ]}
            >
              {showNextLabel ? 'Next\n→' : !xVal ? '←\nX' : '✓'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'center',
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.lg,
    padding: 6,
    gap: 5,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
  },
  displayRow: {
    flexDirection: 'row',
    gap: 6,
  },
  displayField: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.boardFrame,
    borderRadius: Radius.sm,
    borderWidth: 1.5,
    borderColor: Colors.bgBorder,
    paddingHorizontal: Spacing.sm,
    height: 36,
  },
  systemsField: {
    height: 40,
    gap: 6,
  },
  singleDisplay: {
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
  },
  singleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  displayFieldActive: {
    borderColor: Colors.primary,
    borderWidth: 2,
    backgroundColor: colorWithOpacity(Colors.primary, 0.16),
  },
  displayLabel: {
    color: Colors.offWhite,
    fontSize: FontSize.xs,
  },
  systemsVarLabel: {
    color: Colors.offWhite,
    fontSize: FontSize.md,
    letterSpacing: 0.5,
  },
  systemsVarLabelActive: {
    color: Colors.primaryLight,
  },
  displayValue: {
    color: Colors.white,
    fontSize: FontSize.lg,
  },
  placeholderValue: {
    color: Colors.muted,
  },
  autoSubmitTag: {
    color: Colors.muted,
    fontSize: 10,
    letterSpacing: 0.4,
  },
  keypadBody: {
    flexDirection: 'row',
    gap: 5,
    alignItems: 'stretch',
  },
  digitGrid: {
    flex: 1,
    gap: 5,
  },
  keyRow: {
    flexDirection: 'row',
    gap: 5,
  },
  key: {
    flex: 1,
    backgroundColor: Colors.bgSurface,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionKey: {
    backgroundColor: Colors.board,
    borderColor: '#434F69',
  },
  keyDisabled: {
    opacity: 0.4,
  },
  keyText: {
    color: Colors.white,
    fontSize: FontSize.lg,
  },
  actionKeyText: {
    color: Colors.offWhite,
    fontSize: FontSize.xl,
  },
  systemsActionBtn: {
    width: 60,
    borderRadius: Radius.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  systemsNextBtn: {
    backgroundColor: Colors.bgSurface,
    borderColor: Colors.primary,
  },
  systemsSubmitBtn: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primaryLight,
  },
  systemsActionBtnDim: {
    backgroundColor: Colors.board,
    borderColor: Colors.bgBorder,
    opacity: 0.6,
  },
  systemsActionText: {
    color: Colors.white,
    fontSize: FontSize.sm,
    textAlign: 'center',
    lineHeight: 17,
  },
  systemsSubmitText: {
    color: Colors.bg,
    fontSize: FontSize.xxl,
    lineHeight: 28,
  },
});
