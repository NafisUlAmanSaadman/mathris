import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { BarChart, LineChart } from 'react-native-chart-kit';
import { useProgressStore } from '../store/progressStore';
import { useGameStore } from '../store/gameStore';
import type { SessionRecord } from '../data/repository';
import { Colors, colorWithOpacity, FontFamily, FontSize, Spacing, Radius } from '../constants/theme';
import {
  CATEGORY_LABELS,
  type Category,
  type Difficulty,
  type EquationTopic,
} from '../constants/config';
import { BackChevronIcon } from '../components/Icons';
import { triggerHaptic } from '../utils/haptics';

interface TopicConfig {
  topic: EquationTopic;
  label: string;
  shortLabel: string;
  category: Category;
  difficulty: Difficulty;
}

const TOPICS: TopicConfig[] = [
  { topic: 'addition', label: 'Addition', shortLabel: 'Add', category: 'arithmetic', difficulty: 'easy' },
  { topic: 'subtraction', label: 'Subtraction', shortLabel: 'Sub', category: 'arithmetic', difficulty: 'easy' },
  { topic: 'multiplication', label: 'Multiplication', shortLabel: 'Mul', category: 'arithmetic', difficulty: 'medium' },
  { topic: 'division', label: 'Division', shortLabel: 'Div', category: 'arithmetic', difficulty: 'medium' },
  { topic: 'algebra-one-step', label: 'One-Step Algebra', shortLabel: 'Alg 1', category: 'algebra', difficulty: 'easy' },
  { topic: 'algebra-two-step', label: 'Two-Step Algebra', shortLabel: 'Alg 2', category: 'algebra', difficulty: 'medium' },
  { topic: 'algebra-rational', label: 'Rational Equations', shortLabel: 'Rat', category: 'algebra', difficulty: 'hard' },
  { topic: 'systems-integer', label: 'Integer Systems', shortLabel: 'Sys', category: 'systems', difficulty: 'easy' },
  { topic: 'systems-decimal', label: 'Decimal Systems', shortLabel: 'Sys .5', category: 'systems', difficulty: 'hard' },
];

const TOPIC_MAP = new Map<string, TopicConfig>(TOPICS.map(item => [item.topic, item]));

const BAR_CHART_CONFIG = {
  backgroundGradientFrom: Colors.bgCard,
  backgroundGradientTo: Colors.bgCard,
  fillShadowGradientFrom: Colors.primary,
  fillShadowGradientFromOpacity: 1,
  fillShadowGradientTo: Colors.primaryDark,
  fillShadowGradientToOpacity: 1,
  color: () => Colors.primary,
  labelColor: () => Colors.offWhite,
  strokeWidth: 2,
  barPercentage: 0.65,
  decimalPlaces: 0,
  propsForBackgroundLines: {
    stroke: Colors.bgBorder,
    strokeDasharray: '',
  },
  propsForLabels: {
    fontSize: 11,
  },
};

const LINE_CHART_CONFIG = {
  backgroundGradientFrom: Colors.bgCard,
  backgroundGradientTo: Colors.bgCard,
  fillShadowGradientFrom: Colors.primary,
  fillShadowGradientFromOpacity: 0.25,
  fillShadowGradientTo: Colors.bgCard,
  fillShadowGradientToOpacity: 0,
  color: (opacity = 1) => colorWithOpacity(Colors.primary, Math.max(0.75, opacity)),
  labelColor: () => Colors.offWhite,
  strokeWidth: 2.5,
  decimalPlaces: 0,
  propsForBackgroundLines: {
    stroke: Colors.bgBorder,
    strokeDasharray: '',
  },
  propsForDots: {
    r: '4',
    strokeWidth: '1.5',
    stroke: Colors.primaryLight,
  },
};

export default function DashboardScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const chartWidth = Math.max(240, width - Spacing.lg * 2);
  const [untriedOpen, setUntriedOpen] = useState(false);

  const headingFont = FontFamily.heading;
  const headingMediumFont = FontFamily.headingMedium;
  const bodyFont = FontFamily.body;
  const monoFont = FontFamily.mono;
  const monoBoldFont = FontFamily.monoBold;

  const {
    xp,
    level,
    totalGames,
    masteryByTopic,
    wrongAnswerLog,
    sessionHistory,
    selectCategoryDifficulty,
  } = useProgressStore();
  const { resetGame, setMode, setPracticeTopic } = useGameStore();

  // Single weighted accuracy figure across ALL attempts
  const { totalAttempts, totalCorrect, avgAccuracy } = useMemo(() => {
    let attempts = 0;
    let correct = 0;
    for (const entry of Object.values(masteryByTopic)) {
      attempts += entry.attempts;
      correct += entry.correct;
    }
    return {
      totalAttempts: attempts,
      totalCorrect: correct,
      avgAccuracy: attempts > 0 ? Math.round((correct / attempts) * 100) : null,
    };
  }, [masteryByTopic]);

  // Split topics into tried (sorted lowest accuracy first) and untried
  const { triedTopics, untriedTopics } = useMemo(() => {
    const tried: Array<TopicConfig & { attempts: number; correct: number; accuracy: number }> = [];
    const untried: TopicConfig[] = [];

    for (const config of TOPICS) {
      const stats = masteryByTopic[config.topic];
      if (stats && stats.attempts > 0) {
        tried.push({
          ...config,
          attempts: stats.attempts,
          correct: stats.correct,
          accuracy: Math.round((stats.correct / stats.attempts) * 100),
        });
      } else {
        untried.push(config);
      }
    }

    // Weakest accuracy first so kids/parents immediately see what to practice
    tried.sort((a, b) => a.accuracy - b.accuracy || b.attempts - a.attempts);
    return { triedTopics: tried, untriedTopics: untried };
  }, [masteryByTopic]);

  // Bar chart uses solid bars for tried topics (up to 6) with clear short labels
  const chartTopics = useMemo(
    () =>
      Object.entries(masteryByTopic)
        .filter(([, stats]) => stats.attempts > 0)
        .slice(0, 6)
        .map(([topic, stats]) => ({
          label: TOPIC_MAP.get(topic)?.shortLabel ?? topic.replace(/-/g, ' ').slice(0, 6),
          accuracy: Math.round((stats.correct / stats.attempts) * 100),
        })),
    [masteryByTopic],
  );

  // Session history chart (last 7), newest-first from store so reverse
  const sessions: SessionRecord[] = sessionHistory.slice(0, 7).reverse();
  const sessionScores = sessions.map(s => s.score);
  const sessionLabels = sessions.map((_, i) => `#${i + 1}`);

  const handleBack = () => {
    triggerHaptic('impact');
    router.back();
  };

  const handlePracticeTopic = (config: TopicConfig) => {
    triggerHaptic('impact');
    resetGame();
    setMode(config.category, config.difficulty);
    setPracticeTopic(config.topic);
    void selectCategoryDifficulty(config.category, config.difficulty);
    router.push('/game');
  };

  const getAccuracyColor = (accuracy: number) => {
    if (accuracy >= 80) return Colors.easy;
    if (accuracy >= 50) return Colors.medium;
    return Colors.hard;
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.backBtn}
          accessibilityLabel="Go back"
          activeOpacity={0.75}
        >
          <BackChevronIcon size={22} color={Colors.offWhite} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { fontFamily: headingFont }]}>Dashboard</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Single row of summary cards — one source of truth for Accuracy */}
        <View style={styles.summaryBlock}>
          <View style={styles.overviewRow}>
            <View style={styles.overviewCard}>
              <Text style={[styles.overviewValue, { fontFamily: monoBoldFont }]}>{level}</Text>
              <Text style={[styles.overviewLabel, { fontFamily: bodyFont }]}>Level</Text>
            </View>
            <View style={styles.overviewCard}>
              <Text style={[styles.overviewValue, { fontFamily: monoBoldFont }]}>{xp.toLocaleString()}</Text>
              <Text style={[styles.overviewLabel, { fontFamily: bodyFont }]}>XP</Text>
            </View>
            <View style={styles.overviewCard}>
              <Text style={[styles.overviewValue, { fontFamily: monoBoldFont }]}>{totalGames}</Text>
              <Text style={[styles.overviewLabel, { fontFamily: bodyFont }]}>Finished</Text>
            </View>
            <View style={styles.overviewCard}>
              <Text style={[styles.overviewValue, { fontFamily: monoBoldFont }]}>
                {avgAccuracy !== null ? `${avgAccuracy}%` : '—'}
              </Text>
              <Text style={[styles.overviewLabel, { fontFamily: bodyFont }]}>Accuracy</Text>
            </View>
          </View>
          <Text style={[styles.summaryNote, { fontFamily: bodyFont }]}>
            {totalAttempts > 0
              ? `${totalCorrect} of ${totalAttempts} answers right · Finished counts completed runs only (answers & XP save live).`
              : 'Play or practice a round to start tracking accuracy.'}
          </Text>
        </View>

        {/* Where you need practice — flat layout, positive accuracy bars + Practice CTA */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { fontFamily: headingFont }]}>Where you need practice</Text>

          {triedTopics.length > 0 ? (
            <View style={styles.topicList}>
              {triedTopics.map(item => {
                const isWeak = item.accuracy < 80;
                const barColor = getAccuracyColor(item.accuracy);
                return (
                  <View key={item.topic} style={styles.topicRow}>
                    <View style={styles.topicMain}>
                      <View style={styles.topicTopLine}>
                        <Text style={[styles.topicName, { fontFamily: headingMediumFont }]}>
                          {item.label}
                        </Text>
                        <Text style={[styles.topicScore, { color: barColor, fontFamily: monoBoldFont }]}>
                          {item.accuracy}%
                        </Text>
                      </View>
                      <View style={styles.barTrack}>
                        <View
                          style={[
                            styles.barFill,
                            { width: `${item.accuracy}%`, backgroundColor: barColor },
                          ]}
                        />
                      </View>
                      <Text style={[styles.topicMeta, { fontFamily: bodyFont }]}>
                        {item.correct} of {item.attempts} right
                      </Text>
                    </View>

                    {isWeak && (
                      <TouchableOpacity
                        style={styles.practiceBtn}
                        onPress={() => handlePracticeTopic(item)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.practiceBtnText, { fontFamily: headingMediumFont }]}>
                          Practice
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}
            </View>
          ) : (
            <Text style={[styles.emptyInline, { fontFamily: bodyFont }]}>
              No topics tried yet. Start a game or pick one below to practice!
            </Text>
          )}

          {/* Collapsed group for untried topics — never shown as 0% */}
          {untriedTopics.length > 0 && (
            <View style={styles.untriedSection}>
              <TouchableOpacity
                style={styles.untriedToggle}
                onPress={() => {
                  triggerHaptic('impact');
                  setUntriedOpen(open => !open);
                }}
                activeOpacity={0.8}
              >
                <Text style={[styles.untriedToggleText, { fontFamily: headingMediumFont }]}>
                  {untriedOpen ? '▾' : '▸'} Not tried yet ({untriedTopics.length})
                </Text>
              </TouchableOpacity>

              {untriedOpen && (
                <View style={styles.untriedList}>
                  {untriedTopics.map(item => (
                    <View key={item.topic} style={styles.untriedRow}>
                      <View style={styles.untriedCopy}>
                        <Text style={[styles.untriedName, { fontFamily: bodyFont }]}>{item.label}</Text>
                        <Text style={[styles.untriedStatus, { fontFamily: bodyFont }]}>Not tried yet</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.practiceBtn}
                        onPress={() => handlePracticeTopic(item)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.practiceBtnText, { fontFamily: headingMediumFont }]}>
                          Practice
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}
        </View>

        {/* Solid BarChart for tried topics */}
        {chartTopics.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { fontFamily: headingFont }]}>Accuracy by Topic</Text>
            <BarChart
              data={{
                labels: chartTopics.map(t => t.label),
                datasets: [{ data: chartTopics.map(t => t.accuracy) }],
              }}
              width={chartWidth}
              height={210}
              chartConfig={BAR_CHART_CONFIG}
              style={styles.chart}
              fromZero
              yAxisSuffix="%"
              yAxisLabel=""
              showValuesOnTopOfBars
              segments={4}
            />
          </View>
        )}

        {/* Score history */}
        {sessionScores.length > 1 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { fontFamily: headingFont }]}>Recent Scores</Text>
            <LineChart
              data={{ labels: sessionLabels, datasets: [{ data: sessionScores }] }}
              width={chartWidth}
              height={180}
              chartConfig={LINE_CHART_CONFIG}
              style={styles.chart}
              bezier
              fromZero
            />
          </View>
        )}

        {/* Wrong answer history */}
        {wrongAnswerLog.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { fontFamily: headingFont }]}>Recent Mistakes</Text>
            <View style={styles.wrongList}>
              {wrongAnswerLog.slice(0, 10).map((entry, i) => (
                <View key={entry.id ?? i} style={styles.wrongRow}>
                  <View style={styles.wrongEquationBlock}>
                    <Text style={[styles.wrongMeta, { fontFamily: bodyFont }]}>
                      {CATEGORY_LABELS[entry.category]}
                    </Text>
                    <Text style={[styles.wrongEq, { fontFamily: monoFont }]}>{entry.equation}</Text>
                  </View>
                  <Text style={[styles.wrongCorrect, { fontFamily: monoBoldFont }]}>
                    {entry.correctAnswer}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}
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
    paddingVertical: Spacing.sm,
  },
  backBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.bgSurface,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
  },
  headerSpacer: { width: 44 },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    color: Colors.white,
    fontSize: FontSize.xl,
  },
  container: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xxl,
    gap: Spacing.xl,
  },
  summaryBlock: {
    gap: Spacing.sm,
  },
  overviewRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  overviewCard: {
    flex: 1,
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xs,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.bgBorder,
    gap: 2,
  },
  overviewValue: {
    color: Colors.white,
    fontSize: FontSize.lg,
  },
  overviewLabel: {
    color: Colors.muted,
    fontSize: FontSize.xs,
  },
  summaryNote: {
    color: Colors.muted,
    fontSize: FontSize.xs,
    lineHeight: 17,
    paddingHorizontal: 2,
  },
  section: {
    gap: Spacing.sm,
  },
  sectionTitle: {
    color: Colors.white,
    fontSize: FontSize.lg,
  },
  topicList: {
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
    overflow: 'hidden',
  },
  topicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.bgBorder,
  },
  topicMain: {
    flex: 1,
    gap: 5,
  },
  topicTopLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  topicName: {
    color: Colors.white,
    fontSize: FontSize.md,
  },
  topicScore: {
    fontSize: FontSize.md,
  },
  barTrack: {
    height: 10,
    backgroundColor: Colors.bgSurface,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: Radius.full,
  },
  topicMeta: {
    color: Colors.muted,
    fontSize: FontSize.xs,
  },
  practiceBtn: {
    minHeight: 38,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.primary,
    backgroundColor: colorWithOpacity(Colors.primary, 0.14),
    alignItems: 'center',
    justifyContent: 'center',
  },
  practiceBtnText: {
    color: Colors.primaryLight,
    fontSize: FontSize.sm,
  },
  emptyInline: {
    color: Colors.muted,
    fontSize: FontSize.sm,
    lineHeight: 20,
  },
  untriedSection: {
    marginTop: Spacing.xs,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
    backgroundColor: Colors.bgCard,
    overflow: 'hidden',
  },
  untriedToggle: {
    minHeight: 46,
    paddingHorizontal: Spacing.md,
    justifyContent: 'center',
  },
  untriedToggleText: {
    color: Colors.offWhite,
    fontSize: FontSize.sm,
  },
  untriedList: {
    borderTopWidth: 1,
    borderTopColor: Colors.bgBorder,
  },
  untriedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderBottomWidth: 1,
    borderBottomColor: Colors.bgBorder,
  },
  untriedCopy: {
    flex: 1,
    gap: 1,
  },
  untriedName: {
    color: Colors.white,
    fontSize: FontSize.sm,
  },
  untriedStatus: {
    color: Colors.muted,
    fontSize: FontSize.xs,
  },
  chart: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
    overflow: 'hidden',
  },
  wrongList: {
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
    overflow: 'hidden',
  },
  wrongRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderBottomWidth: 1,
    borderBottomColor: Colors.bgBorder,
  },
  wrongEquationBlock: {
    flex: 1,
    gap: 2,
  },
  wrongMeta: {
    color: Colors.muted,
    fontSize: FontSize.xs,
  },
  wrongEq: {
    color: Colors.offWhite,
    fontSize: FontSize.sm,
  },
  wrongCorrect: {
    color: Colors.success,
    fontSize: FontSize.sm,
  },
});
