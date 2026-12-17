import React from 'react';
import { CombatantState, MatchScore } from '../types/game';
import { Skull, Shield, Crosshair, Users } from 'lucide-react';

interface ScoreboardProps {
  isOpen: boolean;
  combatants: CombatantState[];
  matchScore: MatchScore;
}

export const Scoreboard: React.FC<ScoreboardProps> = ({ isOpen, combatants, matchScore }) => {
  if (!isOpen) return null;

  const bluePlayers = combatants.filter((c) => c.team === 'blue');
  const redPlayers = combatants.filter((c) => c.team === 'red');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs select-none pointer-events-none p-6">
      <div className="w-full max-w-4xl bg-slate-950/90 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden p-6 text-white font-sans">
        {/* Match Header Score */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-6">
          <div className="flex items-center gap-3">
            <span className="w-4 h-4 rounded-sm bg-blue-500 shadow-md shadow-blue-500/50" />
            <span className="text-xl font-black text-blue-400 tracking-wider">MAVİ TİM (CT)</span>
          </div>

          <div className="flex items-center gap-6">
            <span className="text-4xl font-black text-blue-400 font-mono tabular-nums">
              {matchScore.blueRoundsWon}
            </span>
            <div className="text-center">
              <span className="text-xs uppercase font-bold text-slate-400 block tracking-widest">
                RAUND {matchScore.currentRound}
              </span>
              <span className="text-xs text-amber-400 font-mono">
                {matchScore.roundPhase === 'buy' ? 'ALIM SÜRESİ' : 'CANLI ÇATIŞMA'}
              </span>
            </div>
            <span className="text-4xl font-black text-red-400 font-mono tabular-nums">
              {matchScore.redRoundsWon}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xl font-black text-red-400 tracking-wider">KIRMIZI TİM (T)</span>
            <span className="w-4 h-4 rounded-sm bg-red-500 shadow-md shadow-red-500/50" />
          </div>
        </div>

        {/* 8v8 Rosters Grid (16 Players Total) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[70vh] overflow-y-auto pr-1">
          {/* Blue Team Roster */}
          <div className="bg-blue-950/20 border border-blue-900/40 rounded-xl p-2.5">
            <div className="grid grid-cols-12 text-xs font-bold text-blue-300 pb-1.5 border-b border-blue-900/50 uppercase tracking-wider px-2">
              <span className="col-span-5 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" /> Mavi ({bluePlayers.filter(p => p.isAlive).length}/{bluePlayers.length})
              </span>
              <span className="col-span-2 text-center">K / D</span>
              <span className="col-span-2 text-center">Para</span>
              <span className="col-span-3 text-right">Durum</span>
            </div>

            <div className="divide-y divide-blue-950/40 mt-0.5">
              {bluePlayers.map((p) => (
                <div
                  key={p.id}
                  className={`grid grid-cols-12 items-center py-1 px-2 text-xs rounded transition-colors ${
                    p.isLocalPlayer ? 'bg-blue-600/30 border border-blue-500/50' : 'hover:bg-blue-900/10'
                  }`}
                >
                  <div className="col-span-5 flex items-center gap-1.5 truncate">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        p.isAlive ? 'bg-emerald-400' : 'bg-slate-600'
                      }`}
                    />
                    <span className={`font-semibold truncate ${p.isAlive ? 'text-white' : 'text-slate-500 line-through'}`}>
                      {p.name}
                    </span>
                    {p.isLocalPlayer && (
                      <span className="text-[9px] bg-blue-500 text-white font-bold px-1 rounded shrink-0">
                        SEN
                      </span>
                    )}
                  </div>

                  <div className="col-span-2 text-center font-mono tabular-nums text-slate-300 text-[11px]">
                    {p.kills} / {p.deaths}
                  </div>

                  <div className="col-span-2 text-center font-mono tabular-nums text-emerald-400 text-[11px]">
                    ${p.money}
                  </div>

                  <div className="col-span-3 text-right font-mono text-[11px]">
                    {p.isAlive ? (
                      <span className="text-emerald-400 font-bold">{p.health} HP</span>
                    ) : (
                      <span className="text-red-400/80 flex items-center justify-end gap-1">
                        <Skull className="w-3 h-3" /> ÖLÜ
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Red Team Roster */}
          <div className="bg-red-950/20 border border-red-900/40 rounded-xl p-2.5">
            <div className="grid grid-cols-12 text-xs font-bold text-red-300 pb-1.5 border-b border-red-900/50 uppercase tracking-wider px-2">
              <span className="col-span-5 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" /> Kırmızı ({redPlayers.filter(p => p.isAlive).length}/{redPlayers.length})
              </span>
              <span className="col-span-2 text-center">K / D</span>
              <span className="col-span-2 text-center">Para</span>
              <span className="col-span-3 text-right">Durum</span>
            </div>

            <div className="divide-y divide-red-950/40 mt-0.5">
              {redPlayers.map((p) => (
                <div
                  key={p.id}
                  className={`grid grid-cols-12 items-center py-1 px-2 text-xs rounded transition-colors ${
                    p.isLocalPlayer ? 'bg-red-600/30 border border-red-500/50' : 'hover:bg-red-900/10'
                  }`}
                >
                  <div className="col-span-5 flex items-center gap-1.5 truncate">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        p.isAlive ? 'bg-emerald-400' : 'bg-slate-600'
                      }`}
                    />
                    <span className={`font-semibold truncate ${p.isAlive ? 'text-white' : 'text-slate-500 line-through'}`}>
                      {p.name}
                    </span>
                    {p.isLocalPlayer && (
                      <span className="text-[9px] bg-red-500 text-white font-bold px-1 rounded shrink-0">
                        SEN
                      </span>
                    )}
                  </div>

                  <div className="col-span-2 text-center font-mono tabular-nums text-slate-300 text-[11px]">
                    {p.kills} / {p.deaths}
                  </div>

                  <div className="col-span-2 text-center font-mono tabular-nums text-emerald-400 text-[11px]">
                    ${p.money}
                  </div>

                  <div className="col-span-3 text-right font-mono text-[11px]">
                    {p.isAlive ? (
                      <span className="text-emerald-400 font-bold">{p.health} HP</span>
                    ) : (
                      <span className="text-red-400/80 flex items-center justify-end gap-1">
                        <Skull className="w-3 h-3" /> ÖLÜ
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Hint */}
        <div className="mt-3 pt-2 border-t border-slate-800 text-center text-xs text-slate-400">
          Skor tablosunu gizlemek için <span className="font-mono text-amber-400 font-bold">TAB</span> tuşunu bırakın
        </div>
      </div>
    </div>
  );
};
