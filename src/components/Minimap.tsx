import React, { useEffect, useRef } from 'react';
import { CombatantState, MapId } from '../types/game';
import { BoxCollider } from '../game/maps';

export interface MinimapVehicle {
  id: string;
  x: number;
  z: number;
  rotationY: number;
  width: number;
  length: number;
  type: 'humvee' | 'pickup' | 'sedan';
}

interface MinimapProps {
  player: CombatantState;
  combatants: CombatantState[];
  mapId: MapId;
  siteA: [number, number, number];
  siteB: [number, number, number];
  colliders?: BoxCollider[];
  vehicles?: MinimapVehicle[];
}

const MAP_CONFIG: Record<
  MapId,
  {
    label: string;
    halfExtent: number;
    bg: string;
    grid: string;
    wallHigh: string;
    wallMid: string;
    coverLow: string;
    accent: string;
    border: string;
  }
> = {
  dust: {
    label: 'DUST KASABASI',
    halfExtent: 104,
    bg: '#231b12',
    grid: 'rgba(217, 179, 120, 0.08)',
    wallHigh: '#8b6c42',
    wallMid: '#6b502f',
    coverLow: '#b4833e',
    accent: '#f59e0b',
    border: 'border-amber-500/40',
  },
  bunker: {
    label: 'SİBER SIĞINAK',
    halfExtent: 64,
    bg: '#070d19',
    grid: 'rgba(6, 182, 212, 0.11)',
    wallHigh: '#1e293b',
    wallMid: '#334155',
    coverLow: '#0e7490',
    accent: '#06b6d4',
    border: 'border-cyan-500/50',
  },
  harbor: {
    label: 'LİMAN HANGARI',
    halfExtent: 96,
    bg: '#111a24',
    grid: 'rgba(148, 163, 184, 0.09)',
    wallHigh: '#334155',
    wallMid: '#475569',
    coverLow: '#0f766e',
    accent: '#10b981',
    border: 'border-emerald-500/45',
  },
};

export const Minimap: React.FC<MinimapProps> = ({
  player,
  combatants,
  mapId,
  siteA,
  siteB,
  colliders = [],
  vehicles = [],
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cfg = MAP_CONFIG[mapId] || MAP_CONFIG.dust;

  const size = 196; // CSS pixel size
  const dpr = 2; // crisp retina canvas resolution

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = size * dpr;
    const h = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const half = cfg.halfExtent;
    const worldToPx = (wx: number, wz: number) => ({
      x: ((wx + half) / (half * 2)) * size,
      y: ((wz + half) / (half * 2)) * size,
    });
    const scale = size / (half * 2);

    // 1. Base Background
    ctx.fillStyle = cfg.bg;
    ctx.fillRect(0, 0, size, size);

    // 2. Tactical Grid Lines
    ctx.strokeStyle = cfg.grid;
    ctx.lineWidth = 1;
    const stepWorld = 20;
    for (let g = -Math.floor(half / stepWorld) * stepWorld; g <= half; g += stepWorld) {
      const p = ((g + half) / (half * 2)) * size;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    // 3. Top-down Map Architecture from active colliders
    const sorted = [...colliders]
      .filter((c) => !c.isLadder && c.maxY > 0.25 && c.maxX - c.minX < half * 1.95 && c.maxZ - c.minZ < half * 1.95)
      .sort((a, b) => a.maxY - b.maxY);

    for (const c of sorted) {
      const cw = (c.maxX - c.minX) * scale;
      const cd = (c.maxZ - c.minZ) * scale;
      if (cw < 0.7 || cd < 0.7) continue;

      const tl = worldToPx(c.minX, c.minZ);
      if (c.maxY >= 5.0) {
        ctx.fillStyle = cfg.wallHigh;
      } else if (c.maxY >= 2.0) {
        ctx.fillStyle = cfg.wallMid;
      } else {
        ctx.fillStyle = cfg.coverLow;
      }
      ctx.fillRect(tl.x, tl.y, cw, cd);

      // Subtle structural outline for crisp architectural read
      ctx.strokeStyle = mapId === 'bunker' ? 'rgba(6, 182, 212, 0.32)' : 'rgba(15, 23, 42, 0.45)';
      ctx.lineWidth = 0.75;
      ctx.strokeRect(tl.x, tl.y, cw, cd);
    }

    // Cyber Bunker neon corridor lines
    if (mapId === 'bunker') {
      const stripLeft = worldToPx(-25, -22);
      const stripRight = worldToPx(25, -22);
      const stripLen = 44 * scale;
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(stripLeft.x, stripLeft.y);
      ctx.lineTo(stripLeft.x, stripLeft.y + stripLen);
      ctx.stroke();

      ctx.strokeStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(stripRight.x, stripRight.y);
      ctx.lineTo(stripRight.x, stripRight.y + stripLen);
      ctx.stroke();
    }

    // 4. Bombsite Zones (A & B)
    const drawSite = (coords: [number, number, number], label: string, color: string, fill: string) => {
      const pt = worldToPx(coords[0], coords[2]);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 10, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = color;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, pt.x, pt.y + 0.5);
    };

    drawSite(siteA, 'A', '#ef4444', 'rgba(239, 68, 68, 0.25)');
    drawSite(siteB, 'B', '#3b82f6', 'rgba(59, 130, 246, 0.25)');

    // 5. Drivable Vehicles on Map
    for (const v of vehicles) {
      const vp = worldToPx(v.x, v.z);
      const vw = Math.max(4, v.width * scale);
      const vl = Math.max(7, v.length * scale);
      ctx.save();
      ctx.translate(vp.x, vp.y);
      ctx.rotate(-v.rotationY);
      ctx.fillStyle = v.type === 'humvee' ? '#84cc16' : v.type === 'pickup' ? '#60a5fa' : '#e2e8f0';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.fillRect(-vw / 2, -vl / 2, vw, vl);
      ctx.strokeRect(-vw / 2, -vl / 2, vw, vl);
      ctx.restore();
    }

    // 6. Real-time Teammates & Enemies
    for (const c of combatants) {
      if (!c.isAlive || c.id === player.id) continue;
      const pt = worldToPx(c.position[0], c.position[2]);
      const isTeammate = c.team === player.team;

      if (isTeammate) {
        // Teammate dot + subtle heading tick
        ctx.save();
        ctx.translate(pt.x, pt.y);
        const fx = -Math.sin(c.rotationY);
        const fz = -Math.cos(c.rotationY);
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(fx * 6, fz * 6);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = player.team === 'blue' ? '#38bdf8' : '#34d399';
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        ctx.restore();
      } else {
        // Enemy tactical diamond marker
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1;
        ctx.fillRect(-3.2, -3.2, 6.4, 6.4);
        ctx.strokeRect(-3.2, -3.2, 6.4, 6.4);
        ctx.restore();
      }
    }

    // 7. Local Player Vision Cone & Directional Arrow
    if (player.isAlive) {
      const pp = worldToPx(player.position[0], player.position[2]);
      const fwdX = -Math.sin(player.rotationY);
      const fwdZ = -Math.cos(player.rotationY);
      const aimAngle = Math.atan2(fwdZ, fwdX);

      // FOV cone
      ctx.save();
      ctx.translate(pp.x, pp.y);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 22, aimAngle - 0.52, aimAngle + 0.52);
      ctx.closePath();
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
      grad.addColorStop(0, 'rgba(251, 191, 36, 0.36)');
      grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = grad;
      ctx.fill();

      // Player directional chevron
      ctx.rotate(aimAngle + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -6.5);
      ctx.lineTo(4.8, 4.5);
      ctx.lineTo(0, 2.2);
      ctx.lineTo(-4.8, 4.5);
      ctx.closePath();
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();
      ctx.restore();
    }

    // Unused variable guard
    void w;
    void h;
  }, [player, combatants, mapId, siteA, siteB, colliders, vehicles, cfg]);

  const aliveTeammates = combatants.filter((c) => c.isAlive && c.team === player.team).length;
  const aliveEnemies = combatants.filter((c) => c.isAlive && c.team !== player.team).length;

  return (
    <div
      className={`flex flex-col rounded-2xl bg-[#090d16]/92 border-2 ${cfg.border} shadow-2xl overflow-hidden select-none`}
    >
      {/* Top Map Banner */}
      <div className="flex items-center justify-between px-2.5 py-1 bg-slate-950/95 border-b border-slate-800/90">
        <span className="text-[10px] font-black tracking-wider text-white uppercase">
          {cfg.label}
        </span>
        <span className="text-[9px] font-mono font-bold text-slate-400">
          <span className="text-sky-400">{aliveTeammates}</span>
          {' vs '}
          <span className="text-red-400">{aliveEnemies}</span>
        </span>
      </div>

      {/* Bird's-Eye Top-Down Canvas */}
      <canvas
        ref={canvasRef}
        width={size * dpr}
        height={size * dpr}
        style={{ width: `${size}px`, height: `${size}px` }}
        className="block"
      />

      {/* Compact Color Key */}
      <div className="flex items-center justify-between px-2.5 py-1 bg-slate-950/95 border-t border-slate-800/90 text-[9px] font-bold text-slate-300">
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" />
          Sen
        </span>
        <span className="flex items-center gap-1">
          <span className={`w-2 h-2 rounded-full inline-block ${player.team === 'blue' ? 'bg-sky-400' : 'bg-emerald-400'}`} />
          Takım
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rotate-45 bg-red-500 inline-block" />
          Düşman
        </span>
      </div>
    </div>
  );
};
