import React, { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useProgressStore } from '../store/progressStore';
import { CATEGORIES, CATEGORY_LABELS, DIFFICULTIES, DIFFICULTY_LABELS } from '../constants/config';
import { Colors, FontFamily, FontSize, Radius, Spacing } from '../constants/theme';

function formatRecordDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function HighScoresScreen() {
  const highScores = useProgressStore(state => state.highScores);
  const loadHighScores = useProgressStore(state => state.loadHighScores);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  useFocusEffect(useCallback(() => {
    let focused = true;
    setLoading(true);
    setLoadFailed(false);

    void loadHighScores()
      .catch(error => {
        console.error('[Mathris] Could not refresh high scores:', error);
        if (focused) setLoadFailed(true);
      })
      .finally(() => {
        if (focused) setLoading(false);
      });

    return () => { focused = false; };
  }, [loadHighScores]));

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.intro}>
          <Text style={[styles.eyebrow, { fontFamily: FontFamily.monoBold }]}>PERSONAL RECORDS</Text>
          <Text style={[styles.description, { fontFamily: FontFamily.body }]}>Your best score in each mode.</Text>
        </View>

        {loading ? (
          <View style={styles.statusState}>
            <ActivityIndicator color={Colors.primary} />
          </View>
        ) : loadFailed ? (
          <View style={styles.statusState}>
            <Text style={[styles.statusText, { fontFamily: FontFamily.body }]}>Couldn’t load your records. Reopen this screen to try again.</Text>
          </View>
        ) : (
          <View style={styles.categoryCards}>
            {CATEGORIES.map(category => {
              const categoryScores = highScores.filter(entry => entry.category === category);
              const highestScore = categoryScores.length > 0
                ? Math.max(...categoryScores.map(entry => entry.score))
                : null;

              return (
                <View key={category} style={styles.categoryCard}>
                  <Text style={[styles.categoryTitle, { fontFamily: FontFamily.headingMedium }]}>
                    {CATEGORY_LABELS[category]}
                  </Text>

                  <View style={styles.scoreRows}>
                    {DIFFICULTIES.map(difficulty => {
                      const record = categoryScores.find(entry => entry.difficulty === difficulty);
                      const isCategoryBest = record !== undefined && record.score === highestScore;

                      return (
                        <View key={difficulty} style={styles.scoreRow}>
                          <Text style={[styles.difficultyLabel, { fontFamily: FontFamily.body }]}>
                            {DIFFICULTY_LABELS[difficulty]}
                          </Text>
                          <View style={styles.scoreColumn}>
                            {record ? (
                              <>
                                <Text style={[
                                  styles.scoreValue,
                                  isCategoryBest && styles.categoryBest,
                                  { fontFamily: FontFamily.monoBold },
                                ]}>
                                  {record.score.toLocaleString()}
                                </Text>
                                <Text style={[styles.scoreDate, { fontFamily: FontFamily.body }]}>
                                  {formatRecordDate(record.achievedAt)}
                                </Text>
                              </>
                            ) : (
                              <Text style={[styles.emptyScore, { fontFamily: FontFamily.mono }]}>
                                —
                              </Text>
                            )}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  content: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xxxl,
    gap: Spacing.lg,
  },
  intro: {
    gap: Spacing.xs,
  },
  eyebrow: {
    color: Colors.primary,
    fontSize: FontSize.xs,
    letterSpacing: 1.4,
  },
  description: {
    color: Colors.muted,
    fontSize: FontSize.sm,
  },
  statusState: {
    minHeight: 120,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  statusText: {
    color: Colors.muted,
    fontSize: FontSize.sm,
    textAlign: 'center',
  },
  categoryCards: {
    gap: Spacing.md,
  },
  categoryCard: {
    width: '100%',
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
    padding: Spacing.md,
  },
  categoryTitle: {
    color: Colors.primary,
    fontSize: FontSize.md,
  },
  scoreRows: {
    marginTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.bgBorder,
  },
  scoreRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: Colors.bgBorder,
    paddingVertical: Spacing.xs,
  },
  difficultyLabel: {
    flex: 1,
    color: Colors.offWhite,
    fontSize: FontSize.sm,
  },
  scoreColumn: {
    width: 144,
    minHeight: 36,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  scoreValue: {
    color: Colors.white,
    fontSize: FontSize.md,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  categoryBest: {
    color: Colors.primary,
  },
  scoreDate: {
    color: Colors.muted,
    fontSize: FontSize.xs,
    textAlign: 'right',
  },
  emptyScore: {
    color: Colors.muted,
    fontSize: FontSize.md,
    textAlign: 'right',
  },
});
