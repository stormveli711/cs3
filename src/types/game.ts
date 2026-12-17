export type TeamId = 'blue' | 'red';

export type WeaponCategory = 'pistols' | 'smgs' | 'rifles' | 'heavy' | 'equipment';

export interface WeaponDef {
  id: string;
  name: string;
  category: WeaponCategory;
  price: number;
  damage: number;
  headshotMultiplier: number;
  fireRate: number; // rounds per second
  magazineSize: number;
  maxAmmo: number;
  reloadTime: number; // seconds
  recoil: number;
  range: number;
  isAutomatic: boolean;
  hasScope?: boolean;
  scopeZoom?: number;
  description: string;
}

export interface PlayerInventory {
  primary: WeaponDef | null;
  secondary: WeaponDef;
  knife: boolean;
  grenades: {
    he: number;
    smoke: number;
    flash: number;
    molotov: number;
  };
  armor: number;
  hasHelmet: boolean;
}

export type ActiveSlot = 'primary' | 'secondary' | 'knife' | 'grenade';

export interface CombatantState {
  id: string;
  name: string;
  team: TeamId;
  isBot: boolean;
  isLocalPlayer: boolean;
  isHost?: boolean;
  health: number;
  maxHealth: number;
  armor: number;
  money: number;
  kills: number;
  deaths: number;
  assists: number;
  score: number;
  ping: number;
  isAlive: boolean;
  position: [number, number, number];
  rotationY: number;
  pitch: number;
  activeSlot: ActiveSlot;
  inventory: PlayerInventory;
  currentAmmo: {
    primary: number;
    primaryReserve: number;
    secondary: number;
    secondaryReserve: number;
  };
  isReloading: boolean;
  reloadTimer: number;
  isShooting: boolean;
  isAiming: boolean;
  isCrouching?: boolean;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  isLadder?: boolean;
}

export type MapId = 'dust' | 'bunker' | 'harbor';

export interface MapMeta {
  id: MapId;
  name: string;
  subtitle: string;
  theme: string;
  description: string;
  skyColor: number;
  fogColor: number;
  ambientColor: number;
  sunColor: number;
  accentColor: string;
}

export interface KillEvent {
  id: string;
  killerName: string;
  killerTeam: TeamId;
  victimName: string;
  victimTeam: TeamId;
  weaponName: string;
  isHeadshot: boolean;
  timestamp: number;
}

export interface MatchSettings {
  maxRounds: number; // e.g. 7 or 13 rounds to win
  roundDuration: number; // e.g. 105 seconds
  buyTime: number; // 20 seconds
  botDifficulty: 'easy' | 'normal' | 'hard';
  friendlyFire: boolean;
}

export interface MatchScore {
  blueRoundsWon: number;
  redRoundsWon: number;
  currentRound: number;
  roundPhase: 'buy' | 'live' | 'round_end' | 'match_end';
  roundTimeRemaining: number;
  winningTeam?: TeamId;
}

export type SkinId =
  | 'default'
  | 'crimson_web'
  | 'fade'
  | 'doppler'
  | 'asiimov'
  | 'gold_damascus'
  | 'emerald_gamma';

export interface SkinDef {
  id: SkinId;
  name: string;
  previewGradient: string;
  accentHex: string;
}

export type KnifeId = 'butterfly' | 'karambit' | 'axe' | 'bayonet';

export interface KnifeDef {
  id: KnifeId;
  name: string;
  subtitle: string;
}


