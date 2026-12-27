import type { Backend } from './backend';
import { createDemoBackend } from './demo';
import { createSupabaseBackend } from './supabase';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Sans clés Supabase, l'application démarre avec des données fictives. */
export const backend: Backend = url && key ? createSupabaseBackend(url, key) : createDemoBackend();
