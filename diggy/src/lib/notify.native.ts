import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { dLabel, startOfDay, reminderTimes } from './calendar';
import type { VaultData } from './vault';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function ensurePermission() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('reminders', { name: '메모 알림', importance: AndroidImportance.DEFAULT });
  }
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** 모든 예약을 지우고 메모 알림을 다시 예약한다. 알림 내용은 기기 안에서만 만들어진다 */
export async function rescheduleAll(v: VaultData) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return;
  const now = Date.now();
  let budget = 60; // iOS는 예약 64개까지
  for (const m of v.memos) {
    if (m.remindAt == null) continue;
    const day = startOfDay(m.remindAt);
    for (const t of reminderTimes(m.remindAt, m.remindDays, now)) {
      if (budget-- <= 0) return;
      const n = Math.round((day - startOfDay(t)) / 86400000);
      await Notifications.scheduleNotificationAsync({
        content: { title: m.locked ? 'Diggy 알림' : m.title || 'Diggy', body: m.locked ? '잠긴 메모의 날짜가 다가왔어요' : `${dLabel(n)} · 잊지 마세요` },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(t), channelId: 'reminders' },
      });
    }
  }
}
