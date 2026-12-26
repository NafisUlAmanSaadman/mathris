import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { Colors, FontFamily, FontSize, Spacing, Radius } from '../constants/theme';

interface Props {
  score: number;
  level: number;
  combo: number;
  isHotStreak: boolean;
}

export default function HUD({
  score,
  level,
  combo,
  isHotStreak,
}: Props) {
  const streakAnim = useRef(new Animated.Value(0)).current;

  const headingMedium = FontFamily.headingMedium;
  const monoBold = FontFamily.monoBold;

  useEffect(() => {
    const animation = isHotStreak
      ? Animated.spring(streakAnim, { toValue: 1, useNativeDriver: true, tension: 80, friction: 6 })
      : Animated.timing(streakAnim, { toValue: 0, duration: 200, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [isHotStreak, streakAnim]);

  const streakScale = streakAnim.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] });

  return (
    <View style={styles.container}>
      <View style={styles.strip}>
        <View style={styles.stat}>
          <Text style={[styles.label, { fontFamily: headingMedium }]}>SCORE</Text>
          <Text style={[styles.value, { fontFamily: monoBold }]}>{score.toLocaleString()}</Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.stat}>
          <Text style={[styles.label, { fontFamily: headingMedium }]}>STAGE</Text>
          <Text style={[styles.value, { fontFamily: monoBold }]}>{level}</Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.stat}>
          <Text style={[styles.label, { fontFamily: headingMedium }]}>COMBO</Text>
          <Text style={[styles.value, combo > 0 && styles.comboActive, { fontFamily: monoBold }]}>
            {combo > 0 ? `×${combo}` : '—'}
          </Text>
        </View>
      </View>

      {isHotStreak && (
        <Animated.View style={[styles.streakBanner, { transform: [{ scale: streakScale }] }]}>
          <Text style={[styles.streakText, { fontFamily: headingMedium }]}>Streak active · ×2 score</Text>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: Spacing.sm,
    gap: Spacing.xs,
  },
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    paddingVertical: 5,
    paddingHorizontal: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
  },
  stat: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 5,
  },
  label: {
    color: Colors.muted,
    fontSize: 10,
    letterSpacing: 0.7,
  },
  value: {
    color: Colors.white,
    fontSize: FontSize.md,
  },
  comboActive: {
    color: Colors.streak,
  },
  divider: {
    width: 1,
    height: 16,
    backgroundColor: Colors.bgBorder,
  },
  streakBanner: {
    backgroundColor: Colors.streak,
    borderRadius: Radius.sm,
    paddingVertical: 3,
    alignItems: 'center',
  },
  streakText: {
    color: Colors.bg,
    fontSize: FontSize.xs,
    letterSpacing: 0.3,
  },
});
