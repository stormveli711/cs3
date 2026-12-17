import React from 'react';
import { CombatantState, KillEvent, KnifeId, MapId, MatchScore, WeaponDef } from '../types/game';
import { BoxCollider } from '../game/maps';
import { Heart, Shield, DollarSign, Crosshair as CrosshairIcon, ShoppingCart } from 'lucide-react';
import { Minimap, MinimapVehicle } from './Minimap';

interface HUDProps {
  player: CombatantState;
  combatants: CombatantState[];
  activeWeapon: WeaponDef | null;
  knifeType?: KnifeId;
  matchScore: MatchScore;
  killEvents: KillEvent[];
  hitmarker: { show: boolean; isHeadshot: boolean } | null;
  damageEffect: { intensity: number } | null;
  flashbangEffect: number;
  isScopeZoomed: boolean;
  mapId: MapId;
  siteA: [number, number, number];
  siteB: [number, number, number];
  colliders?: BoxCollider[];
  vehicles?: MinimapVehicle[];
  onOpenBuyMenu: () => void;
  vehicleState?: {
    isDriving: boolean;
    vehicleName: string | null;
    speedKmh: number;
    nearbyVehicleName: string | null;
  } | null;
  nearbyWeapon?: {
    name: string;
    ammo: number;
    reserve: number;
  } | null;
  deathInfo?: {
    killerName: string;
    weaponName: string;
    isHeadshot: boolean;
  } | null;
  matchStats?: {
    hits: number;
    accuracy: number;
    survivalTime: number;
  };
  isThirdPerson?: boolean;
}

export const HUD: React.FC<HUDProps> = ({
  player,
  combatants,
  activeWeapon,
  knifeType = 'butterfly',
  matchScore,
  killEvents,
  hitmarker,
  damageEffect,
  flashbangEffect,
  isScopeZoomed,
  mapId,
  siteA,
  siteB,
  colliders,
  vehicles,
  onOpenBuyMenu,
  vehicleState,
  nearbyWeapon,
  deathInfo,
  matchStats,
  isThirdPerson = false,
}) => {
  const isBuyTime = matchScore.roundPhase === 'buy';

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const slot = player.activeSlot === 'primary' ? 'primary' : 'secondary';
  const currentAmmo = player.currentAmmo[slot];
  const reserveAmmo = slot === 'primary' ? player.currentAmmo.primaryReserve : player.currentAmmo.secondaryReserve;

  return (
    <div className="fixed inset-0 pointer-events-none select-none overflow-hidden font-sans z-30">
      {/* Flashbang Whiteout Overlay */}
      {flashbangEffect > 0 && (
        <div
          className="absolute inset-0 bg-white transition-opacity duration-75 pointer-events-none"
          style={{ opacity: flashbangEffect }}
        />
      )}

      {/* Damage Flash Red Vignette */}
      {damageEffect && damageEffect.intensity > 0 && player.isAlive && (
        <div
          className="absolute inset-0 pointer-events-none transition-opacity duration-150"
          style={{
            boxShadow: `inset 0 0 100px rgba(239, 68, 68, ${Math.min(0.8, damageEffect.intensity)})`,
            backgroundColor: `rgba(220, 38, 38, ${Math.min(0.25, damageEffect.intensity * 0.3)})`,
          }}
        />
      )}

      {/* Casualty Screen Overlay when Eliminated */}
      {!player.isAlive && (
        <div
          className="absolute inset-0 pointer-events-none flex items-center justify-center z-20"
          style={{
            boxShadow: 'inset 0 0 160px rgba(127, 29, 29, 0.85)',
            backgroundColor: 'rgba(69, 10, 10, 0.28)',
          }}
        >
          <div className="bg-slate-950/90 border border-red-500/60 px-7 py-4 rounded-2xl shadow-2xl text-center space-y-1">
            <div className="text-xl font-black tracking-widest text-red-400 uppercase">
              ELENDİNİZ
            </div>
            {deathInfo && (
              <div className="text-xs text-slate-200 font-semibold">
                <span className="text-white font-bold">{deathInfo.killerName}</span>
                {' · '}
                <span className="text-amber-400 font-mono">{deathInfo.weaponName}</span>
                {deathInfo.isHeadshot && (
                  <span className="ml-1.5 text-red-400 font-black">KRİTİK KAFA VURUŞU</span>
                )}
              </div>
            )}
            <div className="text-[11px] text-slate-400">
              Yeni raunt bekleniyor...
            </div>
          </div>
        </div>
      )}

      {/* Top Left: Dynamic Top-Down Minimap */}
      <div className="absolute top-4 left-4">
        <Minimap
          player={player}
          combatants={combatants}
          mapId={mapId}
          siteA={siteA}
          siteB={siteB}
          colliders={colliders}
          vehicles={vehicles}
        />
      </div>

      {/* Top Center: Match Score & Round Timer */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 flex flex-col items-center">
        <div className="flex items-center gap-4 bg-slate-950/85 border border-slate-700/80 px-6 py-2 rounded-2xl shadow-2xl backdrop-blur-xs">
          {/* Blue Team Score */}
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-blue-500 shadow-md shadow-blue-500/50" />
            <span className="text-2xl font-black text-blue-400 font-mono tabular-nums">
              {matchScore.blueRoundsWon}
            </span>
          </div>

          {/* Round Clock & Phase */}
          <div className="flex flex-col items-center px-4 border-x border-slate-800">
            <span className="text-xl font-black text-white font-mono tracking-widest tabular-nums">
              {formatTime(matchScore.roundTimeRemaining)}
            </span>
            <span
              className={`text-[10px] font-black uppercase tracking-wider ${
                isBuyTime ? 'text-amber-400' : 'text-slate-400'
              }`}
            >
              {isBuyTime ? 'ALIM SÜRESİ' : 'CANLI ÇATIŞMA'}
            </span>
          </div>

          {/* Red Team Score */}
          <div className="flex items-center gap-2">
            <span className="text-2xl font-black text-red-400 font-mono tabular-nums">
              {matchScore.redRoundsWon}
            </span>
            <span className="w-3 h-3 rounded-full bg-red-500 shadow-md shadow-red-500/50" />
          </div>
        </div>

        {/* Round Notice Banner */}
        {isBuyTime && (
          <div className="mt-2 flex items-center gap-2 bg-amber-500/90 text-slate-950 text-xs font-black px-4 py-1 rounded-full shadow-lg animate-bounce">
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>SİLAH ALMAK İÇİN "B" TUŞUNA BASIN</span>
          </div>
        )}

        {matchScore.roundPhase === 'round_end' && (
          <div className="mt-2 bg-slate-900/90 border border-amber-500 text-amber-400 text-sm font-black px-6 py-1.5 rounded-full shadow-2xl">
            {matchScore.winningTeam === 'blue' ? 'MAVİ TİM RAUNDU KAZANDI' : 'KIRMIZI TİM RAUNDU KAZANDI'}
          </div>
        )}
      </div>

      {/* Top Right: Killfeed Ticker */}
      <div className="absolute top-4 right-4 flex flex-col gap-1.5 max-w-sm pointer-events-none">
        {killEvents.slice(-5).map((k) => (
          <div
            key={k.id}
            className="flex items-center gap-2 bg-slate-950/80 border border-slate-800/80 px-3 py-1.5 rounded-lg text-xs shadow-lg backdrop-blur-xs"
          >
            <span
              className={`font-black ${
                k.killerTeam === 'blue' ? 'text-blue-400' : 'text-red-400'
              }`}
            >
              {k.killerName}
            </span>
            <span className="text-amber-300 font-mono text-[11px] px-1 py-0.5 bg-slate-900 rounded">
              {k.weaponName}
            </span>
            {k.isHeadshot && <span className="text-red-400 font-bold">🎯</span>}
            <span
              className={`font-bold ${
                k.victimTeam === 'blue' ? 'text-blue-400' : 'text-red-400'
              }`}
            >
              {k.victimName}
            </span>
          </div>
        ))}
      </div>

      {/* Center: Unique Bespoke Scopes & ADS Sights per Weapon */}
      {isScopeZoomed ? (
        activeWeapon?.id === 'awp' ? (
          /* 1. AWP Schmidt & Bender PM II 10x Heavy Precision Sniper Scope */
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            {/* Scope Housing Cylinder & Lens Vignette */}
            <div className="w-[660px] h-[660px] rounded-full border-[10px] border-[#121417] relative shadow-[0_0_0_9999px_rgba(3,5,8,0.98)] overflow-hidden">
              {/* Ocular lens tint & realistic optical distortion reflection */}
              <div className="absolute inset-0 bg-gradient-to-tr from-emerald-950/25 via-transparent to-cyan-950/20" />
              <div className="absolute inset-2 rounded-full border border-emerald-500/15 pointer-events-none" />

              {/* Main crosshair axes (razor fine German #4) */}
              <div className="absolute top-0 bottom-0 left-1/2 w-[1.5px] -ml-[0.75px] bg-red-600/90 shadow-[0_0_4px_rgba(220,38,38,0.8)]" />
              <div className="absolute left-0 right-0 top-1/2 h-[1.5px] -mt-[0.75px] bg-red-600/90 shadow-[0_0_4px_rgba(220,38,38,0.8)]" />

              {/* Central illuminated red chevron dot */}
              <div className="absolute left-1/2 top-1/2 -ml-1 -mt-1 w-2 h-2 rounded-full bg-red-500 shadow-[0_0_12px_rgba(239,68,68,1)]" />

              {/* Mil-dot stadia markers on horizontal axis */}
              {[-120, -90, -60, -30, 30, 60, 90, 120].map((offset) => (
                <div
                  key={`h_${offset}`}
                  className="absolute top-1/2 -mt-1 w-[1.5px] h-2 bg-red-500/80"
                  style={{ left: `calc(50% + ${offset}px)` }}
                />
              ))}

              {/* Ballistic drop stadia ladder on vertical axis */}
              {[30, 60, 90, 120, 160].map((offset, idx) => (
                <div
                  key={`v_${offset}`}
                  className="absolute left-1/2 -translate-x-1/2 flex items-center gap-1.5"
                  style={{ top: `calc(50% + ${offset}px)` }}
                >
                  <div className="h-[1.5px] w-6 bg-red-500/80" />
                  <span className="text-[8px] font-mono font-bold text-red-500/75 select-none">
                    {(idx + 1) * 100}
                  </span>
                </div>
              ))}

              {/* Stadiametric Rangefinder bracket (lower-left quadrant) */}
              <div className="absolute bottom-20 left-20 border-l border-b border-red-500/60 p-1.5 text-[8px] font-mono text-red-500/70 select-none">
                <div className="w-10 h-0.5 bg-red-500/50 mb-1" />
                <span>1.7m SILHOUETTE</span>
              </div>

              {/* Scope Telemetry Information */}
              <span className="absolute bottom-12 left-1/2 -translate-x-1/2 text-[10px] font-mono tracking-widest text-red-500/80 font-bold uppercase select-none">
                SCHMIDT & BENDER PM II · 10x42 · .338 LAPUA
              </span>

              {hitmarker && hitmarker.show && (
                <div className="absolute inset-0 flex items-center justify-center text-3xl font-black text-red-500 animate-ping">
                  ✕
                </div>
              )}
            </div>
          </div>
        ) : activeWeapon?.id === 'scar' ? (
          /* 2. SCAR-20 Trijicon ACOG TA31 4x Optical Gunsight */
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            {/* Rubber Ocular Eyepiece Housing */}
            <div className="w-[580px] h-[580px] rounded-full border-[8px] border-[#18120b] relative shadow-[0_0_0_9999px_rgba(4,6,10,0.96)] overflow-hidden">
              {/* Amber anti-reflective lens coating */}
              <div className="absolute inset-0 bg-amber-950/15" />
              <div className="absolute inset-14 rounded-full border border-amber-600/20 pointer-events-none" />

              {/* Crosshair Outer Thick Posts */}
              <div className="absolute top-0 h-[36%] left-1/2 w-1 -ml-0.5 bg-neutral-900/90" />
              <div className="absolute bottom-0 h-[36%] left-1/2 w-1 -ml-0.5 bg-neutral-900/90" />
              <div className="absolute left-0 w-[36%] top-1/2 h-1 -mt-0.5 bg-neutral-900/90" />
              <div className="absolute right-0 w-[36%] top-1/2 h-1 -mt-0.5 bg-neutral-900/90" />

              {/* Illuminated Red Chevron ^ and 7.62 BDC Ladder */}
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
                <span className="text-red-500 text-xl leading-none font-black drop-shadow-[0_0_8px_rgba(239,68,68,1)]">
                  ▲
                </span>
                {/* BDC Drop lines with 19-inch chest width stadia */}
                <div className="w-8 h-[1.5px] bg-red-500/80 mt-3 relative">
                  <span className="absolute -right-4 -top-1.5 text-[8px] font-mono text-red-400 font-bold">4</span>
                </div>
                <div className="w-6 h-[1.5px] bg-red-500/80 mt-3 relative">
                  <span className="absolute -right-4 -top-1.5 text-[8px] font-mono text-red-400 font-bold">6</span>
                </div>
                <div className="w-4 h-[1.5px] bg-red-500/80 mt-3 relative">
                  <span className="absolute -right-4 -top-1.5 text-[8px] font-mono text-red-400 font-bold">8</span>
                </div>
              </div>

              {/* Horizontal Windage hold dots */}
              {[-50, -25, 25, 50].map((ox) => (
                <div
                  key={`acog_w_${ox}`}
                  className="absolute top-1/2 -mt-0.5 w-1 h-1 rounded-full bg-red-500/70"
                  style={{ left: `calc(50% + ${ox}px)` }}
                />
              ))}

              <span className="absolute bottom-10 left-1/2 -translate-x-1/2 text-[10px] font-mono tracking-widest text-amber-500/80 font-bold uppercase select-none">
                TRIJICON ACOG 4x32 · 7.62 NATO BDC
              </span>

              {hitmarker && hitmarker.show && (
                <div className="absolute inset-0 flex items-center justify-center text-2xl font-black text-amber-400 animate-ping">
                  ✕
                </div>
              )}
            </div>
          </div>
        ) : activeWeapon?.id === 'm4a1' ? (
          /* 3. M4A1 EOTech EXPS3 Holographic Weapon Sight */
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center justify-center">
            {/* Aluminum Hood Shroud Silhouette */}
            <div className="relative w-80 h-64 rounded-2xl border-[6px] border-[#1e232b] bg-slate-950/20 backdrop-blur-[0.5px] shadow-[0_0_35px_rgba(0,0,0,0.85)] flex items-center justify-center overflow-hidden">
              {/* Glass protective tint */}
              <div className="absolute inset-0 bg-gradient-to-b from-sky-950/15 via-transparent to-slate-950/25" />
              {/* Top Allen Screws */}
              <div className="absolute top-1.5 left-6 w-2 h-2 rounded-full bg-slate-600 border border-slate-700" />
              <div className="absolute top-1.5 right-6 w-2 h-2 rounded-full bg-slate-600 border border-slate-700" />

              {/* 68-MOA Laser Hologram Speed Ring */}
              <div className="w-28 h-28 rounded-full border-2 border-red-500/90 relative flex items-center justify-center shadow-[0_0_16px_rgba(239,68,68,0.7)]">
                {/* 4 Quadrant Ticks */}
                <div className="absolute -top-2 w-[2px] h-2.5 bg-red-500 shadow-[0_0_6px_rgba(239,68,68,1)]" />
                <div className="absolute -bottom-2 w-[2px] h-2.5 bg-red-500 shadow-[0_0_6px_rgba(239,68,68,1)]" />
                <div className="absolute -left-2 h-[2px] w-2.5 bg-red-500 shadow-[0_0_6px_rgba(239,68,68,1)]" />
                <div className="absolute -right-2 h-[2px] w-2.5 bg-red-500 shadow-[0_0_6px_rgba(239,68,68,1)]" />

                {/* 1-MOA Center Laser Dot */}
                <div className="w-2 h-2 rounded-full bg-red-500 shadow-[0_0_10px_rgba(239,68,68,1)] animate-pulse" />
              </div>

              {/* Sight Telemetry */}
              <div className="absolute bottom-2 left-4 text-[9px] font-mono text-red-500/60 font-bold uppercase select-none">
                EOTech EXPS3-0 · HOLO
              </div>
              <div className="absolute bottom-2 right-4 text-[9px] font-mono text-emerald-500/60 font-bold uppercase select-none">
                NV-COMPATIBLE
              </div>

              {hitmarker && hitmarker.show && (
                <div className="absolute text-2xl font-black text-red-500 animate-ping">✕</div>
              )}
            </div>
          </div>
        ) : activeWeapon?.id === 'ak47' ? (
          /* 4. AK-47 Russian Kobra EKP-8-02 Collimator / Reflex Sight */
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center justify-center">
            {/* Soviet Rugged Optic Shroud */}
            <div className="relative w-72 h-64 rounded-t-3xl rounded-b-lg border-[6px] border-[#25282a] bg-amber-950/15 shadow-[0_0_35px_rgba(0,0,0,0.85)] flex items-center justify-center overflow-hidden">
              {/* Tinted Soviet Anti-Reflective Glass */}
              <div className="absolute inset-0 bg-emerald-950/15" />
              {/* Side Adjustment Dial Knob */}
              <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-10 bg-slate-800 border-l border-slate-600 rounded-l" />

              {/* Kobra Traditional Reticle: Crimson Inverted Chevron ^ with 3 Stadiametric Ticks */}
              <div className="flex flex-col items-center justify-center">
                <span className="text-red-500 text-2xl leading-none font-black drop-shadow-[0_0_10px_rgba(239,68,68,1)]">
                  ^
                </span>
                {/* Horizontal lead tick marks */}
                <div className="flex items-center gap-3 mt-1">
                  <div className="w-3 h-0.5 bg-red-500/80 shadow-[0_0_6px_rgba(239,68,68,0.8)]" />
                  <div className="w-1.5 h-1.5 rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,1)]" />
                  <div className="w-3 h-0.5 bg-red-500/80 shadow-[0_0_6px_rgba(239,68,68,0.8)]" />
                </div>
              </div>

              <div className="absolute bottom-2 left-3 text-[9px] font-mono text-red-500/70 font-bold uppercase select-none">
                КОБРА ЭКП-8 · 1x COLLIMATOR
              </div>

              {hitmarker && hitmarker.show && (
                <div className="absolute text-2xl font-black text-amber-400 animate-ping">✕</div>
              )}
            </div>
          </div>
        ) : activeWeapon?.id === 'mp5' ? (
          /* 5. MP5 Heckler & Koch Hooded Rotary Diopter Iron Sight */
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center">
            {/* Rear Diopter Drum Aperture (Dark steel circle with peep hole) */}
            <div className="w-48 h-48 rounded-full border-[18px] border-[#1a1f26] bg-slate-900/40 relative flex items-center justify-center shadow-[0_0_40px_rgba(0,0,0,0.9)]">
              {/* Knurled grip ridges on drum */}
              <div className="absolute inset-0 rounded-full border-2 border-dashed border-slate-600/40" />

              {/* Front Hooded Sight Tower aligned inside peep hole */}
              <div className="w-16 h-16 rounded-full border-2 border-slate-400/90 relative flex items-center justify-center">
                {/* Front Sight Post */}
                <div className="absolute bottom-0 w-1.5 h-7 bg-slate-300 border-x border-slate-500 flex flex-col items-center">
                  {/* Glowing Green Tritium Bead on tip */}
                  <div className="w-2 h-2 rounded-full bg-emerald-400 -mt-1 shadow-[0_0_10px_rgba(52,211,153,1)]" />
                </div>
              </div>

              {/* Diopter Drum Range Mark */}
              <span className="absolute top-2 text-[8px] font-mono text-slate-400 font-bold">100M</span>

              {hitmarker && hitmarker.show && (
                <div className="absolute text-2xl font-black text-emerald-400 animate-ping">✕</div>
              )}
            </div>
          </div>
        ) : activeWeapon?.id === 'p90' ? (
          /* 6. P90 FN Herstal Ring Sight Optical System */
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center">
            {/* Circular Polymer Optic Tube */}
            <div className="w-64 h-64 rounded-full border-[8px] border-[#181d24] bg-cyan-950/15 relative flex items-center justify-center shadow-[0_0_35px_rgba(0,0,0,0.85)]">
              {/* Outer 40-MOA Target Ring */}
              <div className="w-32 h-32 rounded-full border-2 border-cyan-400/50 relative flex items-center justify-center shadow-[0_0_12px_rgba(6,182,212,0.4)]">
                {/* Inner 10-MOA Precision Ring */}
                <div className="w-12 h-12 rounded-full border-2 border-cyan-400/90 flex items-center justify-center shadow-[0_0_10px_rgba(6,182,212,0.6)]">
                  {/* Center Tritium Cyan Bead */}
                  <div className="w-2 h-2 rounded-full bg-cyan-300 shadow-[0_0_10px_rgba(6,182,212,1)]" />
                </div>
                {/* Horizontal Lead Bars */}
                <div className="absolute -left-6 w-5 h-0.5 bg-cyan-400 shadow-[0_0_6px_rgba(6,182,212,0.8)]" />
                <div className="absolute -right-6 w-5 h-0.5 bg-cyan-400 shadow-[0_0_6px_rgba(6,182,212,0.8)]" />
              </div>

              <span className="absolute bottom-3 left-1/2 -translate-x-1/2 text-[9px] font-mono tracking-wider text-cyan-400/80 font-bold uppercase select-none">
                FN RING SIGHT · 5.7x28
              </span>

              {hitmarker && hitmarker.show && (
                <div className="absolute text-2xl font-black text-cyan-400 animate-ping">✕</div>
              )}
            </div>
          </div>
        ) : activeWeapon?.id === 'shotgun' ? (
          /* 7. Nova Shotgun C-More Railway Open Reflex Spreader */
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center justify-center">
            {/* Arched Reflex Lens Frame */}
            <div className="w-72 h-60 rounded-t-full border-[6px] border-[#2a2c31] border-b-0 bg-amber-950/10 relative flex items-center justify-center shadow-[0_0_35px_rgba(0,0,0,0.85)]">
              {/* Bottom Mounting Rail Bridge */}
              <div className="absolute bottom-0 left-0 right-0 h-4 bg-[#1b1c20] border-t border-slate-700" />

              {/* 8-Pellet Buckshot Dispersion Ring */}
              <div className="w-28 h-28 rounded-full border-2 border-dashed border-amber-400/80 relative flex items-center justify-center shadow-[0_0_14px_rgba(251,191,36,0.5)]">
                {/* High-visibility Amber Center Bead */}
                <div className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,1)] animate-pulse" />
              </div>

              <span className="absolute bottom-6 left-1/2 -translate-x-1/2 text-[9px] font-mono text-amber-400/85 font-bold uppercase select-none">
                C-MORE · 12GA BUCKSHOT PATTERN
              </span>

              {hitmarker && hitmarker.show && (
                <div className="absolute text-3xl font-black text-amber-400 animate-ping">✕</div>
              )}
            </div>
          </div>
        ) : activeWeapon?.id === 'deagle' ? (
          /* 8. Desert Eagle .50 AE Trijicon HD XR 3-Dot Combat Night Sights */
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center">
            {/* Sight Picture: Rear U-Notch Wings & Front Blade with Orange Ring */}
            <div className="flex items-end justify-center gap-2">
              {/* Left Rear Sight Notch Blade with Tritium Lamp */}
              <div className="w-7 h-10 bg-[#161a20] border border-slate-700 rounded-tl flex items-center justify-center shadow-lg">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)] border border-emerald-300" />
              </div>

              {/* Center U-Notch Opening with Tall Front Blade */}
              <div className="w-9 h-14 bg-transparent flex flex-col items-center justify-start relative">
                {/* Front Sight Blade */}
                <div className="w-5 h-12 bg-[#12151b] border-x border-t border-slate-600 rounded-t flex items-center justify-center mt-1">
                  {/* Fluorescent Orange Outline Ring with Green Tritium Center */}
                  <div className="w-3.5 h-3.5 rounded-full border-2 border-amber-500 bg-emerald-400 shadow-[0_0_12px_rgba(251,191,36,1)] flex items-center justify-center">
                    <div className="w-1.5 h-1.5 rounded-full bg-white" />
                  </div>
                </div>
              </div>

              {/* Right Rear Sight Notch Blade with Tritium Lamp */}
              <div className="w-7 h-10 bg-[#161a20] border border-slate-700 rounded-tr flex items-center justify-center shadow-lg">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)] border border-emerald-300" />
              </div>
            </div>

            <div className="mt-2 text-[9px] font-mono text-amber-400 font-bold uppercase select-none">
              TRIJICON HD XR · .50 ACTION EXPRESS
            </div>

            {hitmarker && hitmarker.show && (
              <div className="absolute top-2 text-2xl font-black text-amber-400 animate-ping">✕</div>
            )}
          </div>
        ) : (
          /* 9. Glock-18 Trijicon RMR Type 2 Mini Reflex Sight */
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center justify-center">
            {/* Patented RMR Aluminum Hood Shape */}
            <div className="w-60 h-48 rounded-t-2xl border-[5px] border-[#1a1c22] bg-emerald-950/15 relative flex items-center justify-center shadow-[0_0_30px_rgba(0,0,0,0.85)]">
              {/* Bottom Slide Mounting Base */}
              <div className="absolute bottom-0 left-0 right-0 h-3 bg-[#111215] border-t border-slate-700" />

              {/* Antireflective coated lens perimeter */}
              <div className="w-44 h-34 rounded-t-xl border border-emerald-400/25 relative flex items-center justify-center">
                {/* 3.25 MOA Crisp Green Reflex Laser Dot */}
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,1)] animate-pulse" />
                {/* Co-witness suppressor height notch shadow */}
                <div className="absolute bottom-0 w-3 h-2 bg-slate-900 border-x border-t border-slate-600 rounded-t" />
              </div>

              <span className="absolute bottom-4 left-1/2 -translate-x-1/2 text-[9px] font-mono text-emerald-400/80 font-bold uppercase select-none">
                TRIJICON RMR TYPE 2 · 3.25 MOA
              </span>

              {hitmarker && hitmarker.show && (
                <div className="absolute text-2xl font-black text-emerald-400 animate-ping">✕</div>
              )}
            </div>
          </div>
        )
      ) : !vehicleState?.isDriving ? (
        /* Hip-fire Dynamic CS Crosshair */
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_4px_rgba(52,211,153,0.9)]" />
          <div className="absolute -top-3 w-[2px] h-2 bg-emerald-400 shadow-sm" />
          <div className="absolute -bottom-3 w-[2px] h-2 bg-emerald-400 shadow-sm" />
          <div className="absolute -left-3 h-[2px] w-2 bg-emerald-400 shadow-sm" />
          <div className="absolute -right-3 h-[2px] w-2 bg-emerald-400 shadow-sm" />
          {hitmarker && hitmarker.show && (
            <div className="absolute w-6 h-6 animate-ping pointer-events-none flex items-center justify-center font-bold text-lg text-white">
              ✕
            </div>
          )}
        </div>
      ) : null}

      {/* Ground Weapon Pickup Prompt [E] */}
      {nearbyWeapon && !vehicleState?.isDriving && player.isAlive && (
        <div className="absolute bottom-48 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-slate-950/95 border-2 border-emerald-500/90 px-5 py-2 rounded-2xl shadow-2xl pointer-events-none z-30">
          <div className="bg-emerald-500 text-slate-950 font-black px-2.5 py-0.5 rounded-lg text-sm shadow">
            E
          </div>
          <div className="flex flex-col">
            <span className="text-xs font-black text-white tracking-wider uppercase">
              Yerden Silah Al
            </span>
            <span className="text-[11px] text-emerald-400 font-semibold font-mono">
              {nearbyWeapon.name} ({nearbyWeapon.ammo}/{nearbyWeapon.reserve})
            </span>
          </div>
        </div>
      )}

      {/* Vehicle Proximity Prompt [F] */}
      {vehicleState?.nearbyVehicleName && !vehicleState.isDriving && player.isAlive && (
        <div className="absolute bottom-32 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-slate-950/95 border-2 border-amber-500/90 px-6 py-2.5 rounded-2xl shadow-2xl backdrop-blur-xs pointer-events-none z-30">
          <div className="bg-amber-500 text-slate-950 font-black px-2.5 py-0.5 rounded-lg text-sm shadow">
            F
          </div>
          <div className="flex flex-col">
            <span className="text-xs font-black text-white tracking-wider uppercase">
              Araca Bin / Sür
            </span>
            <span className="text-[11px] text-amber-400 font-semibold">
              {vehicleState.nearbyVehicleName}
            </span>
          </div>
        </div>
      )}

      {/* Vehicle Driving Dashboard */}
      {vehicleState?.isDriving && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 pointer-events-none z-30">
          <div className="bg-slate-950/95 border-2 border-emerald-500/80 px-6 py-3 rounded-2xl shadow-2xl backdrop-blur-xs flex items-center gap-5">
            <div className="flex flex-col items-center">
              <span className="text-3xl font-black text-emerald-400 font-mono tabular-nums leading-none">
                {Math.round(vehicleState.speedKmh)}
              </span>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">
                KM / S
              </span>
            </div>

            <div className="h-8 w-px bg-slate-800" />

            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-md shadow-emerald-500/50" />
                <span className="text-sm font-black text-white uppercase tracking-wider">
                  {vehicleState.vehicleName || 'ARAÇ'}
                </span>
              </div>
              <span className="text-[11px] text-emerald-400 font-semibold">
                💥 Düşmanları ezmek için tam gaz sür!
              </span>
            </div>

            <div className="h-8 w-px bg-slate-800" />

            <div className="flex flex-col text-[11px] text-slate-300 gap-0.5">
              <span><strong className="text-amber-400">[W / S]</strong> Gaz / Fren</span>
              <span><strong className="text-amber-400">[A / D]</strong> Direksiyon</span>
              <span><strong className="text-amber-400">[BOŞLUK]</strong> El Freni</span>
            </div>

            <div className="h-8 w-px bg-slate-800" />

            <div className="flex items-center gap-1.5 bg-red-500/20 border border-red-500/50 px-3 py-1.5 rounded-xl">
              <span className="font-black text-xs text-red-400">[F]</span>
              <span className="text-xs font-bold text-white">İn</span>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Left: Health, Armor & Money */}
      <div className="absolute bottom-5 left-5 flex items-center gap-3">
        {/* Health Box */}
        <div className="flex items-center gap-3 bg-slate-950/85 border border-slate-700/80 px-4 py-2.5 rounded-xl shadow-2xl backdrop-blur-xs">
          <Heart
            className={`w-6 h-6 ${
              player.health > 25 ? 'text-emerald-400' : 'text-red-500 animate-pulse'
            }`}
          />
          <div className="flex flex-col">
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
              SAĞLIK
            </span>
            <span
              className={`text-2xl font-black font-mono tabular-nums leading-tight ${
                player.health > 25 ? 'text-white' : 'text-red-400'
              }`}
            >
              {player.health}
            </span>
          </div>
        </div>

        {/* Armor Box */}
        <div className="flex items-center gap-3 bg-slate-950/85 border border-slate-700/80 px-4 py-2.5 rounded-xl shadow-2xl backdrop-blur-xs">
          <Shield className="w-6 h-6 text-sky-400" />
          <div className="flex flex-col">
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
              ZIRH {player.inventory.hasHelmet ? '+ KASK' : ''}
            </span>
            <span className="text-2xl font-black text-sky-300 font-mono tabular-nums leading-tight">
              {player.armor}
            </span>
          </div>
        </div>

        {/* Money Box */}
        <div className="flex items-center gap-2 bg-emerald-950/75 border border-emerald-600/40 px-4 py-2.5 rounded-xl shadow-2xl backdrop-blur-xs">
          <DollarSign className="w-5 h-5 text-emerald-400" />
          <span className="text-xl font-black text-emerald-400 font-mono tabular-nums">
            ${player.money.toLocaleString()}
          </span>
        </div>

        {/* Crouch Stance Indicator */}
        <div
          className={`flex items-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-black uppercase tracking-wider backdrop-blur-xs shadow-2xl transition-all ${
            player.isCrouching
              ? 'bg-amber-500/25 border-amber-400 text-amber-300 ring-1 ring-amber-400/50 scale-105'
              : 'bg-slate-950/75 border-slate-700/60 text-slate-400'
          }`}
          title="Eğilmek için CTRL tuşunu basılı tutun"
        >
          <span className="text-sm">{player.isCrouching ? '🧎' : '🧍'}</span>
          <span>{player.isCrouching ? 'EĞİLDİ [CTRL]' : 'AYAKTA [CTRL]'}</span>
        </div>

        {/* Camera Perspective Mode Indicator [V] */}
        <div
          className={`flex items-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-black uppercase tracking-wider backdrop-blur-xs shadow-2xl transition-all ${
            isThirdPerson
              ? 'bg-sky-500/25 border-sky-400 text-sky-300 ring-1 ring-sky-400/50'
              : 'bg-slate-950/75 border-slate-700/60 text-slate-400'
          }`}
          title="1. Şahıs ve 3. Şahıs kamera arasında geçiş için V tuşuna basın"
        >
          <span>{isThirdPerson ? '3. ŞAHIS [V]' : '1. ŞAHIS [V]'}</span>
        </div>
      </div>

      {/* Bottom Center: Transparent Match Stats Panel & Weapon Shop Trigger */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 pointer-events-none z-30">
        <div className="flex items-center gap-4 bg-slate-950/40 backdrop-blur-sm border border-white/10 px-4 py-1.5 rounded-xl whitespace-nowrap">
          <span className="text-xs font-semibold text-amber-400/90 tracking-wide">
            Match Stats
          </span>
          <div className="h-4 w-px bg-white/10" aria-hidden="true" />
          <div className="flex items-baseline gap-1.5">
            <span className="text-[11px] text-slate-300/80">Toplam Vuruş</span>
            <span className="text-sm font-bold text-white font-mono tabular-nums">
              {matchStats?.hits ?? 0}
            </span>
          </div>
          <div className="h-4 w-px bg-white/10" aria-hidden="true" />
          <div className="flex items-baseline gap-1.5">
            <span className="text-[11px] text-slate-300/80">İsabet Oranı</span>
            <span className="text-sm font-bold text-emerald-300 font-mono tabular-nums">
              {matchStats?.accuracy ?? 0}%
            </span>
          </div>
          <div className="h-4 w-px bg-white/10" aria-hidden="true" />
          <div className="flex items-baseline gap-1.5">
            <span className="text-[11px] text-slate-300/80">Hayatta Kalma</span>
            <span className="text-sm font-bold text-sky-300 font-mono tabular-nums">
              {formatTime(matchStats?.survivalTime ?? 0)}
            </span>
          </div>
        </div>

        <button
          onClick={onOpenBuyMenu}
          className="pointer-events-auto flex items-center gap-2.5 bg-slate-900/90 hover:bg-slate-800 text-amber-400 border border-slate-700/80 hover:border-amber-400/60 px-5 py-2 rounded-xl shadow-xl transition-all cursor-pointer group active:scale-95"
        >
          <ShoppingCart className="w-4 h-4 group-hover:scale-110 transition-transform" />
          <span className="text-xs font-black uppercase tracking-wider whitespace-nowrap">
            [B] SİLAH MARKETİ
          </span>
        </button>
      </div>

      {/* Bottom Right: Tactical Weapon Slots (1: Knife, 2: Guns, 3: Pistols, 4+: Bombs) & Ammo Counter */}
      <div className="absolute bottom-5 right-5 flex flex-col items-end gap-2">
        {/* Tactical Slots Bar */}
        <div className="flex items-center gap-1.5 bg-slate-950/90 border border-slate-700/80 p-1.5 rounded-xl backdrop-blur-xs shadow-2xl">
          {/* Slot 1: Bıçak */}
          <div
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all ${
              player.activeSlot === 'knife'
                ? 'bg-amber-500 text-slate-950 font-black shadow-md shadow-amber-500/25 ring-1 ring-amber-300'
                : 'text-slate-400 bg-slate-900/60 hover:text-slate-200'
            }`}
          >
            <span className="text-[10px] font-mono opacity-80">[1]</span>
            <span className="text-xs font-bold">BIÇAK</span>
          </div>

          {/* Slot 2: Ana Silah */}
          <div
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all ${
              player.activeSlot === 'primary'
                ? 'bg-amber-500 text-slate-950 font-black shadow-md shadow-amber-500/25 ring-1 ring-amber-300'
                : player.inventory.primary
                ? 'text-slate-300 bg-slate-900/60 hover:text-white'
                : 'text-slate-600 bg-slate-900/30'
            }`}
          >
            <span className="text-[10px] font-mono opacity-80">[2]</span>
            <span className="text-xs font-bold">
              {player.inventory.primary ? player.inventory.primary.name.split(' ')[0] : 'TÜFEK'}
            </span>
          </div>

          {/* Slot 3: Tabanca */}
          <div
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all ${
              player.activeSlot === 'secondary'
                ? 'bg-amber-500 text-slate-950 font-black shadow-md shadow-amber-500/25 ring-1 ring-amber-300'
                : 'text-slate-300 bg-slate-900/60 hover:text-white'
            }`}
          >
            <span className="text-[10px] font-mono opacity-80">[3]</span>
            <span className="text-xs font-bold">
              {player.inventory.secondary.name.split(' ')[0]}
            </span>
          </div>

          <div className="h-4 w-[1px] bg-slate-800 mx-0.5" />

          {/* Slot 4: HE Bomb */}
          <div
            className={`flex items-center gap-1 px-2 py-1 rounded-lg transition-all ${
              player.activeSlot === 'grenade' && player.inventory.grenades.he > 0
                ? 'bg-red-500 text-white font-black shadow-md ring-1 ring-red-300'
                : player.inventory.grenades.he > 0
                ? 'text-red-400 bg-slate-900/60'
                : 'text-slate-600'
            }`}
            title="El Bombası [4]"
          >
            <span className="text-[10px] font-mono opacity-80">[4]</span>
            <span className="text-xs font-bold">HE</span>
            <span className="text-[10px] font-mono bg-black/40 px-1 rounded">
              {player.inventory.grenades.he}
            </span>
          </div>

          {/* Slot 5: Molotof */}
          <div
            className={`flex items-center gap-1 px-2 py-1 rounded-lg transition-all ${
              player.activeSlot === 'grenade' && player.inventory.grenades.molotov > 0
                ? 'bg-amber-500 text-slate-950 font-black shadow-md ring-1 ring-amber-300'
                : player.inventory.grenades.molotov > 0
                ? 'text-amber-400 bg-slate-900/60'
                : 'text-slate-600'
            }`}
            title="Molotof [5]"
          >
            <span className="text-[10px] font-mono opacity-80">[5]</span>
            <span className="text-xs font-bold">MOL</span>
            <span className="text-[10px] font-mono bg-black/40 px-1 rounded">
              {player.inventory.grenades.molotov}
            </span>
          </div>

          {/* Slot 6: Sis */}
          <div
            className={`flex items-center gap-1 px-2 py-1 rounded-lg transition-all ${
              player.activeSlot === 'grenade' && player.inventory.grenades.smoke > 0
                ? 'bg-slate-300 text-slate-950 font-black shadow-md'
                : player.inventory.grenades.smoke > 0
                ? 'text-slate-300 bg-slate-900/60'
                : 'text-slate-600'
            }`}
            title="Sis Bombası [6]"
          >
            <span className="text-[10px] font-mono opacity-80">[6]</span>
            <span className="text-xs font-bold">SİS</span>
            <span className="text-[10px] font-mono bg-black/40 px-1 rounded">
              {player.inventory.grenades.smoke}
            </span>
          </div>

          {/* Slot 7: Flaş */}
          <div
            className={`flex items-center gap-1 px-2 py-1 rounded-lg transition-all ${
              player.activeSlot === 'grenade' && player.inventory.grenades.flash > 0
                ? 'bg-yellow-400 text-slate-950 font-black shadow-md'
                : player.inventory.grenades.flash > 0
                ? 'text-yellow-300 bg-slate-900/60'
                : 'text-slate-600'
            }`}
            title="Flaş Bombası [7]"
          >
            <span className="text-[10px] font-mono opacity-80">[7]</span>
            <span className="text-xs font-bold">FLAŞ</span>
            <span className="text-[10px] font-mono bg-black/40 px-1 rounded">
              {player.inventory.grenades.flash}
            </span>
          </div>
        </div>

        {/* Active Weapon Name & Ammunition Display */}
        <div className="flex items-center gap-4 bg-slate-950/90 border border-slate-700/80 px-5 py-2.5 rounded-xl shadow-2xl backdrop-blur-xs">
          <div className="flex flex-col items-end">
            <span className="text-xs font-black text-amber-400 tracking-wider uppercase">
              {player.activeSlot === 'knife'
                ? knifeType === 'butterfly'
                  ? 'KELEBEK BIÇAĞI (BALİSONG)'
                  : knifeType === 'axe'
                  ? 'TAKTİK TOMAHAWK BALTA'
                  : knifeType === 'bayonet'
                  ? 'M9 KOMANDO SÜNGÜ'
                  : 'KARAMBİT PENÇE'
                : player.activeSlot === 'grenade'
                ? 'FIRLATMAYA HAZIR BOMBA'
                : activeWeapon
                ? activeWeapon.name
                : 'TABANCA'}
            </span>
            <span className="text-[10px] text-slate-400 font-medium">
              {player.activeSlot === 'knife'
                ? 'SOL TIK: SALDIR · [F]: SALLAMA'
                : player.activeSlot === 'grenade'
                ? 'SOL TIK: FIRLAT · [4-7 / G] SEÇ'
                : player.isReloading
                ? 'ŞARJÖR DEĞİŞİYOR...'
                : 'HAZIR · [R] ŞARJÖR · [F] İNCELE'}
            </span>
          </div>

          {player.activeSlot !== 'knife' && player.activeSlot !== 'grenade' ? (
            <div className="flex items-baseline gap-1.5 border-l border-slate-800 pl-4">
              <span
                className={`text-3xl font-black font-mono tabular-nums ${
                  currentAmmo <= 5 ? 'text-red-500 animate-pulse' : 'text-white'
                }`}
              >
                {currentAmmo}
              </span>
              <span className="text-sm font-bold text-slate-400 font-mono tabular-nums">
                / {reserveAmmo}
              </span>
            </div>
          ) : (
            <div className="border-l border-slate-800 pl-4 text-emerald-400 font-black text-sm uppercase tracking-wider">
              {player.activeSlot === 'knife' ? '⚔️ MELEE' : '💣 FIRLAT'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
