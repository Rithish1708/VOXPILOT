import { supabase } from './supabase';
import type { ActivityEntry } from './types';

export async function logActivity(actor: string, action: string, detail = '') {
  const entry: Omit<ActivityEntry, 'id' | 'created_at'> = { actor, action, detail };
  const { error } = await supabase.from('activity_log').insert(entry);
  if (error) console.error('activity log failed:', error.message);
}

export function timeAgo(iso: string): string {
  const seconds = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}
