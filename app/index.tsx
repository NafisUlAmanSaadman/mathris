import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useGameStore } from '../store/gameStore';
import { useProgressStore } from '../store/progressStore';
import { Colors, colorWithOpacity, FontFamily, FontSize, Spacing, Radius } from '../constants/theme';
import { CATEGORIES, CATEGORY_LABELS, DIFFICULTIES, DIFFICULTY_LABELS, type Category, type Difficulty } from '../constants/config';
import MenuSkiaRain from '../components/MenuSkiaRain';
import { DashboardIcon, GearIcon, InfoIcon, PracticeIcon, TrophyIcon } from '../components/Icons';
import { triggerHaptic } from '../utils/haptics';

const CATEGORY_SUBTITLES: Record<Category, string> = {
  arithmetic: '+  −  ×  ÷',
  algebra: 'One-variable equations, e.g. 2X − 3 = 7',
  systems: 'Two-equation systems, e.g. 5X + 3Y = 13',
};

const TITLE_LETTERS = [
  { char: 'M', color: Colors.brickO },
  { char: 'A', color: Colors.brickI },
  { char: 'T', color: Colors.brickS },
  { char: 'H', color: Colors.primary },
  { char: 'R', color: Colors.brickL },
  { char: 'I', color: Colors.brickJ },
  { char: 'S', color: Colors.brickT },
];

export default function MenuScreen() {
  const router = useRouter();
  const setMode = useGameStore(s => s.setMode);
  const resetGame = useGameStore(s => s.resetGame);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const {
    xp,
    level,
    totalGames,
    selectedCategory,
    categoryDifficulties,
    adaptiveModeEnabled,
    hapticsEnabled,
    toggleAdaptiveMode,
    toggleHaptics,
    selectCategory,
    selectCategoryDifficulty,
  } = useProgressStore();

  const headingFont = FontFamily.heading;
  const headingMediumFont = FontFamily.headingMedium;
  const bodyFont = FontFamily.body;
  const monoBoldFont = FontFamily.monoBold;

  const handlePlay = () => {
    triggerHaptic('impact');
    resetGame();
    setMode(selectedCategory, categoryDifficulties[selectedCategory]);
    router.push('/game');
  };

  const handleSelectCategory = (category: Category) => {
    triggerHaptic('impact');
    void selectCategory(category);
  };

  const handleSelectDifficulty = (category: Category, difficulty: Difficulty) => {
    triggerHaptic('impact');
    void selectCategoryDifficulty(category, difficulty);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      {/* 60fps Skia Rain in background */}
      <MenuSkiaRain />

      {/* Subtle background math symbols */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Text style={[styles.bgSymbol, { top: '12%', left: '7%', fontSize: 22, fontFamily: monoBoldFont }]}>x² + y²</Text>
        <Text style={[styles.bgSymbol, { top: '20%', right: '10%', fontSize: 26, fontFamily: monoBoldFont }]}>π</Text>
        <Text style={[styles.bgSymbol, { top: '52%', right: '8%', fontSize: 24, fontFamily: monoBoldFont }]}>Σ</Text>
        <Text style={[styles.bgSymbol, { top: '80%', left: '9%', fontSize: 22, fontFamily: monoBoldFont }]}>÷</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Compact logo + tagline header */}
        <View style={styles.header}>
          <View style={styles.titleContainer}>
            {TITLE_LETTERS.map((item, idx) => (
              <Text
                key={idx}
                style={[styles.titleChar, { color: item.color, fontFamily: headingFont }]}
              >
                {item.char}
              </Text>
            ))}
          </View>
          <View style={styles.taglineBanner}>
            <Text style={[styles.taglineText, { fontFamily: headingMediumFont }]}>
              PLAY. SOLVE. BLOCK!
            </Text>
          </View>
        </View>

        {/* Three evenly spaced stat chips */}
        <View style={styles.statsRow}>
          <View style={styles.statChip}>
            <Text style={[styles.statValue, { fontFamily: monoBoldFont }]}>{level}</Text>
            <Text style={[styles.statLabel, { fontFamily: bodyFont }]}>Level</Text>
          </View>
          <View style={styles.statChip}>
            <Text style={[styles.statValue, { fontFamily: monoBoldFont }]}>{xp.toLocaleString()}</Text>
            <Text style={[styles.statLabel, { fontFamily: bodyFont }]}>XP</Text>
          </View>
          <View style={styles.statChip}>
            <Text style={[styles.statValue, { fontFamily: monoBoldFont }]}>{totalGames}</Text>
            <Text style={[styles.statLabel, { fontFamily: bodyFont }]}>
              {totalGames === 1 ? 'game' : 'games'}
            </Text>
          </View>
        </View>

        {/* Category cards — difficulty row shown only inside the selected card */}
        <View style={styles.categoryCards}>
          {CATEGORIES.map(category => {
            const active = selectedCategory === category;
            const selectedDifficulty = categoryDifficulties[category];
            return (
              <View key={category} style={[styles.categoryCard, active && styles.categoryCardActive]}>
                <TouchableOpacity
                  style={styles.categoryHeaderRow}
                  onPress={() => handleSelectCategory(category)}
                  activeOpacity={0.8}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                >
                  <View style={styles.categoryCopy}>
                    <Text style={[styles.categoryTitle, { fontFamily: headingFont }, active && styles.categoryTitleActive]}>
                      {CATEGORY_LABELS[category]}
                    </Text>
                    <Text
                      style={[
                        styles.categorySubtitle,
                        category === 'arithmetic' && styles.arithmeticSymbols,
                        active && styles.categorySubtitleActive,
                        { fontFamily: category === 'arithmetic' ? monoBoldFont : bodyFont },
                      ]}
                    >
                      {CATEGORY_SUBTITLES[category]}
                    </Text>
                  </View>
                  <View style={[styles.radioOuter, active && styles.radioOuterActive]}>
                    {active && <View style={styles.radioInner} />}
                  </View>
                </TouchableOpacity>

                {active && (
                  <View style={styles.segmentedContainer}>
                    {DIFFICULTIES.map(difficulty => {
                      const isSelected = selectedDifficulty === difficulty;
                      return (
                        <TouchableOpacity
                          key={difficulty}
                          style={[styles.segment, isSelected && styles.segmentActive]}
                          onPress={() => handleSelectDifficulty(category, difficulty)}
                          activeOpacity={0.8}
                          accessibilityRole="button"
                          accessibilityState={{ selected: isSelected }}
                        >
                          <Text
                            style={[
                              styles.segmentText,
                              { fontFamily: headingMediumFont },
                              isSelected && styles.segmentTextActive,
                            ]}
                          >
                            {DIFFICULTY_LABELS[difficulty]}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>
            );
          })}
        </View>

        {/* Primary Play CTA */}
        <TouchableOpacity style={styles.playButton} onPress={handlePlay} activeOpacity={0.85}>
          <Text style={[styles.playButtonText, { fontFamily: headingFont }]}>Play</Text>
        </TouchableOpacity>

        {/* Outlined action bar with icons */}
        <View style={styles.actionBar}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => {
              triggerHaptic('impact');
              router.push('/dashboard');
            }}
            activeOpacity={0.8}
          >
            <DashboardIcon size={20} color={Colors.primaryLight} />
            <Text style={[styles.actionBtnText, { fontFamily: headingMediumFont }]}>Dashboard</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => {
              triggerHaptic('impact');
              router.push('/topic-select');
            }}
            activeOpacity={0.8}
          >
            <PracticeIcon size={20} color={Colors.brickI} />
            <Text style={[styles.actionBtnText, { fontFamily: headingMediumFont }]}>Practice</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, settingsOpen && styles.actionBtnActive]}
            onPress={() => {
              triggerHaptic('impact');
              setSettingsOpen(!settingsOpen);
            }}
            activeOpacity={0.8}
          >
            <GearIcon size={20} color={settingsOpen ? Colors.primary : Colors.offWhite} />
            <Text style={[styles.actionBtnText, settingsOpen && styles.actionBtnTextActive, { fontFamily: headingMediumFont }]} numberOfLines={1}>
              Settings
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => {
              triggerHaptic('impact');
              router.push('/credits');
            }}
            activeOpacity={0.8}
          >
            <InfoIcon size={20} color={Colors.brickO} />
            <Text style={[styles.actionBtnText, { fontFamily: headingMediumFont }]} numberOfLines={1}>
              Credits
            </Text>
          </TouchableOpacity>
        </View>

        {/* Expandable Settings panel */}
        {settingsOpen && (
          <View style={styles.settingsBox}>
            <View style={styles.settingRow}>
              <View style={styles.settingTextContainer}>
                <Text style={[styles.settingName, { fontFamily: headingMediumFont }]}>Haptic feedback</Text>
                <Text style={[styles.settingDesc, { fontFamily: bodyFont }]}>Vibrate on key clicks and solving</Text>
              </View>
              <Switch
                value={hapticsEnabled}
                onValueChange={() => {
                  triggerHaptic('impact');
                  toggleHaptics();
                }}
                trackColor={{ false: Colors.bgSurface, true: colorWithOpacity(Colors.primary, 0.45) }}
                thumbColor={hapticsEnabled ? Colors.primary : Colors.muted}
              />
            </View>

            <View style={styles.divider} />

            <View style={styles.settingRow}>
              <View style={styles.settingTextContainer}>
                <Text style={[styles.settingName, { fontFamily: headingMediumFont }]}>Adaptive difficulty</Text>
                <Text style={[styles.settingDesc, { fontFamily: bodyFont }]}>Target equations you struggle with</Text>
              </View>
              <Switch
                value={adaptiveModeEnabled}
                onValueChange={() => {
                  triggerHaptic('impact');
                  toggleAdaptiveMode();
                }}
                trackColor={{ false: Colors.bgSurface, true: colorWithOpacity(Colors.primary, 0.45) }}
                thumbColor={adaptiveModeEnabled ? Colors.primary : Colors.muted}
              />
            </View>

            <View style={styles.divider} />

            <TouchableOpacity
              style={styles.settingsDestination}
              onPress={() => {
                triggerHaptic('impact');
                router.push('/high-scores');
              }}
              activeOpacity={0.8}
              accessibilityRole="button"
            >
              <TrophyIcon size={20} color={Colors.streak} />
              <View style={styles.settingTextContainer}>
                <Text style={[styles.settingName, { fontFamily: headingMediumFont }]}>My High Scores</Text>
                <Text style={[styles.settingDesc, { fontFamily: bodyFont }]}>View your personal bests</Text>
              </View>
              <Text style={[styles.settingsDestinationChevron, { fontFamily: monoBoldFont }]}>›</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Brief bottom instruction with safe breathing room */}
        <View style={styles.howToCard}>
          <Text style={[styles.howToTitle, { fontFamily: headingMediumFont }]}>How to play</Text>
          <Text style={[styles.principlesText, { fontFamily: bodyFont }]}>
            Solve the equation before the brick lands — correct answers clear it right away.
            Use Freeze to pause or Hint for steps.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  container: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xxl,
    gap: Spacing.lg,
  },
  bgSymbol: {
    position: 'absolute',
    color: Colors.bgBorder,
    opacity: 0.16,
  },
  header: {
    alignItems: 'center',
    gap: Spacing.xs,
    paddingTop: Spacing.xs,
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleChar: {
    fontSize: 36,
    letterSpacing: 3,
    textShadowColor: 'rgba(0, 0, 0, 0.7)',
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 3,
  },
  taglineBanner: {
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.full,
    paddingVertical: 4,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  taglineText: {
    color: Colors.primaryLight,
    fontSize: 11,
    letterSpacing: 1.5,
  },
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  statChip: {
    flex: 1,
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    alignItems: 'center',
    gap: 2,
  },
  statValue: {
    color: Colors.primary,
    fontSize: FontSize.lg,
  },
  statLabel: {
    color: Colors.offWhite,
    fontSize: FontSize.xs,
    letterSpacing: 0.5,
  },
  categoryCards: {
    gap: Spacing.sm,
  },
  categoryCard: {
    width: '100%',
    gap: Spacing.md,
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
    padding: Spacing.md,
  },
  categoryCardActive: {
    borderColor: Colors.primary,
    borderWidth: 1.5,
    backgroundColor: colorWithOpacity(Colors.primary, 0.08),
  },
  categoryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  categoryCopy: {
    flex: 1,
    gap: 3,
  },
  categoryTitle: {
    color: Colors.white,
    fontSize: FontSize.lg,
  },
  categoryTitleActive: {
    color: Colors.primaryLight,
  },
  categorySubtitle: {
    color: Colors.offWhite,
    fontSize: FontSize.sm,
    lineHeight: 19,
  },
  categorySubtitleActive: {
    color: Colors.white,
  },
  arithmeticSymbols: {
    fontSize: FontSize.md,
    letterSpacing: 1.5,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: Radius.full,
    borderWidth: 2,
    borderColor: Colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: {
    borderColor: Colors.primary,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
  },
  segmentedContainer: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: Radius.md,
    backgroundColor: Colors.bgSurface,
    borderWidth: 1,
    borderColor: '#4A5670',
  },
  segmentActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primaryLight,
  },
  segmentText: {
    color: Colors.white,
    fontSize: FontSize.sm,
  },
  segmentTextActive: {
    color: Colors.bg,
  },
  playButton: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.lg,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButtonText: {
    color: Colors.bg,
    fontSize: FontSize.xl,
    letterSpacing: 1.5,
  },
  actionBar: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  actionBtn: {
    flex: 1,
    minHeight: 56,
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#4A5670',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: Spacing.xs,
  },
  actionBtnActive: {
    borderColor: Colors.primary,
    backgroundColor: colorWithOpacity(Colors.primary, 0.1),
  },
  actionBtnText: {
    color: Colors.white,
    fontSize: FontSize.xs,
    letterSpacing: 0.3,
  },
  actionBtnTextActive: {
    color: Colors.primaryLight,
  },
  settingsBox: {
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
    gap: Spacing.md,
    marginTop: -Spacing.xs,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  settingTextContainer: {
    flex: 1,
  },
  settingName: {
    color: Colors.white,
    fontSize: FontSize.md,
  },
  settingDesc: {
    color: Colors.muted,
    fontSize: FontSize.xs,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.bgBorder,
  },
  settingsDestination: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 44,
  },
  settingsDestinationChevron: {
    color: Colors.offWhite,
    fontSize: FontSize.xl,
  },
  howToCard: {
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
    padding: Spacing.md,
    gap: 4,
  },
  howToTitle: {
    color: Colors.white,
    fontSize: FontSize.sm,
  },
  principlesText: {
    color: Colors.offWhite,
    fontSize: FontSize.xs,
    lineHeight: 18,
  },
});
