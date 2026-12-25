import { ring } from './api';
import { cache } from './cache';
import { addMessage, type Message } from './chat';
import { supabase } from './supabase';

/** Asks a match out: a green card in the chat they can say "I’m in" to */
export async function askOut(match: string, uid: string, x: { at: Date; idea: string; place: string }) {
  const { data, error } = await supabase.from('messages').insert({ match_id: match, sender: uid, kind: 'plan', body: JSON.stringify({ at: x.at.toISOString(), idea: x.idea.trim(), place: x.place.trim() }) }).select('id, match_id, sender, kind, body, created_at, hearted').single();
  if (error) throw error;
  addMessage(data as Message); ring(); void cache.invalidateQueries({ queryKey: ['chats'] });
}
