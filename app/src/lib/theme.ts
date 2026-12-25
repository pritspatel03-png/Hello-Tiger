import { reloadAppAsync } from 'expo';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// `hot` is gold for words and icons on the page. On the light look plain gold is too pale to read.
const NIGHT = { night: '#14110a', bar: '#1a150c', card: '#1f190f', raised: '#2a2114', line: '#453619', edge: '#6b5630', cream: '#fff3d6', sand: '#cdb98e', faint: '#a8976c', gold: '#ffc233', hot: '#ffc233', amber: '#ffb03a', pine: '#1f5c4d', ember: '#e4572e', soft: '#ff9d7a', onGold: '#241a05', onDark: '#fff3d6' };
const BUTTER: typeof NIGHT = { ...NIGHT, night: '#fff6dd', bar: '#ffefc2', card: '#ffefc2', raised: '#ffe3a1', line: '#dfc98f', edge: '#a98a45', cream: '#241a05', sand: '#6b5522', faint: '#7a6430', hot: '#8a5200', soft: '#a3320f' };

const KEY = 'look';
// read before anything is drawn, because colours are used while files load
const read = () => { try { return Platform.OS === 'web' ? globalThis.localStorage?.getItem(KEY) : SecureStore.getItem(KEY); } catch { return null; } };
export const look: 'night' | 'butter' = read() === 'butter' ? 'butter' : 'night';
export const c = look === 'butter' ? BUTTER : NIGHT;
export async function setLook(to: typeof look) {
  if (to === look) return;
  if (Platform.OS === 'web') { localStorage.setItem(KEY, to); location.replace('/'); return; }
  await SecureStore.setItemAsync(KEY, to);
  await reloadAppAsync('new look');
}
export const font = { title: 'Anton', body: 'Inter-Regular', semi: 'Inter-Semi', bold: 'Inter-Bold', heavy: 'Inter-ExtraBold' };
