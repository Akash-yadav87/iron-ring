import { BarChart3, Flame, History, Trash2, Trophy, Zap } from 'lucide-react';
import type { FightSession } from '../utils/sessionStorage';
import type { PunchType } from '../utils/punchEngine';

interface AnalyticsDashboardProps {
  sessions: FightSession[];
  onClearHistory: () => void;
}

const STRIKE_TYPES: PunchType[] = ['JAB', 'CROSS', 'HOOK', 'UPPERCUT', 'DUCK'];

export default function AnalyticsDashboard({
  sessions,
  onClearHistory,
}: AnalyticsDashboardProps) {
  const totalRounds = sessions.length;
  const lifetimeStrikes = sessions.reduce((sum, s) => sum + s.totalStrikes, 0);
  const allTimeBestCombo = sessions.reduce((max, s) => Math.max(max, s.bestCombo), 0);
  const lifetimeXp = sessions.reduce((sum, s) => sum + s.xpEarned, 0);

  const strikeTotals: Record<PunchType, number> = {
    JAB: 0,
    CROSS: 0,
    HOOK: 0,
    UPPERCUT: 0,
    DUCK: 0,
  };

  sessions.forEach((s) => {
    STRIKE_TYPES.forEach((type) => {
      strikeTotals[type] += s.counts[type] || 0;
    });
  });

  const maxStrikeCount = Math.max(1, ...Object.values(strikeTotals));

  return (
    <section className="max-w-7xl mx-auto px-6 py-10 border-t border-white/10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <span className="text-[11px] font-bold tracking-[0.25em] uppercase text-ringVolt">
            Phase 04 • Fight Lab Telemetry
          </span>
          <h2 className="font-display text-4xl font-bold uppercase tracking-wide text-ringBone">
            Analytics & <span className="text-ringRed">History</span>
          </h2>
        </div>

        {sessions.length > 0 && (
          <button
            onClick={onClearHistory}
            className="flex items-center gap-2 border border-white/15 px-4 py-2.5 text-xs font-bold uppercase tracking-widest text-ringBone/60 hover:text-ringRed hover:border-ringRed/50 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            Clear History
          </button>
        )}
      </div>

      {/* Lifetime KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-ringSurface border border-white/10 p-5">
          <span className="text-[10px] uppercase tracking-[0.25em] text-ringBone/50 flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-ringVolt" />
            Rounds Logged
          </span>
          <p className="font-display text-4xl font-bold text-ringBone mt-2">{totalRounds}</p>
        </div>

        <div className="bg-ringSurface border border-white/10 p-5">
          <span className="text-[10px] uppercase tracking-[0.25em] text-ringBone/50 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-ringRed" />
            Lifetime Strikes
          </span>
          <p className="font-display text-4xl font-bold text-ringVolt mt-2">{lifetimeStrikes}</p>
        </div>

        <div className="bg-ringSurface border border-white/10 p-5">
          <span className="text-[10px] uppercase tracking-[0.25em] text-ringBone/50 flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-ringVolt" />
            Best Combo
          </span>
          <p className="font-display text-4xl font-bold text-ringBone mt-2">{allTimeBestCombo}x</p>
        </div>

        <div className="bg-ringSurface border border-white/10 p-5">
          <span className="text-[10px] uppercase tracking-[0.25em] text-ringBone/50 flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-ringRed" />
            Total XP
          </span>
          <p className="font-display text-4xl font-bold text-ringBone mt-2">{lifetimeXp}</p>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Strike Distribution Chart */}
        <div className="bg-ringSurface border border-white/10 p-5">
          <span className="text-[10px] uppercase tracking-[0.25em] text-ringRed font-bold flex items-center gap-1.5 mb-5">
            <BarChart3 className="w-3.5 h-3.5" />
            Strike Distribution
          </span>

          <div className="flex flex-col gap-4">
            {STRIKE_TYPES.map((type) => {
              const count = strikeTotals[type];
              const pct = Math.round((count / maxStrikeCount) * 100);
              return (
                <div key={type}>
                  <div className="flex justify-between text-xs font-bold tracking-widest mb-1.5">
                    <span className="text-ringBone/70">{type}</span>
                    <span className="text-ringVolt">{count}</span>
                  </div>
                  <div className="w-full h-2 bg-white/10 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ${
                        type === 'DUCK' ? 'bg-ringBone/70' : 'bg-ringRed'
                      }`}
                      style={{ width: `${count > 0 ? Math.max(pct, 4) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Rounds Log */}
        <div className="lg:col-span-2 bg-ringSurface border border-white/10 p-5 overflow-x-auto">
          <span className="text-[10px] uppercase tracking-[0.25em] text-ringVolt font-bold block mb-4">
            Recent Fight Log
          </span>

          {sessions.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-white/15">
              <p className="font-display text-xl uppercase tracking-widest text-ringBone/60">
                No Rounds Completed Yet
              </p>
              <p className="text-xs text-ringBone/40 mt-2">
                Finish a 1M / 2M / 3M round in the arena above to log your stats automatically.
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[480px]">
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase tracking-[0.2em] text-ringBone/40">
                  <th className="pb-3 font-bold">Date / Time</th>
                  <th className="pb-3 font-bold">Round</th>
                  <th className="pb-3 font-bold">Strikes</th>
                  <th className="pb-3 font-bold">Best Combo</th>
                  <th className="pb-3 font-bold">XP</th>
                  <th className="pb-3 font-bold text-right">Rank</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((session) => (
                  <tr
                    key={session.id}
                    className="border-b border-white/5 last:border-0 text-sm hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="py-3 text-ringBone/80">{session.date}</td>
                    <td className="py-3 text-ringBone/60">{session.durationSec / 60}M</td>
                    <td className="py-3 font-display text-lg font-bold text-ringVolt">
                      {session.totalStrikes}
                    </td>
                    <td className="py-3 font-display text-lg font-bold text-ringBone">
                      {session.bestCombo}x
                    </td>
                    <td className="py-3 text-ringBone/70">+{session.xpEarned}</td>
                    <td className="py-3 text-right">
                      <span className="inline-block px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest border border-ringRed/40 text-ringRed">
                        {session.rank}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}