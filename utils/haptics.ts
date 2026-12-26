import * as Haptics from 'expo-haptics';
import { useProgressStore } from '../store/progressStore';

export type HapticKind =
  | 'key'
  | 'success'
  | 'wrong'
  | 'miss'
  | 'clear'
  | 'impact'
  | 'game-over';

const MIN_INTERVAL_MS: Record<HapticKind, number> = {
  key: 45,
  success: 120,
  wrong: 120,
  miss: 180,
  clear: 180,
  impact: 65,
  'game-over': 250,
};

const lastTriggeredAt: Partial<Record<HapticKind, number>> = {};

/** All native feedback is gated by the live setting and rate-limited per event. */
export function triggerHaptic(kind: HapticKind): void {
  if (!useProgressStore.getState().hapticsEnabled) return;

  const now = Date.now();
  const previous = lastTriggeredAt[kind] ?? 0;
  if (now - previous < MIN_INTERVAL_MS[kind]) return;
  lastTriggeredAt[kind] = now;

  const effect = (() => {
    switch (kind) {
      case 'key':
      case 'impact':
        return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      case 'success':
        return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      case 'wrong':
      case 'game-over':
        return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      case 'miss':
        return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      case 'clear':
        return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  })();

  void effect.catch(() => {
    // Haptics can be unavailable in web previews and when the OS suppresses them.
  });
}
