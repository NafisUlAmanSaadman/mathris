import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useGameStore } from '../store/gameStore';
import { useProgressStore } from '../store/progressStore';
import { Colors, FontFamily, FontSize, Spacing, Radius } from '../constants/theme';
import type { EquationTopic } from '../engine/equations';
import { CATEGORY_LABELS, DIFFICULTY_LABELS, type Category, type Difficulty } from '../constants/config';
import { triggerHaptic } from '../utils/haptics';

interface TopicOption {
  topic: EquationTopic;
  label: string;
  category: Category;
  difficulty: Difficulty;
  icon: string;
}

const TOPICS: TopicOption[] = [
  { topic: 'addition', label: 'Addition', category: 'arithmetic', difficulty: 'easy', icon: '+' },
  { topic: 'subtraction', label: 'Subtraction', category: 'arithmetic', difficulty: 'easy', icon: '−' },
  { topic: 'multiplication', label: 'Multiplication', category: 'arithmetic', difficulty: 'medium', icon: '×' },
  { topic: 'division', label: 'Division', category: 'arithmetic', difficulty: 'medium', icon: '÷' },
  { topic: 'algebra-one-step', label: 'One-Step Algebra', category: 'algebra', difficulty: 'easy', icon: 'x' },
  { topic: 'algebra-two-step', label: 'Two-Step Algebra', category: 'algebra', difficulty: 'medium', icon: '2x' },
  { topic: 'algebra-rational', label: 'Rational Equations', category: 'algebra', difficulty: 'hard', icon: 'x/y' },
  { topic: 'systems-integer', label: 'Integer Systems', category: 'systems', difficulty: 'easy', icon: 'x,y' },
  { topic: 'systems-decimal', label: 'Decimal Systems', category: 'systems', difficulty: 'hard', icon: '0.5' },
];

const DIFF_COLORS: Record<Difficulty, string> = {
  easy: Colors.easy,
  medium: Colors.medium,
  hard: Colors.hard,
};

export default function TopicSelectScreen() {
  const router = useRouter();
  const { setMode, resetGame, setPracticeTopic } = useGameStore();
  const { selectCategoryDifficulty } = useProgressStore();
  const [selected, setSelected] = useState<TopicOption | null>(null);

  const headingFont = FontFamily.heading;
  const headingMediumFont = FontFamily.headingMedium;
  const bodyFont = FontFamily.body;
  const monoBoldFont = FontFamily.monoBold;

  const handleStart = () => {
    if (!selected) return;
    triggerHaptic('impact');
    resetGame();
    const difficulty = selected.difficulty;
    setMode(selected.category, difficulty);
    setPracticeTopic(selected.topic);
    void selectCategoryDifficulty(selected.category, difficulty);
    router.push('/game');
  };

  const handleSelect = (opt: TopicOption) => {
    triggerHaptic('impact');
    setSelected(opt);
  };

  const handleBack = () => {
    triggerHaptic('impact');
    router.back();
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={handleBack} style={styles.backBtn}>
          <Text style={styles.backBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { fontFamily: headingFont }]}>Practice Mode</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={[styles.desc, { fontFamily: bodyFont }]}>
          Pick a topic to drill. Only equations from that topic will fall — perfect for targeting weak spots.
        </Text>

        <View style={styles.topicsGrid}>
          {TOPICS.map(opt => {
            const isSelected = selected?.topic === opt.topic;
            return (
              <TouchableOpacity
                key={opt.topic}
                style={[
                  styles.topicCard,
                  isSelected && styles.topicCardSelected,
                ]}
                onPress={() => handleSelect(opt)}
                activeOpacity={0.8}
              >
                <View style={styles.iconContainer}>
                  <Text style={[styles.topicIcon, { fontFamily: monoBoldFont, color: isSelected ? Colors.primary : Colors.muted }]}>
                    {opt.icon}
                  </Text>
                </View>
                <Text style={[styles.topicLabel, { fontFamily: headingMediumFont }]}>{opt.label}</Text>
                <Text style={[styles.topicDiff, { color: DIFF_COLORS[opt.difficulty], fontFamily: bodyFont }]}>
                  {CATEGORY_LABELS[opt.category]} · {DIFFICULTY_LABELS[opt.difficulty]}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          style={[styles.startBtn, !selected && styles.startBtnDisabled]}
          onPress={handleStart}
          disabled={!selected}
        >
          <Text style={[styles.startBtnText, !selected && styles.startBtnTextDisabled, { fontFamily: headingFont }]}>
            {selected ? `Practice ${selected.label}` : 'Select a topic'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
  },
  backBtnText: {
    color: Colors.offWhite,
    fontSize: FontSize.lg,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    color: Colors.white,
    fontSize: FontSize.xl,
  },
  container: {
    padding: Spacing.xl,
    paddingBottom: Spacing.xxxl,
    gap: Spacing.xl,
  },
  desc: {
    color: Colors.muted,
    fontSize: FontSize.md,
    lineHeight: 22,
    textAlign: 'center',
  },
  topicsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  topicCard: {
    width: '47%',
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.bgBorder,
    gap: Spacing.sm,
  },
  topicCardSelected: {
    borderColor: Colors.primary,
    borderWidth: 2,
  },
  iconContainer: {
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topicIcon: {
    fontSize: 24,
    textAlign: 'center',
  },
  topicLabel: {
    color: Colors.white,
    fontSize: FontSize.sm,
    textAlign: 'center',
  },
  topicDiff: {
    fontSize: FontSize.xs,
    textTransform: 'capitalize',
  },
  startBtn: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.lg,
    paddingVertical: Spacing.lg,
    alignItems: 'center',
  },
  startBtnDisabled: {
    backgroundColor: Colors.bgCard,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
    opacity: 0.5,
  },
  startBtnText: {
    color: Colors.bg,
    fontSize: FontSize.lg,
  },
  startBtnTextDisabled: { color: Colors.muted },
});
