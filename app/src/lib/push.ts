import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { supabase } from './supabase';

async function token() {
  if (Platform.OS === 'web' || !Device.isDevice) return null;
  // loaded late: Expo Go on Android can't do remote push and throws on import
  const N = await import('expo-notifications');
  if (Platform.OS === 'android') await N.setNotificationChannelAsync('default', { name: 'Alerts', importance: N.AndroidImportance.DEFAULT });
  const have = await N.getPermissionsAsync();
  if (!have.granted && !(await N.requestPermissionsAsync()).granted) return null;
  return (await N.getExpoPushTokenAsync({ projectId: Constants.expoConfig?.extra?.eas?.projectId })).data;
}

export async function turnOnAlerts(): Promise<string> {
  try {
    const t = await token();
    if (!t) return 'Alerts are off. You can allow them in your phone settings.';
    const { error } = await supabase.rpc('save_push_token', { t });
    return error ? 'That didn’t save. Try again.' : 'Alerts are on.';
  } catch { return 'Alerts need the installed app, not Expo Go.'; }
}
export async function turnOffAlerts() {
  try { const t = await token(); if (t) await supabase.rpc('drop_push_token', { t }); } catch { /* nothing registered */ }
}
