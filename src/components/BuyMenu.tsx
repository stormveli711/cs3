import React, { useState } from 'react';
import { WeaponCategory, WeaponDef } from '../types/game';
import { EQUIPMENT_ITEMS, WEAPONS } from '../game/weapons';
import { Shield, Crosshair, DollarSign, X } from 'lucide-react';

interface BuyMenuProps {
  isOpen: boolean;
  money: number;
  onBuyWeapon: (weapon: WeaponDef) => void;
  onBuyEquipment: (itemId: string) => void;
  onClose: () => void;
}

export const BuyMenu: React.FC<BuyMenuProps> = ({
  isOpen,
  money,
  onBuyWeapon,
  onBuyEquipment,
  onClose,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<WeaponCategory>('rifles');

  if (!isOpen) return null;

  const categories: { id: WeaponCategory; label: string; icon: string }[] = [
    { id: 'rifles', label: 'Tüfekler', icon: '🎯' },
    { id: 'smgs', label: 'Hafif Makineli', icon: '⚡' },
    { id: 'heavy', label: 'Ağır & Keskin Nişancı', icon: '💥' },
    { id: 'pistols', label: 'Tabancalar', icon: '🔫' },
    { id: 'equipment', label: 'Ekipman & Bombalar', icon: '🛡️' },
  ];

  const categoryWeapons = Object.values(WEAPONS).filter((w) => w.category === selectedCategory);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 select-none">
      <div className="relative w-full max-w-4xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Top Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-950/80 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <span className="flex h-3 w-3 rounded-full bg-emerald-500" />
            <h2 className="text-xl font-black tracking-wider text-white uppercase">
              Taktiksel Silah Marketi <span className="text-xs text-amber-400 font-mono font-normal ml-2">[B ile Aç/Kapat]</span>
            </h2>
          </div>

          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2 bg-emerald-950/70 border border-emerald-600/40 px-4 py-1.5 rounded-lg">
              <DollarSign className="w-5 h-5 text-emerald-400" />
              <span className="text-2xl font-black text-emerald-400 font-mono tracking-wider tabular-nums">
                ${money.toLocaleString()}
              </span>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex bg-slate-950/50 border-b border-slate-800/80 px-6 gap-2 pt-3 overflow-x-auto">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`flex items-center gap-2 px-5 py-3 font-semibold text-sm rounded-t-xl transition-all cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-slate-800 text-amber-400 border-t-2 border-amber-400 shadow-md'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
              }`}
            >
              <span>{cat.icon}</span>
              <span>{cat.label}</span>
            </button>
          ))}
        </div>

        {/* Weapons List / Equipment Grid */}
        <div className="p-6 overflow-y-auto flex-1 bg-gradient-to-b from-slate-900 to-slate-950">
          {selectedCategory === 'equipment' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {EQUIPMENT_ITEMS.map((item) => {
                const canAfford = money >= item.price;
                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between p-4 rounded-xl bg-slate-800/60 border border-slate-700/60 hover:border-amber-500/50 transition-all"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-lg font-bold text-white">{item.name}</span>
                        <span className="text-emerald-400 font-mono font-bold text-lg tabular-nums">
                          ${item.price}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed mb-4">
                        {item.description}
                      </p>
                    </div>

                    <button
                      disabled={!canAfford}
                      onClick={() => onBuyEquipment(item.id)}
                      className={`w-full py-2.5 px-4 rounded-lg font-bold text-sm tracking-wide transition-all cursor-pointer ${
                        canAfford
                          ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/20 active:scale-98'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700/40'
                      }`}
                    >
                      {canAfford ? 'SATIN AL' : 'YETERSİZ BAKİYE'}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {categoryWeapons.map((weapon, index) => {
                const canAfford = money >= weapon.price;
                return (
                  <div
                    key={weapon.id}
                    className="flex flex-col justify-between p-4 rounded-xl bg-slate-800/70 border border-slate-700/60 hover:border-amber-500/50 transition-all group"
                  >
                    <div>
                      <div className="flex items-start justify-between mb-1">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-700 text-amber-400 font-bold">
                              {index + 1}
                            </span>
                            <h3 className="text-lg font-black text-white tracking-wide group-hover:text-amber-300 transition-colors">
                              {weapon.name}
                            </h3>
                          </div>
                          <span className="text-xs text-slate-400 font-medium">
                            {weapon.isAutomatic ? 'Tam Otomatik' : 'Yarı Otomatik'} · {weapon.magazineSize} Mermi
                          </span>
                        </div>

                        <div className="text-right">
                          <span className="text-xl font-black text-emerald-400 font-mono tabular-nums">
                            ${weapon.price}
                          </span>
                        </div>
                      </div>

                      <p className="text-xs text-slate-300 line-clamp-2 my-2 leading-relaxed">
                        {weapon.description}
                      </p>

                      {/* Weapon Stat Bars */}
                      <div className="grid grid-cols-2 gap-2 my-3 text-xs">
                        <div>
                          <div className="flex justify-between text-slate-400 mb-1">
                            <span>Hasar</span>
                            <span className="font-mono text-slate-200">{weapon.damage}</span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-700 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-red-500 rounded-full"
                              style={{ width: `${Math.min(100, weapon.damage * 0.9)}%` }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between text-slate-400 mb-1">
                            <span>Atış Hızı</span>
                            <span className="font-mono text-slate-200">{weapon.fireRate}/sn</span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-700 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-amber-400 rounded-full"
                              style={{ width: `${Math.min(100, (weapon.fireRate / 16) * 100)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <button
                      disabled={!canAfford}
                      onClick={() => onBuyWeapon(weapon)}
                      className={`w-full py-2.5 px-4 rounded-lg font-black text-sm tracking-wide transition-all cursor-pointer ${
                        canAfford
                          ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/25 active:scale-98'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700/40'
                      }`}
                    >
                      {canAfford ? 'KUŞAN & SATIN AL' : 'YETERSİZ BAKİYE'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Hint */}
        <div className="px-6 py-3 bg-slate-950 border-t border-slate-800 text-xs text-slate-400 flex items-center justify-between">
          <span>İpucu: Alım süresi (15 saniye) boyunca istediğiniz silahı alabilirsiniz.</span>
          <span className="font-mono text-slate-400">ESC veya B ile geri dön</span>
        </div>
      </div>
    </div>
  );
};
