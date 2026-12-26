import React, { useEffect, useRef } from 'react';
import {
  Animated,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { BackChevronIcon } from '../components/Icons';
import { Colors, colorWithOpacity, FontFamily, FontSize, Radius, Spacing } from '../constants/theme';
import { triggerHaptic } from '../utils/haptics';

export default function CreditsScreen() {
  const router = useRouter();
  const profileOpacity = useRef(new Animated.Value(0)).current;
  const aboutOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.stagger(90, [
      Animated.timing(profileOpacity, {
        toValue: 1,
        duration: 320,
        useNativeDriver: true,
      }),
      Animated.timing(aboutOpacity, {
        toValue: 1,
        duration: 320,
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [profileOpacity, aboutOpacity]);

  const handleBack = () => {
    triggerHaptic('impact');
    router.back();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.backBtn}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <BackChevronIcon size={22} color={Colors.offWhite} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { fontFamily: FontFamily.heading }]}>Credits</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Card */}
        <Animated.View style={[styles.card, styles.profileCard, { opacity: profileOpacity }]}>
          <View style={styles.avatar}>
            <Text style={[styles.avatarText, { fontFamily: FontFamily.heading }]}>S</Text>
          </View>

          <View style={styles.profileText}>
            <Text style={[styles.name, { fontFamily: FontFamily.heading }]}>Saadman</Text>
            <Text style={[styles.role, { fontFamily: FontFamily.headingMedium }]}>
              Developer of Mathris
            </Text>
            <Text style={[styles.bio, { fontFamily: FontFamily.body }]}>
              Software Engineering student, Daffodil International University
            </Text>
          </View>
        </Animated.View>

        {/* About the game Card */}
        <Animated.View style={[styles.card, { opacity: aboutOpacity }]}>
          <Text style={[styles.sectionEyebrow, { fontFamily: FontFamily.monoBold }]}>
            ABOUT THE GAME
          </Text>
          <Text style={[styles.aboutBody, { fontFamily: FontFamily.body }]}>
            Mathris is a math puzzle game with falling blocks. Solve arithmetic,
            one-variable equations, and X &amp; Y systems before each brick lands,
            build streaks, and review tricky problems at your own pace — all offline,
            with no ads.
          </Text>
        </Animated.View>

        {/* Footer Tagline */}
        <View style={styles.footer}>
          <View style={styles.footerDivider} />
          <Text style={[styles.tagline, { fontFamily: FontFamily.headingMedium }]}>
            Play. Solve. Block!
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  backBtn: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.bgSurface,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
  },
  headerSpacer: {
    width: 48,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    color: Colors.white,
    fontSize: FontSize.xl,
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xxl,
    gap: Spacing.lg,
  },
  card: {
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  profileCard: {
    alignItems: 'center',
    paddingVertical: Spacing.xxl,
    gap: Spacing.lg,
  },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: Radius.full,
    backgroundColor: colorWithOpacity(Colors.primary, 0.16),
    borderWidth: 2,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: Colors.primaryLight,
    fontSize: FontSize.display + 6,
    lineHeight: FontSize.display + 10,
  },
  profileText: {
    alignItems: 'center',
    gap: Spacing.xs,
  },
  name: {
    color: Colors.white,
    fontSize: FontSize.xxl,
    letterSpacing: 0.4,
  },
  role: {
    color: Colors.primaryLight,
    fontSize: FontSize.md,
  },
  bio: {
    color: Colors.offWhite,
    fontSize: FontSize.sm,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 2,
  },
  sectionEyebrow: {
    color: Colors.primary,
    fontSize: FontSize.xs,
    letterSpacing: 1.4,
  },
  aboutBody: {
    color: Colors.offWhite,
    fontSize: FontSize.md,
    lineHeight: 23,
  },
  footer: {
    marginTop: 'auto',
    paddingTop: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.md,
  },
  footerDivider: {
    width: 48,
    height: 2,
    borderRadius: Radius.full,
    backgroundColor: colorWithOpacity(Colors.primary, 0.55),
  },
  tagline: {
    color: Colors.white,
    fontSize: FontSize.md,
    letterSpacing: 1.4,
  },
});
