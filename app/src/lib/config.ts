import { got } from './data';
import { supabase } from './supabase';

export const loadConfig = () => got(supabase.from('app_config').select('min_version, closed_message, signups_close').single()) as Promise<{ min_version: string; closed_message: string | null; signups_close: string | null }>;
