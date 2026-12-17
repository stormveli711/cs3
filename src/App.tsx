import React, { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { FPSEngine } from './game/fpsEngine';
import {
  CombatantState,
  KillEvent,
  KnifeId,
  MapId,
  MatchScore,
  SkinId,
  TeamId,
  WeaponDef,
} from './types/game';
import { HUD } from './components/HUD';
import { MinimapVehicle } from './components/Minimap';
import { BuyMenu } from './components/BuyMenu';
import { Scoreboard } from './components/Scoreboard';
import { LobbyModal } from './components/LobbyModal';
import { sound } from './audio/soundSystem';
import { Volume2, VolumeX, Settings, RotateCcw } from 'lucide-react';
import { network } from './game/network';

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<FPSEngine | null>(null);

  // Match & Session States
  const [inGame, setInGame] = useState(false);
  const [selectedMap, setSelectedMap] = useState<MapId>('dust');
  const [selectedTeam, setSelectedTeam] = useState<TeamId>('blue');
  const [weaponSkin, setWeaponSkin] = useState<SkinId>('default');
  const [knifeSkin, setKnifeSkin] = useState<SkinId>('default');
  const [knifeType, setKnifeType] = useState<KnifeId>('butterfly');
  const [roomCode, setRoomCode] = useState('');
  const [isMuted, setIsMuted] = useState(false);

  // In-Game UI States
  const [playerState, setPlayerState] = useState<CombatantState | null>(null);
  const [combatants, setCombatants] = useState<CombatantState[]>([]);
  const [matchScore, setMatchScore] = useState<MatchScore>({
    blueRoundsWon: 0,
    redRoundsWon: 0,
    currentRound: 1,
    roundPhase: 'buy',
    roundTimeRemaining: 15,
  });
  const [killEvents, setKillEvents] = useState<KillEvent[]>([]);
  const [buyMenuOpen, setBuyMenuOpen] = useState(false);
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [hitmarker, setHitmarker] = useState<{ show: boolean; isHeadshot: boolean } | null>(null);
  const [damageEffect, setDamageEffect] = useState<{ intensity: number } | null>(null);
  const [flashbangEffect, setFlashbangEffect] = useState(0);
  const [isLocked, setIsLocked] = useState(false);
  const [vehicleState, setVehicleState] = useState<{
    isDriving: boolean;
    vehicleName: string | null;
    speedKmh: number;
    nearbyVehicleName: string | null;
  } | null>(null);
  const [minimapVehicles, setMinimapVehicles] = useState<MinimapVehicle[]>([]);
  const [nearbyWeapon, setNearbyWeapon] = useState<{
    name: string;
    ammo: number;
    reserve: number;
  } | null>(null);
  const [playerDeathInfo, setPlayerDeathInfo] = useState<{
    killerName: string;
    weaponName: string;
    isHeadshot: boolean;
  } | null>(null);
  const [matchStats, setMatchStats] = useState<{
    hits: number;
    accuracy: number;
    survivalTime: number;
  }>({ hits: 0, accuracy: 0, survivalTime: 0 });
  const [isThirdPerson, setIsThirdPerson] = useState(false);

  useEffect(() => {
    const onLock = () => {
      setIsLocked(!!document.pointerLockElement);
    };
    const onLockError = () => {
      // Gracefully swallow browser pointer lock restriction
    };
    document.addEventListener('pointerlockchange', onLock);
    document.addEventListener('pointerlockerror', onLockError);
    return () => {
      document.removeEventListener('pointerlockchange', onLock);
      document.removeEventListener('pointerlockerror', onLockError);
    };
  }, []);

  const handleCanvasClick = () => {
    if (inGame && !buyMenuOpen && engineRef.current) {
      engineRef.current.requestLock();
    }
  };

  // Check URL params for room code invite (e.g. ?room=XYZ)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      setRoomCode(roomParam.toUpperCase());
    } else {
      // Generate default room code
      const code = Math.random().toString(36).substring(2, 7).toUpperCase();
      setRoomCode(code);
    }
  }, []);

  const handleStartGame = () => {
    setIsThirdPerson(false);
    setInGame(true);
    setBuyMenuOpen(false);
  };

  // Initialize FPS Engine on Game Start
  useEffect(() => {
    if (!inGame || !mountRef.current) return;

    const engine = new FPSEngine(mountRef.current, selectedMap, selectedTeam, {
      onPlayerStateChange: (state) => {
        setPlayerState({ ...state });
      },
      onMatchScoreChange: (score) => {
        setMatchScore({ ...score });
        if (score.roundPhase === 'match_end') {
          confetti({
            particleCount: 120,
            spread: 80,
            origin: { y: 0.6 },
          });
        }
      },
      onKillEvent: (event) => {
        setKillEvents((prev) => [...prev.slice(-8), event]);
      },
      onHitmarker: (isHeadshot) => {
        setHitmarker({ show: true, isHeadshot });
        setTimeout(() => setHitmarker(null), 120);
      },
      onDamageTaken: (amount) => {
        setDamageEffect({ intensity: Math.min(1.0, amount / 35) });
        setTimeout(() => setDamageEffect(null), 250);
      },
      onBuyMenuToggle: (open) => {
        setBuyMenuOpen(open);
      },
      onScoreboardToggle: (show) => {
        setScoreboardOpen(show);
      },
      onFlashbangEffect: (intensity) => {
        setFlashbangEffect(intensity);
      },
      onVehicleStateChange: (state) => {
        setVehicleState({ ...state });
      },
      onNearbyWeaponChange: (weapon) => {
        setNearbyWeapon(weapon);
      },
      onPlayerDeathInfo: (info) => {
        setPlayerDeathInfo(info);
      },
      onCameraModeChange: (thirdPerson) => {
        setIsThirdPerson(thirdPerson);
      },
    }, { weaponSkin, knifeSkin, knifeType });

    engineRef.current = engine;
    engine.start();

    // Sync initial states
    setPlayerState({ ...engine.player, position: [...engine.player.position] as [number, number, number] });
    setCombatants(engine.combatants.map((c) => ({ ...c, position: [...c.position] as [number, number, number] })));
    setMinimapVehicles(
      engine.mapData.vehicles.map((v) => ({
        id: v.id,
        x: v.position.x,
        z: v.position.z,
        rotationY: v.rotationY,
        width: v.width,
        length: v.length,
        type: v.type,
      })),
    );

    // Real-time 60ms sync for dynamic minimap, match stats & scoreboard
    const combatantsSync = setInterval(() => {
      if (engineRef.current) {
        const eng = engineRef.current;
        setPlayerState({ ...eng.player, position: [...eng.player.position] as [number, number, number] });
        setCombatants(eng.combatants.map((c) => ({ ...c, position: [...c.position] as [number, number, number] })));
        setMatchStats({
          hits: eng.shotsHit,
          accuracy: eng.shotsFired > 0 ? Math.min(100, Math.round((eng.shotsHit / eng.shotsFired) * 100)) : 0,
          survivalTime: eng.survivalTime,
        });
        setMinimapVehicles(
          eng.mapData.vehicles.map((v) => ({
            id: v.id,
            x: v.position.x,
            z: v.position.z,
            rotationY: v.rotationY,
            width: v.width,
            length: v.length,
            type: v.type,
          })),
        );
      }
    }, 60);

    return () => {
      clearInterval(combatantsSync);
      engine.dispose();
      engineRef.current = null;
    };
  }, [inGame, selectedMap, selectedTeam, weaponSkin, knifeSkin, knifeType]);

  // Flashbang fade effect
  useEffect(() => {
    if (flashbangEffect > 0) {
      const timer = setInterval(() => {
        setFlashbangEffect((prev) => Math.max(0, prev - 0.05));
      }, 50);
      return () => clearInterval(timer);
    }
  }, [flashbangEffect]);

  const handleBuyWeapon = (weapon: WeaponDef) => {
    if (engineRef.current) {
      engineRef.current.buyWeapon(weapon);
      setPlayerState({ ...engineRef.current.player });
    }
  };

  const handleBuyEquipment = (itemId: string) => {
    if (engineRef.current) {
      engineRef.current.buyEquipment(itemId);
      setPlayerState({ ...engineRef.current.player });
    }
  };

  const handleToggleMute = () => {
    const muted = sound.toggleMute();
    setIsMuted(muted);
  };

  const handleReturnToLobby = () => {
    if (engineRef.current) {
      engineRef.current.dispose();
      engineRef.current = null;
    }
    setInGame(false);
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-black font-sans select-none">
      {/* 3D WebGL Canvas Mount Container */}
      <div
        ref={mountRef}
        onClick={handleCanvasClick}
        className="absolute inset-0 w-full h-full cursor-crosshair"
      />

      {/* Click-to-lock aim prompt if mouse unlocked */}
      {inGame && !isLocked && !buyMenuOpen && (
        <div
          onClick={handleCanvasClick}
          className="absolute inset-0 z-40 flex items-center justify-center bg-black/40 backdrop-blur-xs cursor-pointer select-none"
        >
          <div className="bg-slate-900/95 border-2 border-amber-400 text-white px-8 py-5 rounded-2xl shadow-2xl text-center space-y-2 pointer-events-none">
            <span className="text-3xl block animate-bounce">🎯</span>
            <h3 className="text-lg font-black tracking-wider uppercase text-amber-400">
              OYNAMAK İÇİN TIKLAYIN
            </h3>
            <p className="text-xs text-slate-300">
              Fareyi kilitleyip 360° etrafa bakmak için ekrana tıklayın
            </p>
            <span className="text-[11px] font-mono text-slate-400 block pt-1">
              WASD Hareket · [1] Bıçak · [F] Bıçak/Silah Sallama · [V] Kamera (1./3. Şahıs) · [CTRL] Eğilme · [B] Silah Marketi
            </span>
          </div>
        </div>
      )}

      {/* Start Lobby Screen */}
      {!inGame && (
        <LobbyModal
          selectedMap={selectedMap}
          selectedTeam={selectedTeam}
          selectedWeaponSkin={weaponSkin}
          selectedKnifeSkin={knifeSkin}
          selectedKnifeType={knifeType}
          onSelectMap={setSelectedMap}
          onSelectTeam={setSelectedTeam}
          onSelectWeaponSkin={setWeaponSkin}
          onSelectKnifeSkin={setKnifeSkin}
          onSelectKnifeType={setKnifeType}
          onStartGame={handleStartGame}
          roomCode={roomCode}
          isHost={true}
          onJoinRoom={(code) => {
            setRoomCode(code);
            handleStartGame();
          }}
        />
      )}

      {/* In-Game Active HUD */}
      {inGame && playerState && (
        <>
          <HUD
            player={playerState}
            combatants={combatants}
            activeWeapon={
              playerState.activeSlot === 'primary' && playerState.inventory.primary
                ? playerState.inventory.primary
                : playerState.inventory.secondary
            }
            knifeType={knifeType}
            matchScore={matchScore}
            killEvents={killEvents}
            hitmarker={hitmarker}
            damageEffect={damageEffect}
            flashbangEffect={flashbangEffect}
            isScopeZoomed={engineRef.current?.isScopeZoomed || false}
            mapId={selectedMap}
            siteA={engineRef.current?.mapData.siteA || [0, 0, 0]}
            siteB={engineRef.current?.mapData.siteB || [0, 0, 0]}
            colliders={engineRef.current?.mapData.colliders}
            vehicles={minimapVehicles}
            vehicleState={vehicleState}
            nearbyWeapon={nearbyWeapon}
            deathInfo={playerDeathInfo}
            matchStats={matchStats}
            isThirdPerson={isThirdPerson}
            onOpenBuyMenu={() => {
              if (engineRef.current) {
                engineRef.current.buyMenuOpen = true;
                engineRef.current.exitLock();
              }
              setBuyMenuOpen(true);
            }}
          />

          {/* Quick utility controls in top bar */}
          <div className="absolute top-4 right-5 flex items-center gap-2 pointer-events-auto z-40">
            <button
              onClick={handleToggleMute}
              className="p-2.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700/80 transition-colors cursor-pointer backdrop-blur-xs"
              title={isMuted ? 'Sesi Aç' : 'Sesi Kapat'}
            >
              {isMuted ? <VolumeX className="w-5 h-5 text-red-400" /> : <Volume2 className="w-5 h-5 text-emerald-400" />}
            </button>

            <button
              onClick={handleReturnToLobby}
              className="p-2.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700/80 transition-colors cursor-pointer backdrop-blur-xs"
              title="Menüye Dön"
            >
              <RotateCcw className="w-5 h-5" />
            </button>
          </div>

          {/* Weapon Shop Buy Menu (Triggered by 'B') */}
          <BuyMenu
            isOpen={buyMenuOpen}
            money={playerState.money}
            onBuyWeapon={handleBuyWeapon}
            onBuyEquipment={handleBuyEquipment}
            onClose={() => {
              setBuyMenuOpen(false);
              if (engineRef.current) {
                engineRef.current.buyMenuOpen = false;
                engineRef.current.requestLock();
              }
            }}
          />

          {/* Tactical 8v8 Scoreboard (Triggered by 'TAB') */}
          <Scoreboard
            isOpen={scoreboardOpen}
            combatants={combatants}
            matchScore={matchScore}
          />

          {/* Match Victory / Defeat Modal */}
          {matchScore.roundPhase === 'match_end' && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-6">
              <div className="max-w-md w-full bg-slate-900 border border-slate-700 rounded-2xl p-8 text-center shadow-2xl">
                <span className="text-5xl block mb-3">
                  {matchScore.winningTeam === selectedTeam ? '🏆' : '💀'}
                </span>
                <h2 className="text-3xl font-black text-white tracking-wider mb-2 uppercase">
                  {matchScore.winningTeam === selectedTeam ? 'ZAFER!' : 'BOZGUN!'}
                </h2>
                <p className="text-sm text-slate-400 mb-6">
                  {matchScore.winningTeam === 'blue' ? 'Mavi Tim' : 'Kırmızı Tim'} maçı kazandı!
                  Skor: <span className="font-mono text-amber-400 font-bold">{matchScore.blueRoundsWon} - {matchScore.redRoundsWon}</span>
                </p>

                <div className="flex gap-3">
                  <button
                    onClick={() => {
                      if (engineRef.current) {
                        engineRef.current.matchScore.blueRoundsWon = 0;
                        engineRef.current.matchScore.redRoundsWon = 0;
                        engineRef.current.matchScore.currentRound = 1;
                        engineRef.current.startRound();
                      }
                    }}
                    className="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black py-3 rounded-xl transition-all cursor-pointer uppercase text-sm tracking-wide shadow-lg shadow-amber-500/25"
                  >
                    Tekrar Oyna
                  </button>

                  <button
                    onClick={handleReturnToLobby}
                    className="flex-1 bg-slate-800 hover:bg-slate-700 text-white font-bold py-3 rounded-xl transition-all cursor-pointer text-sm"
                  >
                    Lobiye Dön
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
