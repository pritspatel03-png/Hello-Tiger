import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { getAccess } from './login';

// Supabase is our database, files and live chat. Login is our own, so every request carries our key (login.ts).
// supabase.auth is switched off on purpose. Only the publishable key belongs in the app: anyone can read what ships inside it.
export const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL!, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
  accessToken: getAccess, db: { timeout: 15_000, retry: false }, // cache.tsx already tries again. Both together made one failure 16 requests
});
