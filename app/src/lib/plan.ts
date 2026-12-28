import { Linking } from 'react-native';
import { ring } from './api';
import { cache } from './cache';
import { addMessage, type Message } from './chat';
import type { Plan } from './data';
import { supabase } from './supabase';

/** Opens Google Calendar with the date filled in. Never a name: calendars get shown to other people */
export const addToGoogle = (p: Plan) => {
  const t = (d: Date) => d.toISOString().replace(/[-:]|\.\d+/g, ''), q = new URLSearchParams({ action: 'TEMPLATE', text: p.idea, dates: `${t(p.at)}/${t(new Date(+p.at + 2 * 3600000))}`, location: p.place });
  return Linking.openURL(`https://calendar.google.com/calendar/render?${q}`).catch(() => {});
};
/** Asks a match out: a green card in the chat they can say "I’m in" to */
export async function askOut(match: string, uid: string, x: { at: Date; idea: string; place: string }) {
  const { data, error } = await supabase.from('messages').insert({ match_id: match, sender: uid, kind: 'plan', body: JSON.stringify({ at: x.at.toISOString(), idea: x.idea.trim(), place: x.place.trim() }) }).select('id, match_id, sender, kind, body, created_at, hearted').single();
  if (error) throw error;
  addMessage(data as Message); ring(); void cache.invalidateQueries({ queryKey: ['chats'] });
}
