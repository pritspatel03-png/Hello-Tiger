import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Kept on this phone only: we never learn who the friend is or when the date is.
export type Checkin = { at: number; name: string; match: string };
export type Friend = { name: string; phone: string };
const read = async <T,>(key: string): Promise<T | null> => { try { return JSON.parse((await AsyncStorage.getItem(key)) ?? 'null'); } catch { return null; } };
export const getCheckin = () => read<Checkin>('checkin');
export const getFriend = () => read<Friend>('friend');
export const saveFriend = (f: Friend) => AsyncStorage.setItem('friend', JSON.stringify(f));
export const forgetPhone = () => AsyncStorage.multiRemove(['checkin', 'friend']);

// false means the phone won't remind them, and the screen must say so.
export async function setCheckin(x: Checkin): Promise<boolean> {
  await AsyncStorage.setItem('checkin', JSON.stringify(x));
  if (Platform.OS === 'web') return false;
  return remind(x.at).catch(() => false);
}
async function remind(date: number) {
  const N = await import('expo-notifications');
  // if the loud channel can't be made, a reminder on the default one still beats none
  const loud = Platform.OS === 'android' && !!(await N.setNotificationChannelAsync('checkin', { name: 'Safety check-in', importance: N.AndroidImportance.HIGH }).catch(() => null));
  if (!(await N.getPermissionsAsync()).granted && !(await N.requestPermissionsAsync()).granted) return false;
  // no name: this shows on the lock screen. Same identifier, so a new plan replaces the old reminder
  await N.scheduleNotificationAsync({ identifier: 'checkin', content: { title: 'Hello Tiger', body: 'Quick check-in', sound: true }, trigger: { type: N.SchedulableTriggerInputTypes.DATE, date, ...(loud && { channelId: 'checkin' }) } });
  return true;
}
export async function clearCheckin() {
  await AsyncStorage.removeItem('checkin');
  if (Platform.OS === 'web') return;
  try { const N = await import('expo-notifications'); await N.cancelScheduledNotificationAsync('checkin'); await N.dismissNotificationAsync('checkin'); } catch { /* nothing was set */ }
}
