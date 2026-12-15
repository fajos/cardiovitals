import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { ReminderItem } from '../types';

const ANDROID_CHANNEL_ID = 'cardiovitals-alarms';

// Show notifications with sound even when the app is in the foreground
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
    name: 'CardioVitals Health Alarms',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
    vibrationPattern: [0, 300, 200, 300],
    lightColor: '#e11d48',
  });
}

export async function requestAlarmPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    await ensureAndroidChannel();
    const { status: existing } = await Notifications.getPermissionsAsync();
    if (existing === 'granted') return true;
    const { status } = await Notifications.requestPermissionsAsync();
    return status === 'granted';
  } catch {
    return false;
  }
}

export async function getAlarmPermissionStatus(): Promise<'granted' | 'denied' | 'undetermined' | 'web'> {
  if (Platform.OS === 'web') return 'web';
  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status === 'granted') return 'granted';
    if (status === 'denied') return 'denied';
    return 'undetermined';
  } catch {
    return 'undetermined';
  }
}

function parseTime(timeStr: string): { hour: number; minute: number } | null {
  const parts = timeStr.trim().split(':');
  if (parts.length !== 2) return null;
  const hour = parseInt(parts[0], 10);
  const minute = parseInt(parts[1], 10);
  if (isNaN(hour) || isNaN(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }
  return { hour, minute };
}

function getNotificationBody(rem: ReminderItem): string {
  if (rem.notes && rem.notes.trim().length > 0) {
    return rem.notes.trim();
  }
  switch (rem.type) {
    case 'bp':
      return 'Time to sit quietly for 5 minutes and log your blood pressure.';
    case 'medication':
      return 'Time to take your scheduled medication.';
    case 'water':
      return 'Hydration check — drink a glass of water.';
    case 'sugar':
      return 'Time to check and log your blood glucose.';
    case 'hr':
      return 'Time to measure your heart rate.';
    default:
      return 'Scheduled CardioVitals Pro health reminder.';
  }
}

/**
 * Cancels all existing scheduled local notifications and schedules real OS alarms
 * for every enabled reminder.
 */
export async function syncAlarmsWithOS(reminders: ReminderItem[]): Promise<number> {
  if (Platform.OS === 'web') return 0;
  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') return 0;

    await ensureAndroidChannel();
    await Notifications.cancelAllScheduledNotificationsAsync();

    let scheduledCount = 0;

    for (const rem of reminders) {
      if (!rem.enabled) continue;
      const parsed = parseTime(rem.time);
      if (!parsed) continue;

      const content: Notifications.NotificationContentInput = {
        title: `CardioVitals · ${rem.title}`,
        body: getNotificationBody(rem),
        sound: 'default',
        data: { reminderId: rem.id, type: rem.type },
      };

      const channelPart = Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {};

      if (rem.daysOfWeek.length === 7 || rem.daysOfWeek.length === 0) {
        await Notifications.scheduleNotificationAsync({
          content,
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour: parsed.hour,
            minute: parsed.minute,
            ...channelPart,
          },
        });
        scheduledCount++;
      } else {
        // ReminderItem uses 0=Sun..6=Sat; Expo WEEKLY trigger uses 1=Sun..7=Sat
        for (const dayIdx of rem.daysOfWeek) {
          const weekday = dayIdx + 1;
          await Notifications.scheduleNotificationAsync({
            content,
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
              weekday,
              hour: parsed.hour,
              minute: parsed.minute,
              ...channelPart,
            },
          });
          scheduledCount++;
        }
      }
    }

    return scheduledCount;
  } catch (e) {
    console.warn('Failed to sync alarms with OS:', e);
    return 0;
  }
}

/**
 * Schedules a real OS test notification 5 seconds from now so the user can
 * verify alarm delivery & sound immediately.
 */
export async function scheduleTestAlarm(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const granted = await requestAlarmPermissions();
  if (!granted) return false;

  await ensureAndroidChannel();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'CardioVitals Pro · Alarm Test',
      body: 'Your health alarms are active and working properly!',
      sound: 'default',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 5,
      ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {}),
    },
  });
  return true;
}
