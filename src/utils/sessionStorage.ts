import type { PunchType } from './punchEngine';
import { supabase } from '../lib/supabase';

export interface FightSession {
  id: string;
  date: string;
  durationSec: number;
  totalStrikes: number;
  bestCombo: number;
  xpEarned: number;
  rank: string;
  counts: Record<PunchType, number>;
}

const STORAGE_KEY = 'iron_ring_sessions_v1';

// 1. Instant local load
export function loadSessions(): FightSession[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as FightSession[]) : [];
  } catch {
    return [];
  }
}

// 2. Cloud load from Supabase
export async function fetchCloudSessions(): Promise<FightSession[]> {
  if (!supabase) return loadSessions();

  const { data, error } = await supabase
    .from('fight_sessions')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error || !data) {
    console.error('Supabase fetch error:', error);
    return loadSessions();
  }

  const mapped: FightSession[] = data.map((row) => ({
    id: String(row.id),
    date: row.date_label,
    durationSec: row.duration_sec,
    totalStrikes: row.total_strikes,
    bestCombo: row.best_combo,
    xpEarned: row.xp_earned,
    rank: row.rank,
    counts: row.counts as Record<PunchType, number>,
  }));

  localStorage.setItem(STORAGE_KEY, JSON.stringify(mapped));
  return mapped;
}

// 3. Save locally + sync to Supabase
export function saveSession(session: FightSession): FightSession[] {
  const existing = loadSessions();
  const updated = [session, ...existing].slice(0, 50);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));

  if (supabase) {
    supabase
      .from('fight_sessions')
      .insert([
        {
          date_label: session.date,
          duration_sec: session.durationSec,
          total_strikes: session.totalStrikes,
          best_combo: session.bestCombo,
          xp_earned: session.xpEarned,
          rank: session.rank,
          counts: session.counts,
        },
      ])
      .then(({ error }) => {
        if (error) console.error('Supabase insert error:', error);
      });
  }

  return updated;
}

// 4. Clear local history
export function clearSessions(): void {
  localStorage.removeItem(STORAGE_KEY);
}