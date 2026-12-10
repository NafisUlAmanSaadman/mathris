import React, { useEffect, useState } from 'react';
import { Modal, Switch, Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { Colors, FontSize, Radius, Spacing } from '../constants/theme';
import { isMuted, setMuted } from '../engine/audio';
import { useFontFamily, useProgressStore } from '../store/progressStore';

interface Props {
  visible: boolean;
  confirmExitOnOpen?: boolean;
  onResume: () => void;
  onExit: () => void;
}

export default function PauseSettingsModal({ visible, confirmExitOnOpen = false, onResume, onExit }: Props) {
  const headingFont = useFontFamily('headingMedium');
  const bodyFont = useFontFamily('body');
  const hapticsEnabled = useProgressStore(state => state.hapticsEnabled);
  const toggleHaptics = useProgressStore(state => state.toggleHaptics);
  const [soundEnabled, setSoundEnabled] = useState(!isMuted());
  const [confirmExit, setConfirmExit] = useState(false);

  useEffect(() => {
    if (visible) {
      setSoundEnabled(!isMuted());
      setConfirmExit(confirmExitOnOpen);
    }
  }, [visible, confirmExitOnOpen]);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setMuted(!next);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onResume}>
      <View style={styles.scrim}>
        <View style={styles.card}>
          <Text style={[styles.eyebrow, { fontFamily: bodyFont }]}>GAME PAUSED</Text>
          <Text style={[styles.title, { fontFamily: headingFont }]}>
            {confirmExit ? 'Leave this game?' : 'Quick settings'}
          </Text>

          {confirmExit ? (
            <Text style={[styles.description, { fontFamily: bodyFont }]}>Your current run will end and return to the main menu.</Text>
          ) : (
            <View style={styles.options}>
              <View style={styles.optionRow}>
                <View style={styles.optionCopy}>
                  <Text style={[styles.optionTitle, { fontFamily: headingFont }]}>Sound effects</Text>
                  <Text style={[styles.optionDescription, { fontFamily: bodyFont }]}>Game feedback and effects</Text>
                </View>
                <Switch
                  value={soundEnabled}
                  onValueChange={toggleSound}
                  trackColor={{ false: Colors.bgBorder, true: Colors.primary }}
                  thumbColor={Colors.white}
                  accessibilityLabel="Sound effects"
                />
              </View>
              <View style={styles.optionRow}>
                <View style={styles.optionCopy}>
                  <Text style={[styles.optionTitle, { fontFamily: headingFont }]}>Haptics</Text>
                  <Text style={[styles.optionDescription, { fontFamily: bodyFont }]}>Vibration on key actions</Text>
                </View>
                <Switch
                  value={hapticsEnabled}
                  onValueChange={() => void toggleHaptics()}
                  trackColor={{ false: Colors.bgBorder, true: Colors.primary }}
                  thumbColor={Colors.white}
                  accessibilityLabel="Haptic feedback"
                />
              </View>
            </View>
          )}

          {confirmExit ? (
            <View style={styles.actions}>
              <TouchableOpacity style={styles.secondaryButton} onPress={() => setConfirmExit(false)} activeOpacity={0.8}>
                <Text style={[styles.secondaryText, { fontFamily: headingFont }]}>Stay</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.exitButton} onPress={onExit} activeOpacity={0.8}>
                <Text style={[styles.primaryText, { fontFamily: headingFont }]}>Leave game</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.actions}>
              <TouchableOpacity style={styles.secondaryButton} onPress={() => setConfirmExit(true)} activeOpacity={0.8}>
                <Text style={[styles.secondaryText, { fontFamily: headingFont }]}>Exit to menu</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.resumeButton} onPress={onResume} activeOpacity={0.8}>
                <Text style={[styles.primaryText, { fontFamily: headingFont }]}>Resume game</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: 'rgba(5, 8, 16, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
    padding: Spacing.xl,
  },
  eyebrow: {
    color: Colors.primaryLight,
    fontSize: FontSize.xs,
    letterSpacing: 1.8,
    marginBottom: Spacing.xs,
  },
  title: { color: Colors.white, fontSize: FontSize.xl, marginBottom: Spacing.lg },
  description: { color: Colors.muted, fontSize: FontSize.md, lineHeight: 22, marginBottom: Spacing.lg },
  options: { gap: Spacing.md, marginBottom: Spacing.lg },
  optionRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.bgBorder,
    paddingBottom: Spacing.sm,
  },
  optionCopy: { flex: 1, gap: 2 },
  optionTitle: { color: Colors.offWhite, fontSize: FontSize.md },
  optionDescription: { color: Colors.muted, fontSize: FontSize.xs },
  actions: { gap: Spacing.sm },
  resumeButton: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
  },
  exitButton: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.danger,
    borderRadius: Radius.md,
  },
  secondaryButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.bgBorder,
  },
  primaryText: { color: Colors.white, fontSize: FontSize.md },
  secondaryText: { color: Colors.offWhite, fontSize: FontSize.md },
});
