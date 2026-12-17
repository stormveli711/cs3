import React, { useState } from 'react';
import { KnifeId, MapId, SkinId, TeamId } from '../types/game';
import { MAPS_CATALOG } from '../game/maps';
import { KNIFE_CATALOG, SKIN_CATALOG } from '../game/weapons';
import { Users, Shield, Play, Copy, Check, Crosshair, Palette, Swords } from 'lucide-react';

interface LobbyModalProps {
  selectedMap: MapId;
  selectedTeam: TeamId;
  selectedWeaponSkin: SkinId;
  selectedKnifeSkin: SkinId;
  selectedKnifeType: KnifeId;
  onSelectMap: (mapId: MapId) => void;
  onSelectTeam: (team: TeamId) => void;
  onSelectWeaponSkin: (skin: SkinId) => void;
  onSelectKnifeSkin: (skin: SkinId) => void;
  onSelectKnifeType: (knife: KnifeId) => void;
  onStartGame: () => void;
  roomCode: string;
  isHost: boolean;
  onJoinRoom: (code: string) => void;
}

export const LobbyModal: React.FC<LobbyModalProps> = ({
  selectedMap,
  selectedTeam,
  selectedWeaponSkin,
  selectedKnifeSkin,
  selectedKnifeType,
  onSelectMap,
  onSelectTeam,
  onSelectWeaponSkin,
  onSelectKnifeSkin,
  onSelectKnifeType,
  onStartGame,
  roomCode,
  isHost,
  onJoinRoom,
}) => {
  const [tab, setTab] = useState<'quick' | 'multiplayer'>('quick');
  const [inputCode, setInputCode] = useState('');
  const [copied, setCopied] = useState(false);

  const handleCopyLink = () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-4 select-none">
      <div className="w-full max-w-4xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header Title Lockup */}
        <div className="p-6 pb-4 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 border-b border-slate-800 text-center relative">
          <div className="flex items-center justify-center gap-3 mb-1">
            <span className="w-3 h-3 rounded-full bg-amber-400 animate-pulse" />
            <h1 className="text-3xl md:text-4xl font-black text-white tracking-widest uppercase">
              STRIKE OPS <span className="text-amber-400">8VS8</span>
            </h1>
            <span className="w-3 h-3 rounded-full bg-amber-400 animate-pulse" />
          </div>
          <p className="text-xs md:text-sm text-slate-400 font-medium">
            Taktiksel Büyük Takım Çatışması · 16 Kişilik Dev Harita & Araçlar · "B" ile Silah Satın Al
          </p>
        </div>

        {/* Mode Select Tabs */}
        <div className="flex border-b border-slate-800 bg-slate-950/50 px-6 gap-3 pt-3">
          <button
            onClick={() => setTab('quick')}
            className={`flex items-center gap-2 px-5 py-3 font-bold text-sm rounded-t-xl transition-all cursor-pointer ${
              tab === 'quick'
                ? 'bg-slate-800 text-amber-400 border-t-2 border-amber-400'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Play className="w-4 h-4" />
            <span>Hızlı 8v8 Maç (16 Oyuncu)</span>
          </button>

          <button
            onClick={() => setTab('multiplayer')}
            className={`flex items-center gap-2 px-5 py-3 font-bold text-sm rounded-t-xl transition-all cursor-pointer ${
              tab === 'multiplayer'
                ? 'bg-slate-800 text-amber-400 border-t-2 border-amber-400'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Arkadaşınla Oyna (Oda Kur / Katıl)</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {tab === 'multiplayer' && (
            <div className="p-4 rounded-xl bg-slate-800/80 border border-slate-700/80 space-y-4">
              <h3 className="text-sm font-bold text-amber-300 uppercase tracking-wider flex items-center gap-2">
                <Users className="w-4 h-4" /> Arkadaş Davet Sistemi
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Aşağıdaki oda kodunu veya davet bağlantısını arkadaşına gönder. Arkadaşın aynı odaya bağlandığında 8v8 takımlara dahil olur!
              </p>

              <div className="flex flex-col sm:flex-row gap-3 items-center">
                <div className="flex-1 w-full bg-slate-950 px-4 py-2.5 rounded-lg border border-slate-700 flex items-center justify-between font-mono text-sm">
                  <span className="text-slate-400">Oda Kodu:</span>
                  <span className="text-xl font-black text-amber-400 tracking-wider">
                    {roomCode || 'TK-482'}
                  </span>
                </div>

                <button
                  onClick={handleCopyLink}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 bg-slate-700 hover:bg-slate-600 text-white px-5 py-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Kopyalandı!' : 'Davet Linkini Kopyala'}</span>
                </button>
              </div>

              {/* Join input for friend */}
              <div className="flex gap-2 pt-2 border-t border-slate-700/60">
                <input
                  type="text"
                  placeholder="Başka bir oda kodu girin..."
                  value={inputCode}
                  onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                  className="flex-1 bg-slate-950 border border-slate-700 px-4 py-2 rounded-lg text-sm font-mono text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  onClick={() => inputCode && onJoinRoom(inputCode)}
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-5 py-2 rounded-lg text-xs transition-colors cursor-pointer"
                >
                  Odaya Katıl
                </button>
              </div>
            </div>
          )}

          {/* Team Selection */}
          <div>
            <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
              1. Takımını Seç
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                onClick={() => onSelectTeam('blue')}
                className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                  selectedTeam === 'blue'
                    ? 'bg-blue-950/60 border-blue-500 ring-2 ring-blue-500/50 shadow-lg shadow-blue-500/20'
                    : 'bg-slate-800/60 border-slate-700 hover:border-slate-600'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-blue-500" />
                    <span className="text-lg font-black text-white">MAVİ TİM</span>
                  </div>
                  <span className="text-xs text-blue-300 font-medium mt-1 block">
                    Özel Kuvvetler (CT) · Taktiksel Kask & Zırh
                  </span>
                </div>
                <Shield className="w-8 h-8 text-blue-400" />
              </button>

              <button
                onClick={() => onSelectTeam('red')}
                className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                  selectedTeam === 'red'
                    ? 'bg-red-950/60 border-red-500 ring-2 ring-red-500/50 shadow-lg shadow-red-500/20'
                    : 'bg-slate-800/60 border-slate-700 hover:border-slate-600'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-red-500" />
                    <span className="text-lg font-black text-white">KIRMIZI TİM</span>
                  </div>
                  <span className="text-xs text-red-300 font-medium mt-1 block">
                    İsyancı Güçler (T) · Bandana & Taktiksel Hücum
                  </span>
                </div>
                <Crosshair className="w-8 h-8 text-red-400" />
              </button>
            </div>
          </div>

          {/* Map Selection */}
          <div>
            <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
              2. Haritayı Seç
            </label>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {Object.values(MAPS_CATALOG).map((map) => {
                const isSelected = selectedMap === map.id;
                return (
                  <button
                    key={map.id}
                    onClick={() => onSelectMap(map.id)}
                    className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'bg-slate-800 border-amber-400 ring-2 ring-amber-400/40 shadow-lg shadow-amber-400/10'
                        : 'bg-slate-800/50 border-slate-700 hover:border-slate-600'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-base font-black text-white">{map.name}</span>
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: map.accentColor }}
                        />
                      </div>
                      <span className="text-[11px] text-amber-400/90 font-medium block mb-2">
                        {map.subtitle}
                      </span>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {map.description}
                      </p>
                    </div>

                    <div className="mt-4 pt-2 border-t border-slate-700/60 text-[10px] font-mono text-slate-400 uppercase">
                      4vs4 Taktiksel Saha
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Knife Model & Skins Selection */}
          <div className="space-y-4">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-wider">
              <Swords className="w-3.5 h-3.5 text-amber-400" />
              <span>3. Bıçak Türü Seç (F ile Gerçekçi Sallama)</span>
            </label>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {KNIFE_CATALOG.map((knife) => {
                const active = selectedKnifeType === knife.id;
                const badgeIcon =
                  knife.id === 'butterfly'
                    ? '🦋'
                    : knife.id === 'axe'
                    ? '🪓'
                    : knife.id === 'karambit'
                    ? '🌙'
                    : '🗡️';
                return (
                  <button
                    key={knife.id}
                    type="button"
                    onClick={() => onSelectKnifeType(knife.id)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      active
                        ? 'bg-slate-800 border-amber-400 ring-2 ring-amber-400/40 shadow-lg shadow-amber-400/10'
                        : 'bg-slate-800/50 border-slate-700 hover:border-slate-500'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-black text-white">{knife.name}</span>
                      <span className="text-base leading-none">{badgeIcon}</span>
                    </div>
                    <span className="text-[10px] text-slate-400 leading-snug">
                      {knife.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>

            <label className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-wider pt-1">
              <Palette className="w-3.5 h-3.5 text-amber-400" />
              <span>4. Bıçak & Silah Desenleri</span>
            </label>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Selected Knife Skins */}
              <div className="p-3.5 rounded-xl bg-slate-800/50 border border-slate-700/80 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-white uppercase tracking-wide">
                    Bıçak / Balta Deseni
                  </span>
                  <span className="text-[11px] font-mono text-amber-400">
                    {SKIN_CATALOG.find((s) => s.id === selectedKnifeSkin)?.name}
                  </span>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-7 lg:grid-cols-4 gap-2">
                  {SKIN_CATALOG.map((skin) => {
                    const active = selectedKnifeSkin === skin.id;
                    return (
                      <button
                        key={`knife_${skin.id}`}
                        type="button"
                        onClick={() => onSelectKnifeSkin(skin.id)}
                        className={`p-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-slate-900 border-amber-400 ring-1 ring-amber-400/60'
                            : 'bg-slate-900/60 border-slate-700/80 hover:border-slate-500'
                        }`}
                      >
                        <div
                          className="h-5 w-full rounded mb-1 border border-white/10"
                          style={{ background: skin.previewGradient }}
                        />
                        <span className="block text-[10px] font-semibold text-slate-200 truncate">
                          {skin.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Firearm Skins */}
              <div className="p-3.5 rounded-xl bg-slate-800/50 border border-slate-700/80 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-white uppercase tracking-wide">
                    Silah Kaplama Deseni
                  </span>
                  <span className="text-[11px] font-mono text-amber-400">
                    {SKIN_CATALOG.find((s) => s.id === selectedWeaponSkin)?.name}
                  </span>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-7 lg:grid-cols-4 gap-2">
                  {SKIN_CATALOG.map((skin) => {
                    const active = selectedWeaponSkin === skin.id;
                    return (
                      <button
                        key={`gun_${skin.id}`}
                        type="button"
                        onClick={() => onSelectWeaponSkin(skin.id)}
                        className={`p-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-slate-900 border-amber-400 ring-1 ring-amber-400/60'
                            : 'bg-slate-900/60 border-slate-700/80 hover:border-slate-500'
                        }`}
                      >
                        <div
                          className="h-5 w-full rounded mb-1 border border-white/10"
                          style={{ background: skin.previewGradient }}
                        />
                        <span className="block text-[10px] font-semibold text-slate-200 truncate">
                          {skin.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Controls Quick Reference Box */}
          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-2">
              Kontroller
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-900 p-2 rounded border border-slate-800 text-slate-300">
                <span className="font-mono text-amber-400 font-bold block">WASD & CTRL</span>
                Hareket & Eğilme
              </div>
              <div className="bg-slate-900 p-2 rounded border border-slate-800 text-slate-300">
                <span className="font-mono text-amber-400 font-bold block">[1] & [F]</span>
                Bıçak & Sallama / Araç
              </div>
              <div className="bg-slate-900 p-2 rounded border border-slate-800 text-slate-300">
                <span className="font-mono text-amber-400 font-bold block">Sol / Sağ Tık</span>
                Ateş / Dürbün (Zoom)
              </div>
              <div className="bg-slate-900 p-2 rounded border border-slate-800 text-slate-300">
                <span className="font-mono text-amber-400 font-bold block">B · R · TAB</span>
                Market · Şarjör · Skor
              </div>
            </div>
          </div>
        </div>

        {/* Footer Start CTA */}
        <div className="p-6 bg-slate-950 border-t border-slate-800 flex items-center justify-between">
          <div className="text-xs text-slate-400">
            İlk 7 raundu kazanan takım maçı kazanır · 8 Oyuncu (4v4)
          </div>

          <button
            onClick={onStartGame}
            className="flex items-center gap-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black px-8 py-3.5 rounded-xl text-base tracking-wider transition-all shadow-xl shadow-amber-500/25 active:scale-98 cursor-pointer uppercase"
          >
            <Play className="w-5 h-5 fill-slate-950" />
            <span>Savaşa Başla</span>
          </button>
        </div>
      </div>
    </div>
  );
};
