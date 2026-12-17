import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ActiveSlot,
  CombatantState,
  KillEvent,
  KnifeId,
  MapId,
  MatchScore,
  PlayerInventory,
  SkinId,
  TeamId,
  WeaponDef,
} from '../types/game';
import { sound } from '../audio/soundSystem';
import { buildMap, MapData } from './maps';
import { DEFAULT_PISTOL, WEAPONS } from './weapons';
import { BotController, createBotState, botBuyDecision, updateBotAI, hasLineOfSight } from './botAI';
import { createCombatantCharacter, createFirstPersonHands, createProceduralWeaponModel } from './proceduralModels';
import { DrivableVehicle, updateDrivableVehicle, resetVehicleToSpawn } from './vehicleSystem';

// Scratch reusable vectors for zero GC
const _scratchVec1 = new THREE.Vector3();
const _scratchVec2 = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _headCenter = new THREE.Vector3();
const _bodyCenter = new THREE.Vector3();
const _boxMin = new THREE.Vector3();
const _boxMax = new THREE.Vector3();
const _wallHitPt = new THREE.Vector3();
const _botEyeVec = new THREE.Vector3();
const _targetEyeVec = new THREE.Vector3();
const _scratchRay = new THREE.Ray();
const _targetBox = new THREE.Box3();
const _intersectPt = new THREE.Vector3();

export interface EngineCallbacks {
  onPlayerStateChange: (state: CombatantState) => void;
  onMatchScoreChange: (score: MatchScore) => void;
  onKillEvent: (event: KillEvent) => void;
  onHitmarker: (isHeadshot: boolean) => void;
  onDamageTaken: (amount: number, attackerAngle: number) => void;
  onBuyMenuToggle: (open: boolean) => void;
  onScoreboardToggle: (show: boolean) => void;
  onFlashbangEffect: (intensity: number) => void;
  onVehicleStateChange?: (state: {
    isDriving: boolean;
    vehicleName: string | null;
    speedKmh: number;
    nearbyVehicleName: string | null;
  }) => void;
  onNearbyWeaponChange?: (weapon: { name: string; ammo: number; reserve: number } | null) => void;
  onPlayerDeathInfo?: (info: { killerName: string; weaponName: string; isHeadshot: boolean } | null) => void;
  onCameraModeChange?: (isThirdPerson: boolean) => void;
}

export class FPSEngine {
  public container: HTMLElement;
  public renderer!: THREE.WebGLRenderer;
  public scene!: THREE.Scene;
  public camera!: THREE.PerspectiveCamera;
  public mapData!: MapData;
  public isRunning: boolean = false;
  public isLocked: boolean = false;

  // Drivable Vehicles & Ragdoll System
  public isDriving: boolean = false;
  public activeVehicle: DrivableVehicle | null = null;
  public nearbyVehicle: DrivableVehicle | null = null;
  private activeRagdolls: Array<{
    mesh: THREE.Group;
    velocity: THREE.Vector3;
    rotVel: THREE.Vector3;
    age: number;
    landed: boolean;
    bloodDecal?: THREE.Mesh;
  }> = [];
  private spawnedBloodDecals: THREE.Mesh[] = [];
  private bloodDroplets: Array<{
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    life: number;
    landed: boolean;
  }> = [];
  private droppedWeapons: Array<{
    id: string;
    weaponDef: WeaponDef;
    ammoInMag: number;
    reserveAmmo: number;
    mesh: THREE.Group;
    ringMesh: THREE.Mesh;
    position: THREE.Vector3;
  }> = [];
  private lastNearbyWeaponId: string | null = null;

  // Player State
  public player!: CombatantState;
  public cameraPitch: number = 0;
  public cameraYaw: number = 0;
  public velocity: THREE.Vector3 = new THREE.Vector3();
  public isGrounded: boolean = true;
  public isCrouching: boolean = false;
  public isSprinting: boolean = false;
  public cameraHeight: number = 1.65;

  // Viewmodel (Gun & Operator Hands in FPS view)
  public fpsGunGroup: THREE.Group = new THREE.Group();
  public currentGunMesh: THREE.Group | null = null;
  private fpsRightHand: THREE.Group | null = null;
  private fpsLeftHand: THREE.Group | null = null;
  private rightHandBasePos: THREE.Vector3 = new THREE.Vector3();
  private rightHandBaseRot: THREE.Euler = new THREE.Euler();
  public muzzleFlashLight: THREE.PointLight = new THREE.PointLight(0xffaa44, 0, 8);
  public muzzleFlashMesh!: THREE.Mesh;
  public recoilOffset: THREE.Vector3 = new THREE.Vector3();
  public recoilRotation: THREE.Vector3 = new THREE.Vector3();
  public swayOffset: THREE.Vector2 = new THREE.Vector2();
  public weaponSkin: SkinId = 'default';
  public knifeSkin: SkinId = 'default';
  public knifeType: KnifeId = 'butterfly';
  public isThirdPerson: boolean = false;
  private thirdPersonCamDist: number = 2.85;
  public playerMesh: THREE.Group | null = null;
  private playerWalkPhase: number = 0;
  private playerIdleTime: number = 0;
  private inspectTimer: number = 0;
  private inspectDuration: number = 0;
  private equipTimer: number = 0;
  private equipDuration: number = 0;
  private knifeSlashTimer: number = 0;
  private readonly knifeSlashDuration: number = 0.30;
  private knifeSlashToggle: number = 1;

  // Combatants (4v4 = 8 players total)
  public combatants: CombatantState[] = [];
  public botControllers: BotController[] = [];
  public characterMeshes: Map<string, THREE.Group> = new Map();

  // Match / Round State
  public matchScore: MatchScore = {
    blueRoundsWon: 0,
    redRoundsWon: 0,
    currentRound: 1,
    roundPhase: 'buy',
    roundTimeRemaining: 15,
  };

  // Particles, Grenades & Fire
  public particlesGroup: THREE.Group = new THREE.Group();
  public tracers: Array<{ mesh: THREE.Line; life: number }> = [];
  public ejectedCasings: Array<{
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    rotVel: THREE.Vector3;
    life: number;
  }> = [];
  public sparkParticles: Array<{
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    life: number;
  }> = [];
  public smokePuffs: Array<{
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    life: number;
  }> = [];
  public smokeClouds: Array<{ mesh: THREE.Mesh; life: number; maxLife: number }> = [];
  public activeGrenadeType: 'he' | 'molotov' | 'smoke' | 'flash' = 'he';
  public thrownGrenades: Array<{
    mesh: THREE.Group;
    type: 'he' | 'molotov' | 'smoke' | 'flash';
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    timer: number;
  }> = [];
  public firePatches: Array<{
    mesh: THREE.Group;
    light: THREE.PointLight;
    pos: THREE.Vector3;
    radius: number;
    life: number;
  }> = [];

  // Input Tracking
  public keys: Record<string, boolean> = {};
  public mouseButtons: { left: boolean; right: boolean } = { left: false, right: false };
  public mouseSensitivity: number = 0.0022;
  public shootCooldown: number = 0;
  public buyMenuOpen: boolean = false;
  public isScopeZoomed: boolean = false;

  // Live Match Stats Telemetry
  public shotsFired: number = 0;
  public shotsHit: number = 0;
  public survivalTime: number = 0;

  public callbacks: EngineCallbacks;
  private animationFrameId: number = 0;
  private lastTime: number = performance.now();
  private isSoftwareGl: boolean = false;
  private lastLockExitTime: number = 0;
  private pendingLockTimeout: number | null = null;
  private isDisposed: boolean = false;

  constructor(
    container: HTMLElement,
    mapId: MapId,
    playerTeam: TeamId,
    callbacks: EngineCallbacks,
    skins?: { weaponSkin: SkinId; knifeSkin: SkinId; knifeType?: KnifeId },
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.weaponSkin = skins?.weaponSkin ?? 'default';
    this.knifeSkin = skins?.knifeSkin ?? 'default';
    this.knifeType = skins?.knifeType ?? 'butterfly';

    this.initWebGL();
    this.loadMap(mapId);
    this.initPlayer(playerTeam);
    this.initBotCombatants(playerTeam);
    this.initInputListeners();
    this.startRound();
  }

  private initWebGL() {
    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);

    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      75,
      this.container.clientWidth / this.container.clientHeight,
      0.08,
      350,
    );
    this.camera.rotation.order = 'YXZ';

    // Studio Environment Reflections
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // FPS Viewmodel Rig attached directly to camera
    this.initViewmodel();

    this.scene.add(this.particlesGroup);
  }

  private initViewmodel() {
    this.fpsGunGroup = new THREE.Group();
    this.fpsGunGroup.position.set(0.24, -0.22, -0.42);
    this.camera.add(this.fpsGunGroup);
    this.scene.add(this.camera);

    // Muzzle flash point light
    this.muzzleFlashLight.castShadow = false;
    this.fpsGunGroup.add(this.muzzleFlashLight);

    // Muzzle flash star mesh
    const flashGeo = new THREE.OctahedronGeometry(0.08, 0);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xfff0aa,
      transparent: true,
      opacity: 0,
    });
    this.muzzleFlashMesh = new THREE.Mesh(flashGeo, flashMat);
    this.muzzleFlashMesh.position.set(0, 0.03, -0.75);
    this.fpsGunGroup.add(this.muzzleFlashMesh);
  }

  private initOperatorHands(team: TeamId) {
    if (this.fpsRightHand) this.fpsGunGroup.remove(this.fpsRightHand);
    if (this.fpsLeftHand) this.fpsGunGroup.remove(this.fpsLeftHand);
    const { rightHand, leftHand } = createFirstPersonHands(team);
    this.fpsRightHand = rightHand;
    this.fpsLeftHand = leftHand;
    this.fpsGunGroup.add(this.fpsRightHand);
    this.fpsGunGroup.add(this.fpsLeftHand);
  }

  private getKnifeRestPose(): { rx: number; ry: number; rz: number; x: number; y: number; z: number } {
    switch (this.knifeType) {
      case 'butterfly':
        return { rx: -0.15, ry: 0.78, rz: 0.18, x: 0.21, y: -0.048, z: -0.36 };
      case 'axe':
        return { rx: -0.20, ry: 0.82, rz: 0.14, x: 0.22, y: -0.062, z: -0.38 };
      case 'bayonet':
        return { rx: -0.18, ry: 0.78, rz: 0.16, x: 0.21, y: -0.055, z: -0.36 };
      case 'karambit':
      default:
        // Karambit ring is centered at (0,0,0), so lower Y keeps upper curved talon comfortably framed
        return { rx: -0.14, ry: 0.84, rz: 0.15, x: 0.21, y: -0.105, z: -0.35 };
    }
  }

  private configureHandsForWeapon(weaponId: string) {
    if (!this.fpsRightHand || !this.fpsLeftHand) return;

    const resetFingers = (hand: THREE.Group) => {
      const fingers = hand.getObjectByName('fingersPivot');
      const thumb = hand.getObjectByName('thumbPivot');
      if (fingers) fingers.rotation.set(0, 0, 0);
      if (thumb) thumb.rotation.set(0, 0, 0);
    };
    resetFingers(this.fpsRightHand);
    resetFingers(this.fpsLeftHand);

    if (weaponId === 'knife') {
      const pose = this.getKnifeRestPose();
      const gripLocal = this.knifeType === 'karambit'
        ? new THREE.Vector3(0.018, -0.018, 0.015)
        : this.knifeType === 'butterfly'
        ? new THREE.Vector3(0.016, -0.082, 0.018)
        : this.knifeType === 'axe'
        ? new THREE.Vector3(0.016, -0.068, 0.018)
        : new THREE.Vector3(0.016, -0.072, 0.018);

      const knifeEuler = new THREE.Euler(pose.rx, pose.ry, pose.rz);
      gripLocal.multiplyScalar(1.22).applyEuler(knifeEuler);

      this.rightHandBasePos.copy(gripLocal);
      this.rightHandBaseRot.set(pose.rx + 0.12, pose.ry - 0.12, pose.rz * 0.65);

      this.fpsRightHand.visible = true;
      this.fpsRightHand.scale.setScalar(0.76);
      this.fpsRightHand.position.copy(this.rightHandBasePos);
      this.fpsRightHand.rotation.copy(this.rightHandBaseRot);

      this.fpsLeftHand.visible = false;
      return;
    }

    if (weaponId === 'he' || weaponId === 'molotov' || weaponId === 'smoke' || weaponId === 'flash' || weaponId === 'grenade') {
      this.rightHandBasePos.set(0.022, -0.032, -0.055);
      this.rightHandBaseRot.set(0.18, 0.12, 0.12);
      this.fpsRightHand.visible = true;
      this.fpsRightHand.scale.setScalar(0.80);
      this.fpsRightHand.position.copy(this.rightHandBasePos);
      this.fpsRightHand.rotation.copy(this.rightHandBaseRot);
      this.fpsLeftHand.visible = false;
      return;
    }

    // Pistols: proportional right trigger hand + forearm + left support palm cupping grip
    if (weaponId === 'glock' || weaponId === 'deagle') {
      const gz = weaponId === 'deagle' ? 0.058 : 0.050;
      const gy = weaponId === 'deagle' ? -0.058 : -0.052;
      this.rightHandBasePos.set(0.012, gy, gz);
      this.rightHandBaseRot.set(0.18, 0.08, 0.04);
      this.fpsRightHand.visible = true;
      this.fpsRightHand.scale.setScalar(0.96);
      this.fpsRightHand.position.copy(this.rightHandBasePos);
      this.fpsRightHand.rotation.copy(this.rightHandBaseRot);

      this.fpsLeftHand.visible = !this.isScopeZoomed;
      this.fpsLeftHand.scale.setScalar(0.92);
      this.fpsLeftHand.position.set(-0.018, gy - 0.016, gz - 0.030);
      this.fpsLeftHand.rotation.set(0.08, -0.26, 0.44);
      return;
    }

    // Two-handed Rifles, SMGs, Sniper & Shotgun:
    // Proportional right trigger hand/forearm + left support hand/forearm cradling handguard
    let rx = 0.014;
    let ry = -0.062;
    let rz = 0.122;
    let lx = -0.022;
    let ly = -0.030;
    let lz = -0.32;

    if (weaponId === 'scar') {
      ry = -0.066;
      rz = 0.122;
      ly = -0.068;
      lz = -0.26;
    } else if (weaponId === 'awp') {
      ry = -0.036;
      rz = 0.255;
      ly = -0.038;
      lz = -0.26;
    } else if (weaponId === 'shotgun') {
      ry = -0.046;
      rz = 0.185;
      ly = -0.028;
      lz = -0.35;
    } else if (weaponId === 'm4a1') {
      ry = -0.064;
      rz = 0.120;
      ly = -0.040;
      lz = -0.33;
    } else if (weaponId === 'mp5') {
      ry = -0.060;
      rz = 0.100;
      ly = -0.018;
      lz = -0.23;
    } else if (weaponId === 'p90') {
      ry = -0.052;
      rz = -0.065;
      ly = -0.040;
      lz = -0.18;
    }

    this.rightHandBasePos.set(rx, ry, rz);
    this.rightHandBaseRot.set(0.18, 0.08, 0.04);
    this.fpsRightHand.visible = true;
    this.fpsRightHand.scale.setScalar(0.96);
    this.fpsRightHand.position.copy(this.rightHandBasePos);
    this.fpsRightHand.rotation.copy(this.rightHandBaseRot);

    this.fpsLeftHand.visible = !this.isScopeZoomed;
    this.fpsLeftHand.scale.setScalar(0.96);
    this.fpsLeftHand.position.set(lx, ly, lz);
    this.fpsLeftHand.rotation.set(-0.08, -0.36, 0.40);
  }

  private updateThirdPersonWeaponModel(weaponId: string) {
    if (!this.playerMesh) return;
    const rightArm = this.playerMesh.getObjectByName('rightArmGroup');
    if (!rightArm) return;

    const existing = rightArm.getObjectByName('character_gun');
    if (existing) rightArm.remove(existing);

    const skinId: SkinId = weaponId === 'knife' ? this.knifeSkin : this.weaponSkin;
    const wep3p = createProceduralWeaponModel(weaponId, skinId, this.knifeType);
    wep3p.name = 'character_gun';
    if (weaponId === 'knife') {
      wep3p.scale.setScalar(0.84);
      wep3p.position.set(-0.082, -0.215, 0.185);
      wep3p.rotation.set(0.35, 0.35, -0.15);
    } else if (weaponId === 'he' || weaponId === 'molotov' || weaponId === 'smoke' || weaponId === 'flash' || weaponId === 'grenade') {
      wep3p.scale.setScalar(0.75);
      wep3p.position.set(-0.082, -0.220, 0.21);
      wep3p.rotation.set(0, 0, 0);
    } else if (weaponId === 'glock' || weaponId === 'deagle') {
      wep3p.scale.setScalar(0.80);
      wep3p.position.set(-0.098, -0.172, 0.194);
      wep3p.rotation.set(0, Math.PI - 0.30, 0);
    } else {
      wep3p.scale.setScalar(0.68);
      wep3p.position.set(-0.11, -0.16, 0.23);
      wep3p.rotation.set(0, Math.PI - 0.34, 0);
    }
    rightArm.add(wep3p);
  }

  public toggleThirdPerson() {
    this.isThirdPerson = !this.isThirdPerson;
    if (this.isThirdPerson && this.isScopeZoomed) {
      this.isScopeZoomed = false;
      this.camera.fov = 75;
      this.camera.updateProjectionMatrix();
    }
    if (this.isThirdPerson) {
      this.thirdPersonCamDist = 2.85;
    }
    this.fpsGunGroup.visible =
      !this.isThirdPerson &&
      !this.isDriving &&
      this.player.isAlive &&
      !(this.isScopeZoomed && this.getActiveWeapon()?.id === 'awp');
    if (this.playerMesh) {
      this.playerMesh.visible = this.isThirdPerson && !this.isDriving && this.player.isAlive;
    }
    sound.playEmptyClick();
    this.callbacks.onCameraModeChange?.(this.isThirdPerson);
  }

  public updateViewmodelGun(weaponId: string) {
    if (this.currentGunMesh) {
      this.fpsGunGroup.remove(this.currentGunMesh);
    }
    this.inspectTimer = 0;
    this.inspectDuration = 0;
    this.knifeSlashTimer = 0;
    this.equipTimer = 0;
    this.equipDuration = 0;
    this.fpsGunGroup.rotation.set(0, 0, 0);

    const skinId: SkinId = weaponId === 'knife' ? this.knifeSkin : this.weaponSkin;
    this.currentGunMesh = createProceduralWeaponModel(weaponId, skinId, this.knifeType);
    if (weaponId === 'knife') {
      const pose = this.getKnifeRestPose();
      this.currentGunMesh.rotation.set(pose.rx, pose.ry, pose.rz);
      this.currentGunMesh.scale.setScalar(1.22);
      this.equipDuration = this.knifeType === 'butterfly' ? 0.62 : 0.48;
      this.equipTimer = this.equipDuration;
      if (this.knifeType === 'butterfly') {
        sound.playButterflyFlip();
      } else {
        sound.playKnifeSlash();
      }
    } else {
      this.currentGunMesh.rotation.set(0, 0, 0); // Face downrange (-Z)
      this.currentGunMesh.scale.setScalar(1.0);
    }
    this.fpsGunGroup.add(this.currentGunMesh);
    this.configureHandsForWeapon(weaponId);
    this.updateThirdPersonWeaponModel(weaponId);
    this.fpsGunGroup.visible =
      !this.isThirdPerson &&
      !this.isDriving &&
      this.player.isAlive &&
      !(this.isScopeZoomed && this.getActiveWeapon()?.id === 'awp');

    // Adjust muzzle flash offset per weapon
    if (weaponId === 'awp') {
      this.muzzleFlashMesh.position.set(0, 0.035, -1.2);
    } else if (weaponId === 'scar') {
      this.muzzleFlashMesh.position.set(0, 0.02, -0.66);
    } else if (weaponId === 'ak47' || weaponId === 'm4a1') {
      this.muzzleFlashMesh.position.set(0, 0.03, -0.85);
    } else if (weaponId === 'shotgun') {
      this.muzzleFlashMesh.position.set(0, 0.03, -0.75);
    } else {
      this.muzzleFlashMesh.position.set(0, 0.03, -0.45);
    }
  }

  public triggerWeaponFlourish() {
    if (
      !this.player.isAlive ||
      this.isDriving ||
      this.buyMenuOpen ||
      this.isScopeZoomed ||
      this.player.activeSlot === 'grenade'
    ) {
      return;
    }
    this.equipTimer = 0;
    if (this.player.activeSlot === 'knife') {
      if (this.knifeType === 'butterfly') {
        this.inspectDuration = 1.55;
        this.inspectTimer = 1.55;
        sound.playButterflyFlip();
      } else if (this.knifeType === 'karambit') {
        this.inspectDuration = 1.28;
        this.inspectTimer = 1.28;
        sound.playKnifeSlash();
      } else if (this.knifeType === 'axe') {
        this.inspectDuration = 1.22;
        this.inspectTimer = 1.22;
        sound.playKnifeSlash();
      } else {
        this.inspectDuration = 1.30;
        this.inspectTimer = 1.30;
        sound.playKnifeSlash();
      }
    } else {
      this.inspectDuration = 1.1;
      this.inspectTimer = 1.1;
      sound.playEmptyClick();
    }
  }

  public loadMap(mapId: MapId) {
    if (this.mapData) {
      this.scene.remove(this.mapData.sceneGroup);
    }
    this.mapData = buildMap(mapId);
    this.scene.add(this.mapData.sceneGroup);

    // Atmosphere & Lighting
    const meta = this.mapData.meta;
    this.scene.background = new THREE.Color(meta.skyColor);
    this.scene.fog = new THREE.FogExp2(meta.fogColor, 0.009);

    // Clear old lights
    const toRemove = this.scene.children.filter((c) => c instanceof THREE.Light);
    toRemove.forEach((l) => this.scene.remove(l));

    // Studio 3-point lighting
    const hemiLight = new THREE.HemisphereLight(meta.sunColor, meta.ambientColor, 0.85);
    this.scene.add(hemiLight);

    const sun = new THREE.DirectionalLight(meta.sunColor, 1.4);
    sun.position.set(50, 95, 45);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 280;
    const d = 92;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
  }

  private initPlayer(team: TeamId) {
    const spawns = team === 'blue' ? this.mapData.blueSpawns : this.mapData.redSpawns;
    const startPos = spawns[0] || [0, 0, 25];

    this.player = {
      id: 'local_player',
      name: 'Oyuncu (Sen)',
      team,
      isBot: false,
      isLocalPlayer: true,
      health: 100,
      maxHealth: 100,
      armor: 100,
      money: 1000,
      kills: 0,
      deaths: 0,
      assists: 0,
      score: 0,
      ping: 5,
      isAlive: true,
      position: [startPos[0], startPos[1], startPos[2]],
      rotationY: team === 'blue' ? Math.PI : 0,
      pitch: 0,
      activeSlot: 'secondary',
      inventory: {
        primary: null,
        secondary: DEFAULT_PISTOL,
        knife: true,
        grenades: { he: 1, smoke: 1, flash: 1, molotov: 1 },
        armor: 100,
        hasHelmet: true,
      },
      currentAmmo: {
        primary: 0,
        primaryReserve: 0,
        secondary: DEFAULT_PISTOL.magazineSize,
        secondaryReserve: DEFAULT_PISTOL.maxAmmo,
      },
      isReloading: false,
      reloadTimer: 0,
      isShooting: false,
      isAiming: false,
    };

    this.cameraYaw = this.player.rotationY;
    this.cameraPitch = 0;
    this.camera.position.set(startPos[0], startPos[1] + 1.65, startPos[2]);

    this.playerMesh = createCombatantCharacter(team, this.player.name);
    this.playerMesh.position.set(startPos[0], startPos[1], startPos[2]);
    this.playerMesh.rotation.y = this.cameraYaw + Math.PI;
    this.playerMesh.visible = this.isThirdPerson;
    this.scene.add(this.playerMesh);
    this.characterMeshes.set(this.player.id, this.playerMesh);

    this.initOperatorHands(team);
    this.updateViewmodelGun(this.player.inventory.secondary.id);
  }

  private initBotCombatants(playerTeam: TeamId) {
    // Clear old bot character meshes while preserving local player mesh
    this.characterMeshes.forEach((mesh, id) => {
      if (id !== this.player?.id) {
        this.scene.remove(mesh);
        this.characterMeshes.delete(id);
      }
    });
    this.botControllers = [];
    this.combatants = [this.player];

    const blueNames = [
      'Kaptan Yiğit',
      'Çavuş Arda',
      'Uzman Barış',
      'Komando Can',
      'Onbaşı Mete',
      'Astsubay Kerem',
      'Nişancı Berk',
      'Er Sinan',
    ];
    const redNames = [
      'Gölge Viktor',
      'Reis Tarık',
      'Nişancı Boris',
      'Akbaba Leo',
      'Kurt Selim',
      'Baron Demir',
      'Panter İgor',
      'Atmaca Volkan',
    ];

    const laneCount = Math.max(1, this.mapData.lanes?.length || 1);
    let blueSlot = 0;
    let redSlot = 0;

    // Blue Team: 8 slots (1 local player + 7 bots)
    for (let i = 0; i < 8; i++) {
      if (playerTeam === 'blue' && i === 0) continue; // local player
      const spawn = this.mapData.blueSpawns[i] || [i * 3, 0, 84];
      const botState = createBotState(`bot_blue_${i}`, blueNames[i], 'blue', spawn);
      const mesh = createCombatantCharacter('blue', blueNames[i]);
      this.scene.add(mesh);
      this.characterMeshes.set(botState.id, mesh);

      const laneIndex = blueSlot % laneCount;
      const laneLen = this.mapData.lanes?.[laneIndex]?.length || 1;
      const isEscort = playerTeam === 'blue' && blueSlot < 2;
      const escortSide = blueSlot % 2 === 0 ? 1 : -1;
      blueSlot++;

      const controller: BotController = {
        id: botState.id,
        state: botState,
        mesh,
        targetId: null,
        targetPos: null,
        waypointIndex: i * 2,
        laneIndex,
        laneDir: 1,
        laneStep: 0,
        role: isEscort ? 'escort' : 'assault',
        escortSide,
        strafeDir: 1,
        strafeTimer: 1.0,
        burstTimer: 0,
        burstShotsRemaining: 3,
        burstCooldown: 0.7,
        reactionTimer: 0.32,
        seenEnemy: false,
        velocity: new THREE.Vector3(),
        walkPhase: Math.random() * Math.PI * 2,
        idleTime: Math.random() * 5.0,
        stuckTimer: 0,
        nextPauseIn: 5 + Math.random() * 6,
      };
      if (laneLen <= 0) controller.laneStep = 0;
      this.syncBotWeaponMesh(controller);

      this.combatants.push(botState);
      this.botControllers.push(controller);
    }

    // Red Team: 8 slots
    for (let i = 0; i < 8; i++) {
      if (playerTeam === 'red' && i === 0) continue; // local player
      const spawn = this.mapData.redSpawns[i] || [i * 3, 0, -84];
      const botState = createBotState(`bot_red_${i}`, redNames[i], 'red', spawn);
      const mesh = createCombatantCharacter('red', redNames[i]);
      this.scene.add(mesh);
      this.characterMeshes.set(botState.id, mesh);

      const laneIndex = (redSlot + 1) % laneCount;
      const laneLen = this.mapData.lanes?.[laneIndex]?.length || 1;
      const isEscort = playerTeam === 'red' && redSlot < 2;
      const escortSide = redSlot % 2 === 0 ? 1 : -1;
      redSlot++;

      const controller: BotController = {
        id: botState.id,
        state: botState,
        mesh,
        targetId: null,
        targetPos: null,
        waypointIndex: i * 2 + 1,
        laneIndex,
        laneDir: -1,
        laneStep: Math.max(0, laneLen - 1),
        role: isEscort ? 'escort' : 'assault',
        escortSide,
        strafeDir: -1,
        strafeTimer: 1.2,
        burstTimer: 0,
        burstShotsRemaining: 3,
        burstCooldown: 0.75,
        reactionTimer: 0.32,
        seenEnemy: false,
        velocity: new THREE.Vector3(),
        walkPhase: Math.random() * Math.PI * 2,
        idleTime: Math.random() * 5.0,
        stuckTimer: 0,
        nextPauseIn: 5 + Math.random() * 6,
      };
      this.syncBotWeaponMesh(controller);

      this.combatants.push(botState);
      this.botControllers.push(controller);
    }
  }

  private syncBotWeaponMesh(bot: BotController) {
    const rightArm = bot.mesh.getObjectByName('rightArmGroup');
    if (!rightArm) return;

    const existing = rightArm.getObjectByName('character_gun');
    if (existing) rightArm.remove(existing);

    const activeWep =
      bot.state.activeSlot === 'primary' && bot.state.inventory.primary
        ? bot.state.inventory.primary
        : bot.state.inventory.secondary;
    const weaponId = activeWep.id;
    const wep3p = createProceduralWeaponModel(weaponId);
    wep3p.name = 'character_gun';

    if (weaponId === 'glock' || weaponId === 'deagle') {
      wep3p.scale.setScalar(0.80);
      wep3p.position.set(-0.098, -0.172, 0.194);
      wep3p.rotation.set(0, Math.PI - 0.30, 0);
    } else {
      wep3p.scale.setScalar(0.68);
      wep3p.position.set(-0.11, -0.16, 0.23);
      wep3p.rotation.set(0, Math.PI - 0.34, 0);
    }
    rightArm.add(wep3p);
  }

  private alertBotsOfGunfire(shooterPos: [number, number, number], shooterTeam: TeamId) {
    const hearRadiusSq = 36 * 36;
    for (const bot of this.botControllers) {
      if (!bot.state.isAlive || bot.state.team === shooterTeam) continue;
      const dx = shooterPos[0] - bot.state.position[0];
      const dz = shooterPos[2] - bot.state.position[2];
      if (dx * dx + dz * dz <= hearRadiusSq) {
        bot.alertTimer = 3.2;
        if (!bot.alertPos) {
          bot.alertPos = new THREE.Vector3(shooterPos[0], shooterPos[1], shooterPos[2]);
        } else {
          bot.alertPos.set(shooterPos[0], shooterPos[1], shooterPos[2]);
        }
      }
    }
  }

  // --- Input Listeners & Pointer Lock ---
  private onPointerLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.isLocked = locked;
    if (!locked) {
      this.lastLockExitTime = performance.now();
    } else {
      if (this.pendingLockTimeout) {
        window.clearTimeout(this.pendingLockTimeout);
        this.pendingLockTimeout = null;
      }
    }
  };

  private onPointerLockError = () => {
    // Browsers fire pointerlockerror if rapid re-entry or exit cooldown occurs.
    // Gracefully handled without throwing or interrupting the game.
  };

  private initInputListeners() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('wheel', this.handleWheel);

    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('pointerlockerror', this.onPointerLockError);

    window.addEventListener('resize', this.handleResize);
  }

  public requestLock() {
    if (this.isDisposed || this.buyMenuOpen) return;
    if (document.pointerLockElement === this.renderer.domElement) {
      this.isLocked = true;
      return;
    }

    const elapsed = performance.now() - this.lastLockExitTime;
    const cooldownNeeded = 1300; // Browsers enforce ~1.25s cooldown after exiting pointer lock
    if (elapsed < cooldownNeeded) {
      // Defer lock request until browser security cooldown has elapsed
      if (this.pendingLockTimeout) {
        window.clearTimeout(this.pendingLockTimeout);
      }
      this.pendingLockTimeout = window.setTimeout(() => {
        this.pendingLockTimeout = null;
        if (!this.buyMenuOpen && !this.isDisposed) {
          this.doRequestPointerLock();
        }
      }, cooldownNeeded - elapsed + 50);
      return;
    }

    this.doRequestPointerLock();
  }

  private doRequestPointerLock() {
    if (this.isDisposed || this.buyMenuOpen) return;
    if (document.pointerLockElement === this.renderer.domElement) {
      this.isLocked = true;
      return;
    }

    try {
      const lockPromise = this.renderer.domElement.requestPointerLock();
      if (lockPromise && typeof (lockPromise as any).catch === 'function') {
        (lockPromise as Promise<void>).catch(() => {
          // Gracefully swallow security cooldown or focus rejections
        });
      }
    } catch {
      // Gracefully catch synchronous DOMException
    }
  }

  public exitLock() {
    if (this.pendingLockTimeout) {
      window.clearTimeout(this.pendingLockTimeout);
      this.pendingLockTimeout = null;
    }
    this.lastLockExitTime = performance.now();
    try {
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
    } catch {
      // ignore
    }
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    this.keys[e.code] = true;

    // Toggle Buy Menu with 'B'
    if (e.code === 'KeyB') {
      this.buyMenuOpen = !this.buyMenuOpen;
      this.callbacks.onBuyMenuToggle(this.buyMenuOpen);
      if (this.buyMenuOpen) {
        this.exitLock();
      } else {
        this.requestLock();
      }
    }

    // Reload with 'R'
    if (e.code === 'KeyR' && !this.player.isReloading) {
      this.reloadPlayerWeapon();
    }

    // Scoreboard Tab
    if (e.code === 'Tab') {
      e.preventDefault();
      this.callbacks.onScoreboardToggle(true);
    }

    // Weapon Slots: 1: Bıçak (Knife), 2: Ana Silah (Guns), 3: Tabanca (Pistols), 4+: Bombalar (Bombs)
    if (e.code === 'Digit1') {
      this.switchActiveSlot('knife');
    } else if (e.code === 'Digit2') {
      if (this.player.inventory.primary) {
        this.switchActiveSlot('primary');
      } else {
        this.switchActiveSlot('secondary');
      }
    } else if (e.code === 'Digit3') {
      this.switchActiveSlot('secondary');
    } else if (e.code === 'Digit4') {
      this.equipGrenadeType('he');
    } else if (e.code === 'Digit5') {
      this.equipGrenadeType('molotov');
    } else if (e.code === 'Digit6') {
      this.equipGrenadeType('smoke');
    } else if (e.code === 'Digit7') {
      this.equipGrenadeType('flash');
    } else if (e.code === 'KeyG') {
      if (this.player.activeSlot === 'grenade') {
        this.cycleGrenade();
      } else {
        this.switchActiveSlot('grenade');
      }
    }

    // [F]: Vehicle Drive/Exit if in or beside a vehicle; otherwise Knife/Weapon Flourish ("sallama")
    if (e.code === 'KeyF') {
      if (this.isDriving || this.nearbyVehicle) {
        this.toggleVehicleDrive();
      } else {
        this.triggerWeaponFlourish();
      }
    }

    // Pick up dropped weapon from ground with [E]
    if (e.code === 'KeyE') {
      this.pickupNearbyWeapon();
    }

    // CS2 Camera Mode Toggle (1st Person <-> 3rd Person external character view) with [V]
    if (e.code === 'KeyV' && !this.buyMenuOpen) {
      this.toggleThirdPerson();
    }

    // Crouch with Ctrl (or C)
    if (e.code === 'ControlLeft' || e.code === 'ControlRight' || e.key === 'Control') {
      this.keys['ControlLeft'] = true;
      e.preventDefault();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;

    if (e.code === 'ControlLeft' || e.code === 'ControlRight' || e.key === 'Control') {
      this.keys['ControlLeft'] = false;
      this.keys['ControlRight'] = false;
      e.preventDefault();
    }

    if (e.code === 'Tab') {
      this.callbacks.onScoreboardToggle(false);
    }
  };

  private handleMouseDown = (e: MouseEvent) => {
    if (this.buyMenuOpen) return;

    if (!this.isLocked) {
      this.requestLock();
      return;
    }

    if (this.isDriving) {
      if (e.button === 0) {
        sound.playVehicleHorn();
      }
      return;
    }

    if (e.button === 0) {
      this.mouseButtons.left = true;
      this.handlePlayerShoot();
    } else if (e.button === 2) {
      this.mouseButtons.right = true;
      const activeWep = this.getActiveWeapon();
      if (activeWep) {
        if (this.isThirdPerson) {
          this.isScopeZoomed = false;
          const zoomed = Math.abs(this.camera.fov - 75) > 5;
          this.camera.fov = zoomed ? 75 : 54;
          this.camera.updateProjectionMatrix();
          this.fpsGunGroup.visible = false;
        } else {
          this.isScopeZoomed = !this.isScopeZoomed;
          const targetFov = this.isScopeZoomed ? (activeWep.id === 'awp' ? 22 : 46) : 75;
          this.camera.fov = targetFov;
          this.camera.updateProjectionMatrix();
          // Hide gun viewmodel only on AWP sniper; keep visible centered in ADS for rifles/pistols/smgs
          this.fpsGunGroup.visible = !(this.isScopeZoomed && activeWep.id === 'awp');
        }
      }
    }
  };

  private handleMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.mouseButtons.left = false;
      this.player.isShooting = false;
    } else if (e.button === 2) {
      this.mouseButtons.right = false;
    }
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (!this.isLocked || this.buyMenuOpen) return;

    const sens = this.isScopeZoomed ? this.mouseSensitivity * 0.4 : this.mouseSensitivity;
    this.cameraYaw -= e.movementX * sens;
    this.cameraPitch -= e.movementY * sens;

    // Clamp pitch between -85 and +85 degrees
    const maxPitch = (Math.PI / 2) * 0.94;
    this.cameraPitch = Math.max(-maxPitch, Math.min(maxPitch, this.cameraPitch));

    this.player.rotationY = this.cameraYaw;
    this.player.pitch = this.cameraPitch;

    // Subtle gun sway
    this.swayOffset.x = THREE.MathUtils.clamp(this.swayOffset.x - e.movementX * 0.0006, -0.04, 0.04);
    this.swayOffset.y = THREE.MathUtils.clamp(this.swayOffset.y + e.movementY * 0.0006, -0.04, 0.04);
  };

  private handleWheel = (e: WheelEvent) => {
    if (this.buyMenuOpen) return;
    if (e.deltaY > 0) {
      // Next slot
      if (this.player.activeSlot === 'primary') this.switchActiveSlot('secondary');
      else if (this.player.activeSlot === 'secondary') this.switchActiveSlot('knife');
      else this.switchActiveSlot(this.player.inventory.primary ? 'primary' : 'secondary');
    } else {
      // Prev slot
      if (this.player.activeSlot === 'knife') this.switchActiveSlot('secondary');
      else if (this.player.activeSlot === 'secondary' && this.player.inventory.primary)
        this.switchActiveSlot('primary');
      else this.switchActiveSlot('secondary');
    }
  };

  private handleResize = () => {
    if (!this.renderer || !this.camera) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  // --- Vehicle Driving Methods ---
  public toggleVehicleDrive() {
    if (this.isDriving && this.activeVehicle) {
      // Exit vehicle cleanly to the left of vehicle (+Z is forward hood)
      const v = this.activeVehicle;
      const angle = v.rotationY;
      const exitDist = v.width * 0.6 + 1.05;
      const sideX = Math.cos(angle);
      const sideZ = -Math.sin(angle);
      let exitX = v.position.x + sideX * exitDist;
      let exitZ = v.position.z + sideZ * exitDist;
      if (this.checkPlayerCollision(exitX, exitZ, 0)) {
        exitX = v.position.x - sideX * exitDist;
        exitZ = v.position.z - sideZ * exitDist;
      }

      this.player.position[0] = exitX;
      this.player.position[1] = 0;
      this.player.position[2] = exitZ;
      this.camera.position.set(exitX, 1.65, exitZ);
      // FPS camera looks down -Z, while vehicle hood faces +Z -> add Math.PI
      this.cameraYaw = v.rotationY + Math.PI;
      this.cameraPitch = 0;

      this.isDriving = false;
      this.activeVehicle = null;
      this.fpsGunGroup.visible = !this.isThirdPerson;
      if (this.playerMesh) {
        this.playerMesh.visible = this.isThirdPerson;
      }
      sound.updateVehicleEngine(0, false);
      sound.playBuy();
      this.callbacks.onVehicleStateChange?.({
        isDriving: false,
        vehicleName: null,
        speedKmh: 0,
        nearbyVehicleName: null,
      });
      return;
    }

    if (!this.player.isAlive) return;

    // Enter nearest vehicle within 3.8m
    let closest: DrivableVehicle | null = null;
    let minDist = 3.8;
    const pVec = _scratchVec1.set(this.player.position[0], 0, this.player.position[2]);

    for (const veh of this.mapData.vehicles) {
      const d = pVec.distanceTo(veh.position);
      if (d < minDist) {
        minDist = d;
        closest = veh;
      }
    }

    if (closest) {
      this.isDriving = true;
      this.activeVehicle = closest;
      this.fpsGunGroup.visible = false;
      if (this.playerMesh) {
        this.playerMesh.visible = false;
      }
      this.isScopeZoomed = false;
      this.camera.fov = 75;
      this.camera.updateProjectionMatrix();
      sound.playBuy();
      this.callbacks.onVehicleStateChange?.({
        isDriving: true,
        vehicleName: closest.name,
        speedKmh: 0,
        nearbyVehicleName: null,
      });
    }
  }

  private handleRoadkill(victim: CombatantState, vehicle: DrivableVehicle, speed: number) {
    if (!victim.isAlive) return;
    sound.playVehicleCrash();
    const lethalDmg = Math.max(125, Math.round(speed * 15));
    this.applyDamage(victim, lethalDmg, this.player, `${vehicle.name} (Araçla Ezme)`, false);
  }

  // --- Dropped Weapon Ground Pickups ---
  private spawnDroppedWeapon(
    weaponDef: WeaponDef,
    ammoInMag: number,
    reserveAmmo: number,
    pos: THREE.Vector3,
  ) {
    const wepMesh = createProceduralWeaponModel(weaponDef.id);
    const dropX = pos.x + (Math.random() - 0.5) * 0.55;
    const dropZ = pos.z + (Math.random() - 0.5) * 0.55;
    wepMesh.position.set(dropX, pos.y + 0.1, dropZ);
    wepMesh.rotation.set(Math.PI / 2, 0, Math.random() * Math.PI * 2);
    wepMesh.scale.set(0.95, 0.95, 0.95);
    this.scene.add(wepMesh);

    const ringGeo = new THREE.RingGeometry(0.32, 0.42, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.set(dropX, pos.y + 0.03, dropZ);
    this.scene.add(ringMesh);

    this.droppedWeapons.push({
      id: `drop_${Date.now()}_${Math.random()}`,
      weaponDef,
      ammoInMag,
      reserveAmmo,
      mesh: wepMesh,
      ringMesh,
      position: new THREE.Vector3(dropX, pos.y, dropZ),
    });
  }

  public pickupNearbyWeapon() {
    if (!this.player.isAlive || this.isDriving || this.buyMenuOpen) return;

    let closestIdx = -1;
    let closestDist = 2.6;
    const px = this.player.position[0];
    const py = this.player.position[1];
    const pz = this.player.position[2];

    for (let i = 0; i < this.droppedWeapons.length; i++) {
      const dw = this.droppedWeapons[i];
      const dx = dw.position.x - px;
      const dz = dw.position.z - pz;
      const d = Math.hypot(dx, dz);
      if (d < closestDist && Math.abs(dw.position.y - py) < 1.8) {
        closestDist = d;
        closestIdx = i;
      }
    }

    if (closestIdx === -1) return;

    const picked = this.droppedWeapons[closestIdx];
    this.scene.remove(picked.mesh);
    this.scene.remove(picked.ringMesh);
    this.droppedWeapons.splice(closestIdx, 1);

    if (picked.weaponDef.category === 'pistols') {
      // Swap secondary pistol
      const oldSec = this.player.inventory.secondary;
      const oldAmmo = this.player.currentAmmo.secondary;
      const oldRes = this.player.currentAmmo.secondaryReserve;
      if (oldSec) {
        this.spawnDroppedWeapon(oldSec, oldAmmo, oldRes, picked.position);
      }
      this.player.inventory.secondary = picked.weaponDef;
      this.player.currentAmmo.secondary = picked.ammoInMag;
      this.player.currentAmmo.secondaryReserve = picked.reserveAmmo;
      this.player.isReloading = false;
      this.player.reloadTimer = 0;
      this.switchActiveSlot('secondary');
    } else {
      // Swap or equip primary weapon
      const oldPrim = this.player.inventory.primary;
      const oldAmmo = this.player.currentAmmo.primary;
      const oldRes = this.player.currentAmmo.primaryReserve;
      if (oldPrim) {
        this.spawnDroppedWeapon(oldPrim, oldAmmo, oldRes, picked.position);
      }
      this.player.inventory.primary = picked.weaponDef;
      this.player.currentAmmo.primary = picked.ammoInMag;
      this.player.currentAmmo.primaryReserve = picked.reserveAmmo;
      this.player.isReloading = false;
      this.player.reloadTimer = 0;
      this.switchActiveSlot('primary');
    }

    sound.playBuy();
    this.lastNearbyWeaponId = null;
    this.callbacks.onNearbyWeaponChange?.(null);
    this.callbacks.onPlayerStateChange({ ...this.player });
  }

  private spawnBloodSpray(pos: THREE.Vector3, dir: THREE.Vector3, count: number, isHeadshot: boolean) {
    const dropGeo = new THREE.SphereGeometry(0.045, 6, 6);
    const dropMat = new THREE.MeshStandardMaterial({
      color: isHeadshot ? 0x991b1b : 0x7f1d1d,
      roughness: 0.18,
      metalness: 0.15,
    });

    for (let i = 0; i < count; i++) {
      const droplet = new THREE.Mesh(dropGeo, dropMat);
      droplet.position.copy(pos);
      this.particlesGroup.add(droplet);

      const spread = isHeadshot ? 3.8 : 2.6;
      const vel = new THREE.Vector3(
        dir.x * (2.5 + Math.random() * 2.5) + (Math.random() - 0.5) * spread,
        1.4 + Math.random() * (isHeadshot ? 3.5 : 2.2),
        dir.z * (2.5 + Math.random() * 2.5) + (Math.random() - 0.5) * spread,
      );
      this.bloodDroplets.push({
        mesh: droplet,
        vel,
        life: 1.8 + Math.random() * 0.8,
        landed: false,
      });
    }

    if (isHeadshot) {
      const sparkGeo = new THREE.BoxGeometry(0.025, 0.025, 0.025);
      const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      for (let i = 0; i < 6; i++) {
        const spark = new THREE.Mesh(sparkGeo, sparkMat);
        spark.position.copy(pos);
        this.particlesGroup.add(spark);
        const sVel = new THREE.Vector3(
          (Math.random() - 0.5) * 5,
          2 + Math.random() * 4,
          (Math.random() - 0.5) * 5,
        );
        this.sparkParticles.push({ mesh: spark, vel: sVel, life: 0.3 });
      }
    }
  }

  // Realistic Skeletal Ragdoll Death with Glossy Blood Pool, Spray & Interactive Dropped Weapon
  public triggerRagdollDeath(
    victim: CombatantState,
    attacker: CombatantState,
    weaponName: string,
    isHeadshot: boolean = false,
  ) {
    const mesh = this.characterMeshes.get(victim.id);
    const victimPos = new THREE.Vector3(victim.position[0], victim.position[1], victim.position[2]);
    const attackerPos = new THREE.Vector3(attacker.position[0], attacker.position[1], attacker.position[2]);

    const dir = _scratchVec1.copy(victimPos).sub(attackerPos);
    if (dir.lengthSq() < 0.001) dir.set(0, 0, 1);
    else dir.normalize();

    const isRoadkill = weaponName.includes('Araç') || weaponName.includes('Ezme');
    const impulseSpeed = isRoadkill ? 14 : isHeadshot ? 5.6 : 4.2;
    const upwardSpeed = isRoadkill ? 5.2 : isHeadshot ? 3.1 : 2.2;

    const velocity = dir.clone().multiplyScalar(impulseSpeed).setY(upwardSpeed);
    const rotVel = new THREE.Vector3(
      (Math.random() - 0.5) * 4 + (isRoadkill ? 4 : 2.5),
      (Math.random() - 0.5) * 3,
      (Math.random() - 0.5) * 4,
    );

    // Directional arterial blood droplet spray from impact zone
    const sprayOrigin = new THREE.Vector3(
      victimPos.x,
      victimPos.y + (isHeadshot ? 1.52 : 1.05),
      victimPos.z,
    );
    this.spawnBloodSpray(sprayOrigin, dir, isHeadshot ? 18 : 11, isHeadshot);

    // Drop the dead combatant's active weapon onto the ground as an interactive pickup
    if (victim.inventory.primary) {
      const mag = victim.currentAmmo.primary > 0 ? victim.currentAmmo.primary : victim.inventory.primary.magazineSize;
      const res = victim.currentAmmo.primaryReserve > 0 ? victim.currentAmmo.primaryReserve : victim.inventory.primary.maxAmmo;
      this.spawnDroppedWeapon(victim.inventory.primary, mag, res, victimPos);
    } else if (victim.inventory.secondary) {
      const mag = victim.currentAmmo.secondary > 0 ? victim.currentAmmo.secondary : victim.inventory.secondary.magazineSize;
      const res = victim.currentAmmo.secondaryReserve > 0 ? victim.currentAmmo.secondaryReserve : victim.inventory.secondary.maxAmmo;
      this.spawnDroppedWeapon(victim.inventory.secondary, mag, res, victimPos);
    }

    if (mesh) {
      if (victim.isLocalPlayer && !this.isThirdPerson) {
        mesh.visible = false;
      } else {
        mesh.visible = true;
      }
      // Articulate anatomical skeletal collapse using exact proceduralModels joint names
      const head = mesh.getObjectByName('head');
      if (head) head.rotation.set(isHeadshot ? -0.75 : 0.65, 0.35, 0.25);

      const torso = mesh.getObjectByName('torso');
      if (torso) torso.rotation.set(0.28, (Math.random() - 0.5) * 0.4, 0.18);

      const lArm = mesh.getObjectByName('leftArmGroup');
      if (lArm) lArm.rotation.set(-0.45, 0.2, -1.15);

      const rArm = mesh.getObjectByName('rightArmGroup');
      if (rArm) rArm.rotation.set(0.55, -0.2, 1.05);

      const lLeg = mesh.getObjectByName('leftLeg');
      if (lLeg) lLeg.rotation.set(-0.55, 0.18, -0.28);

      const rLeg = mesh.getObjectByName('rightLeg');
      if (rLeg) rLeg.rotation.set(0.5, -0.18, 0.32);

      const lKnee = mesh.getObjectByName('leftKneeGroup');
      if (lKnee) lKnee.rotation.set(0.95, 0, 0);

      const rKnee = mesh.getObjectByName('rightKneeGroup');
      if (rKnee) rKnee.rotation.set(0.75, 0, 0);

      // Natural organic dark-crimson blood stain (matte-damp, no glossy plastic glare)
      const bloodCanvas = document.createElement('canvas');
      bloodCanvas.width = 128;
      bloodCanvas.height = 128;
      const bctx = bloodCanvas.getContext('2d')!;
      bctx.clearRect(0, 0, 128, 128);
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
        const dist = 6 + Math.random() * 18;
        const r = 14 + Math.random() * 16;
        const cx = 64 + Math.cos(ang) * dist;
        const cy = 64 + Math.sin(ang) * dist;
        const g = bctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
        g.addColorStop(0, 'rgba(72, 6, 6, 0.92)');
        g.addColorStop(0.65, 'rgba(92, 9, 9, 0.78)');
        g.addColorStop(1, 'rgba(55, 5, 5, 0)');
        bctx.fillStyle = g;
        bctx.beginPath();
        bctx.arc(cx, cy, r, 0, Math.PI * 2);
        bctx.fill();
      }
      const bloodTex = new THREE.CanvasTexture(bloodCanvas);
      bloodTex.colorSpace = THREE.SRGBColorSpace;
      const bloodGeo = new THREE.CircleGeometry(0.68, 24);
      bloodGeo.rotateX(-Math.PI / 2);
      const bloodMat = new THREE.MeshStandardMaterial({
        map: bloodTex,
        transparent: true,
        opacity: 0.92,
        roughness: 0.62,
        metalness: 0.02,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const bloodDecal = new THREE.Mesh(bloodGeo, bloodMat);
      bloodDecal.position.set(victimPos.x, victimPos.y + 0.02, victimPos.z);
      bloodDecal.scale.set(0.2, 1, 0.2);
      this.scene.add(bloodDecal);
      this.spawnedBloodDecals.push(bloodDecal);

      this.activeRagdolls.push({
        mesh,
        velocity,
        rotVel,
        age: 0,
        landed: false,
        bloodDecal,
      });
    }

    sound.playBodyThud();
  }

  // --- Weapon Management ---
  public getActiveWeapon(): WeaponDef | null {
    if (this.player.activeSlot === 'primary') return this.player.inventory.primary;
    if (this.player.activeSlot === 'secondary') return this.player.inventory.secondary;
    return null;
  }

  public switchActiveSlot(slot: ActiveSlot) {
    if (slot === 'primary' && !this.player.inventory.primary) return;
    this.player.activeSlot = slot;
    if (slot === 'primary' && this.player.inventory.primary) {
      this.updateViewmodelGun(this.player.inventory.primary.id);
    } else if (slot === 'secondary') {
      this.updateViewmodelGun(this.player.inventory.secondary.id);
    } else if (slot === 'knife') {
      this.updateViewmodelGun('knife');
    } else if (slot === 'grenade') {
      this.updateViewmodelGun(this.activeGrenadeType);
    }

    if (this.isScopeZoomed) {
      this.isScopeZoomed = false;
      this.camera.fov = 75;
      this.camera.updateProjectionMatrix();
      this.fpsGunGroup.visible = !this.isThirdPerson && !this.isDriving;
    }

    this.callbacks.onPlayerStateChange({ ...this.player });
  }

  public buyWeapon(weapon: WeaponDef) {
    if (this.player.money < weapon.price) return false;

    this.player.money -= weapon.price;
    sound.playBuy();

    if (weapon.category === 'pistols') {
      this.player.inventory.secondary = weapon;
      this.player.currentAmmo.secondary = weapon.magazineSize;
      this.player.currentAmmo.secondaryReserve = weapon.maxAmmo;
      if (this.player.activeSlot === 'secondary') {
        this.updateViewmodelGun(weapon.id);
      }
    } else {
      // Primary weapon
      this.player.inventory.primary = weapon;
      this.player.currentAmmo.primary = weapon.magazineSize;
      this.player.currentAmmo.primaryReserve = weapon.maxAmmo;
      this.switchActiveSlot('primary');
    }

    this.callbacks.onPlayerStateChange({ ...this.player });
    return true;
  }

  public buyEquipment(itemId: string) {
    if (itemId === 'kevlar' && this.player.money >= 650) {
      this.player.money -= 650;
      this.player.armor = 100;
      sound.playBuy();
    } else if (itemId === 'helmet' && this.player.money >= 1000) {
      this.player.money -= 1000;
      this.player.armor = 100;
      this.player.inventory.hasHelmet = true;
      sound.playBuy();
    } else if (itemId === 'he_grenade' && this.player.money >= 300) {
      this.player.money -= 300;
      this.player.inventory.grenades.he++;
      sound.playBuy();
    } else if (itemId === 'molotov' && this.player.money >= 400) {
      this.player.money -= 400;
      this.player.inventory.grenades.molotov++;
      sound.playBuy();
    } else if (itemId === 'smoke_grenade' && this.player.money >= 300) {
      this.player.money -= 300;
      this.player.inventory.grenades.smoke++;
      sound.playBuy();
    } else if (itemId === 'flash_grenade' && this.player.money >= 200) {
      this.player.money -= 200;
      this.player.inventory.grenades.flash++;
      sound.playBuy();
    } else if (itemId === 'ammo_pack' && this.player.money >= 150) {
      this.player.money -= 150;
      if (this.player.inventory.primary) {
        this.player.currentAmmo.primaryReserve = this.player.inventory.primary.maxAmmo;
      }
      this.player.currentAmmo.secondaryReserve = this.player.inventory.secondary.maxAmmo;
      sound.playBuy();
    }
    this.callbacks.onPlayerStateChange({ ...this.player });
  }

  public equipGrenadeType(type: 'he' | 'molotov' | 'smoke' | 'flash') {
    this.activeGrenadeType = type;
    this.switchActiveSlot('grenade');
    this.updateViewmodelGun(type);
    this.callbacks.onPlayerStateChange({ ...this.player });
  }

  public reloadPlayerWeapon() {
    const slot = this.player.activeSlot === 'primary' ? 'primary' : 'secondary';
    const wep = this.getActiveWeapon();
    if (!wep) return;

    const currentMag = this.player.currentAmmo[slot];
    const reserve = slot === 'primary' ? this.player.currentAmmo.primaryReserve : this.player.currentAmmo.secondaryReserve;

    if (currentMag >= wep.magazineSize || reserve <= 0) return;

    this.player.isReloading = true;
    this.player.reloadTimer = wep.reloadTime;
    sound.playReload();

    // Trigger visual reload rotation
    this.recoilRotation.x = 0.4;
    this.recoilOffset.y = -0.08;

    this.callbacks.onPlayerStateChange({ ...this.player });
  }

  // --- Shooting & Hit Registration ---
  public cycleGrenade() {
    const types: ('he' | 'molotov' | 'smoke' | 'flash')[] = ['he', 'molotov', 'smoke', 'flash'];
    const currentIdx = types.indexOf(this.activeGrenadeType);
    const nextType = types[(currentIdx + 1) % types.length];
    this.activeGrenadeType = nextType;
    if (this.player.activeSlot === 'grenade') {
      this.updateViewmodelGun(nextType);
    }
    this.callbacks.onPlayerStateChange({ ...this.player });
  }

  public throwActiveGrenade() {
    const inv = this.player.inventory.grenades;
    let type = this.activeGrenadeType;
    if (inv[type] <= 0) {
      // Find an available grenade
      const types: ('he' | 'molotov' | 'smoke' | 'flash')[] = ['he', 'molotov', 'smoke', 'flash'];
      const available = types.find((t) => inv[t] > 0);
      if (!available) {
        this.switchActiveSlot(this.player.inventory.primary ? 'primary' : 'secondary');
        return;
      }
      type = available;
      this.activeGrenadeType = type;
    }

    inv[type]--;

    // Create 3D thrown projectile
    const mesh = createProceduralWeaponModel(type);
    mesh.scale.set(0.65, 0.65, 0.65);
    this.scene.add(mesh);

    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const originBase = this.isThirdPerson
      ? new THREE.Vector3(
          this.player.position[0],
          this.player.position[1] + (this.isCrouching ? 1.05 : 1.55),
          this.player.position[2],
        )
      : this.camera.position;
    const spawnPos = new THREE.Vector3().copy(originBase).addScaledVector(dir, 0.55);
    mesh.position.copy(spawnPos);

    const initialVel = new THREE.Vector3().copy(dir).multiplyScalar(17);
    initialVel.y += 3.8;

    this.thrownGrenades.push({
      mesh,
      type,
      pos: spawnPos,
      vel: initialVel,
      timer: type === 'molotov' ? 4.0 : 2.4,
    });

    this.shootCooldown = 0.55;
    sound.playFootstep('concrete');

    this.recoilOffset.z = 0.08;
    this.recoilRotation.x = -0.15;

    // Cycle to next remaining grenade or return to gun
    const anyLeft = (['he', 'molotov', 'smoke', 'flash'] as const).find((t) => inv[t] > 0);
    if (anyLeft) {
      this.activeGrenadeType = anyLeft;
      this.updateViewmodelGun(anyLeft);
    } else {
      setTimeout(() => {
        this.switchActiveSlot(this.player.inventory.primary ? 'primary' : 'secondary');
      }, 250);
    }

    this.callbacks.onPlayerStateChange({ ...this.player });
  }

  private handleKnifeSlash() {
    this.shootCooldown = 0.36;
    this.equipTimer = 0;
    this.inspectTimer = 0;
    this.knifeSlashTimer = this.knifeSlashDuration;
    this.knifeSlashToggle *= -1;
    sound.playKnifeSlash();

    // Crisp CS2 slash impulse
    this.recoilOffset.z = -0.045;
    this.recoilOffset.x = this.knifeSlashToggle * -0.065;
    this.recoilRotation.x = 0.14;

    const origin = _scratchVec1.set(
      this.player.position[0],
      this.player.position[1] + (this.isCrouching ? 1.0 : 1.55),
      this.player.position[2],
    );
    const dir = _scratchVec2.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    _scratchRay.set(origin, dir);

    let hitVictim: CombatantState | null = null;
    let closestDist = 2.4;

    for (const combatant of this.combatants) {
      if (!combatant.isAlive || combatant.team === this.player.team) continue;

      const bodyCenter = _scratchVec1.set(
        combatant.position[0],
        combatant.position[1] + 0.9,
        combatant.position[2],
      );
      _targetBox.set(
        new THREE.Vector3(bodyCenter.x - 0.45, bodyCenter.y - 0.8, bodyCenter.z - 0.45),
        new THREE.Vector3(bodyCenter.x + 0.45, bodyCenter.y + 0.8, bodyCenter.z + 0.45),
      );
      if (_scratchRay.intersectBox(_targetBox, _intersectPt)) {
        const d = _intersectPt.distanceTo(origin);
        if (d < closestDist) {
          closestDist = d;
          hitVictim = combatant;
        }
      }
    }

    if (hitVictim) {
      this.shotsFired++;
      this.shotsHit++;
      sound.playKnifeHit();
      this.callbacks.onHitmarker(false);
      this.spawnBloodImpact(_intersectPt);
      // Backstab detection
      const diffYaw = Math.abs(this.cameraYaw - hitVictim.rotationY);
      const isBackstab = diffYaw < 0.9 || diffYaw > Math.PI * 2 - 0.9;
      const damage = isBackstab ? 105 : 60;
      const meleeName =
        this.knifeType === 'butterfly'
          ? 'Kelebek Bıçağı'
          : this.knifeType === 'axe'
          ? 'Taktik Balta'
          : this.knifeType === 'bayonet'
          ? 'M9 Süngü'
          : 'Karambit';
      this.applyDamage(hitVictim, damage, this.player, meleeName, isBackstab);
    }
  }

  private spawnShellCasing() {
    const geo = new THREE.CylinderGeometry(0.007, 0.007, 0.024, 8);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      metalness: 0.95,
      roughness: 0.15,
    });
    const casing = new THREE.Mesh(geo, mat);

    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);

    const originBase = this.isThirdPerson
      ? new THREE.Vector3(
          this.player.position[0],
          this.player.position[1] + (this.isCrouching ? 0.95 : 1.38),
          this.player.position[2],
        )
      : this.camera.position;

    const spawnPos = new THREE.Vector3()
      .copy(originBase)
      .addScaledVector(dir, 0.35)
      .addScaledVector(right, 0.16)
      .addScaledVector(up, this.isThirdPerson ? 0 : -0.12);

    casing.position.copy(spawnPos);
    this.scene.add(casing);

    const vel = new THREE.Vector3()
      .copy(right).multiplyScalar(2.4 + Math.random() * 0.8)
      .addScaledVector(up, 1.6 + Math.random() * 0.6)
      .addScaledVector(dir, -0.3 + (Math.random() - 0.5) * 0.3);

    const rotVel = new THREE.Vector3(
      (Math.random() - 0.5) * 18,
      (Math.random() - 0.5) * 18,
      (Math.random() - 0.5) * 18,
    );

    this.ejectedCasings.push({ mesh: casing, vel, rotVel, life: 2.2 });
  }

  private spawnBarrelSmoke() {
    const smokeGeo = new THREE.SphereGeometry(0.04, 6, 6);
    const smokeMat = new THREE.MeshBasicMaterial({
      color: 0xd1d5db,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const smoke = new THREE.Mesh(smokeGeo, smokeMat);
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const muzzleBase = this.isThirdPerson
      ? new THREE.Vector3(
          this.player.position[0],
          this.player.position[1] + (this.isCrouching ? 0.98 : 1.4),
          this.player.position[2],
        )
      : this.camera.position;
    smoke.position.copy(muzzleBase).addScaledVector(dir, 0.72);
    this.particlesGroup.add(smoke);

    const sVel = new THREE.Vector3(
      (Math.random() - 0.5) * 0.12,
      0.35 + Math.random() * 0.25,
      (Math.random() - 0.5) * 0.12,
    );
    this.smokePuffs.push({ mesh: smoke, vel: sVel, life: 0.4 });
  }

  private spawnImpactSparksAndDust(pos: THREE.Vector3, inDir: THREE.Vector3) {
    const dustGeo = new THREE.SphereGeometry(0.12, 8, 8);
    const dustMat = new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    });
    const dust = new THREE.Mesh(dustGeo, dustMat);
    dust.position.copy(pos);
    this.particlesGroup.add(dust);

    const sparkGeo = new THREE.BoxGeometry(0.02, 0.02, 0.02);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });
    for (let i = 0; i < 4; i++) {
      const spark = new THREE.Mesh(sparkGeo, sparkMat);
      spark.position.copy(pos);
      this.particlesGroup.add(spark);

      const sVel = new THREE.Vector3(
        -inDir.x * 2.5 + (Math.random() - 0.5) * 3,
        Math.random() * 3,
        -inDir.z * 2.5 + (Math.random() - 0.5) * 3,
      );
      this.sparkParticles.push({ mesh: spark, vel: sVel, life: 0.25 });
    }

    const startTime = performance.now();
    const animateDust = () => {
      const elapsed = (performance.now() - startTime) / 1000;
      if (elapsed > 0.4) {
        this.particlesGroup.remove(dust);
      } else {
        const s = 1 + elapsed * 3.5;
        dust.scale.set(s, s, s);
        dustMat.opacity = Math.max(0, 0.7 * (1 - elapsed / 0.4));
        requestAnimationFrame(animateDust);
      }
    };
    animateDust();
  }

  private spawnBloodImpact(pos: THREE.Vector3) {
    const bloodGeo = new THREE.SphereGeometry(0.1, 6, 6);
    const bloodMat = new THREE.MeshBasicMaterial({
      color: 0x991b1b,
      transparent: true,
      opacity: 0.85,
    });
    const blood = new THREE.Mesh(bloodGeo, bloodMat);
    blood.position.copy(pos);
    this.particlesGroup.add(blood);
    setTimeout(() => this.particlesGroup.remove(blood), 180);
  }

  private handlePlayerShoot() {
    if (!this.player.isAlive || this.player.isReloading || this.shootCooldown > 0) return;

    this.inspectTimer = 0;

    if (this.player.activeSlot === 'knife') {
      this.handleKnifeSlash();
      return;
    }

    if (this.player.activeSlot === 'grenade') {
      this.throwActiveGrenade();
      return;
    }

    const wep = this.getActiveWeapon();
    if (!wep) return;

    const slot = this.player.activeSlot === 'primary' ? 'primary' : 'secondary';
    if (this.player.currentAmmo[slot] <= 0) {
      sound.playEmptyClick();
      this.reloadPlayerWeapon();
      return;
    }

    // Deduct ammo & record shot fired
    this.player.currentAmmo[slot]--;
    this.shotsFired++;
    this.shootCooldown = 1 / wep.fireRate;
    this.player.isShooting = true;

    // Play procedural gunshot sound
    sound.playGunshot(wep.id, true);

    // Visual recoil kick - crouching significantly steadies the weapon
    const crouchFactor = this.isCrouching ? 0.55 : 1.0;
    this.recoilOffset.z = (wep.id === 'awp' ? 0.07 : 0.025) * crouchFactor;
    this.recoilRotation.x = (wep.id === 'awp' ? 0.08 : 0.032) * crouchFactor;
    this.cameraPitch += wep.recoil * 0.16 * crouchFactor;

    // Enhanced Muzzle Flash & Shell Ejection & Smoke
    this.muzzleFlashLight.intensity = 5.0;
    (this.muzzleFlashMesh.material as THREE.MeshBasicMaterial).opacity = 1.0;
    this.muzzleFlashMesh.rotation.z = Math.random() * Math.PI;

    this.spawnShellCasing();
    this.spawnBarrelSmoke();

    // Raycast bullet from camera center
    this.performBulletRaycast(wep, true);
    this.alertBotsOfGunfire(this.player.position, this.player.team);

    this.callbacks.onPlayerStateChange({ ...this.player });
  }

  private performBulletRaycast(weapon: WeaponDef, _isPlayer: boolean) {
    const camDir = _scratchVec2.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();

    if (this.isThirdPerson) {
      // In 3rd-person, trace from camera through center crosshair to find true world aim target,
      // then originate the actual bullet ray from player's eye/weapon height to prevent shooting behind walls!
      const playerEyeY = this.player.position[1] + (this.isCrouching ? 1.02 : 1.52);
      _rayOrigin.set(this.player.position[0], playerEyeY, this.player.position[2]);

      _scratchRay.set(this.camera.position, camDir);
      let aimDist = weapon.range;
      const minForwardDist = this.thirdPersonCamDist + 0.35;

      for (const c of this.mapData.colliders) {
        if (c.isLadder || c.maxY <= 0.25) continue;
        _targetBox.min.set(c.minX, c.minY, c.minZ);
        _targetBox.max.set(c.maxX, c.maxY, c.maxZ);
        if (_scratchRay.intersectBox(_targetBox, _intersectPt)) {
          const d = _intersectPt.distanceTo(this.camera.position);
          if (d > minForwardDist && d < aimDist) {
            aimDist = d;
          }
        }
      }
      for (const combatant of this.combatants) {
        if (!combatant.isAlive || combatant.team === this.player.team) continue;
        _targetBox.min.set(combatant.position[0] - 0.35, combatant.position[1], combatant.position[2] - 0.35);
        _targetBox.max.set(combatant.position[0] + 0.35, combatant.position[1] + 1.72, combatant.position[2] + 0.35);
        if (_scratchRay.intersectBox(_targetBox, _intersectPt)) {
          const d = _intersectPt.distanceTo(this.camera.position);
          if (d > minForwardDist && d < aimDist) {
            aimDist = d;
          }
        }
      }

      const aimPt = _scratchVec1.copy(this.camera.position).addScaledVector(camDir, aimDist);
      _rayDir.copy(aimPt).sub(_rayOrigin);
      if (_rayDir.lengthSq() > 0.25) {
        _rayDir.normalize();
      } else {
        _rayDir.copy(camDir);
      }
    } else {
      _rayOrigin.copy(this.camera.position);
      _rayDir.copy(camDir);
    }

    // Tighter skilled marksman bullet spread (crouching provides laser precision)
    const speed = this.velocity.length();
    const spreadMult = this.isCrouching ? 0.45 : 1.0;
    if (speed > 1.5 && !this.isScopeZoomed) {
      _rayDir.x += (Math.random() - 0.5) * 0.015 * spreadMult;
      _rayDir.y += (Math.random() - 0.5) * 0.015 * spreadMult;
      _rayDir.normalize();
    }

    _scratchRay.set(_rayOrigin, _rayDir);

    // 1. Check solid map colliders FIRST to prevent shooting through walls (no wallbangs)
    let closestDist = weapon.range;
    let hitWall = false;

    for (const c of this.mapData.colliders) {
      if (c.isLadder || c.maxY <= 0.25) continue;
      _targetBox.min.set(c.minX, c.minY, c.minZ);
      _targetBox.max.set(c.maxX, c.maxY, c.maxZ);

      if (_targetBox.containsPoint(_rayOrigin)) {
        closestDist = 0.05;
        hitWall = true;
        _wallHitPt.copy(_rayOrigin);
        break;
      }

      if (_scratchRay.intersectBox(_targetBox, _intersectPt)) {
        const d = _intersectPt.distanceTo(_rayOrigin);
        if (d < closestDist) {
          closestDist = d;
          hitWall = true;
          _wallHitPt.copy(_intersectPt);
        }
      }
    }

    // 2. Test hit against opposing combatants strictly closer than the first wall
    let hitVictim: CombatantState | null = null;
    let isHeadshot = false;
    const hitPoint = new THREE.Vector3();

    for (const combatant of this.combatants) {
      if (!combatant.isAlive || combatant.team === this.player.team) continue;

      const isVictimCrouching = !!combatant.isCrouching;
      const headY = isVictimCrouching ? 0.95 : 1.52;
      const bodyY = isVictimCrouching ? 0.52 : 0.85;

      // Check Head Hitbox (radius 0.22)
      _headCenter.set(combatant.position[0], combatant.position[1] + headY, combatant.position[2]);
      _boxMin.copy(_headCenter).subScalar(0.22);
      _boxMax.copy(_headCenter).addScalar(0.22);
      _targetBox.set(_boxMin, _boxMax);

      if (_scratchRay.intersectBox(_targetBox, _intersectPt)) {
        const d = _intersectPt.distanceTo(_rayOrigin);
        if (d < closestDist && hasLineOfSight(_rayOrigin, _intersectPt, this.mapData.colliders)) {
          closestDist = d;
          hitVictim = combatant;
          isHeadshot = true;
          hitPoint.copy(_intersectPt);
        }
      }

      // Check Body Hitbox
      _bodyCenter.set(combatant.position[0], combatant.position[1] + bodyY, combatant.position[2]);
      const halfH = isVictimCrouching ? 0.38 : 0.6;
      _boxMin.set(_bodyCenter.x - 0.35, _bodyCenter.y - halfH, _bodyCenter.z - 0.35);
      _boxMax.set(_bodyCenter.x + 0.35, _bodyCenter.y + halfH, _bodyCenter.z + 0.35);
      _targetBox.set(_boxMin, _boxMax);

      if (_scratchRay.intersectBox(_targetBox, _intersectPt)) {
        const d = _intersectPt.distanceTo(_rayOrigin);
        if (d < closestDist && hasLineOfSight(_rayOrigin, _intersectPt, this.mapData.colliders)) {
          closestDist = d;
          hitVictim = combatant;
          isHeadshot = false;
          hitPoint.copy(_intersectPt);
        }
      }
    }

    // Spawn tracer visual line
    this.createTracer(_rayOrigin, _rayDir, closestDist);

    // Apply Damage if unobstructed enemy hit, otherwise render wall impact sparks
    if (hitVictim) {
      this.shotsHit++;
      const baseDmg = weapon.damage;
      const finalDmg = isHeadshot ? baseDmg * weapon.headshotMultiplier : baseDmg;

      sound.playHitmark(isHeadshot);
      this.callbacks.onHitmarker(isHeadshot);
      this.spawnBloodImpact(hitPoint);
      this.spawnBloodSpray(hitPoint, _rayDir, isHeadshot ? 10 : 5, isHeadshot);

      this.applyDamage(hitVictim, finalDmg, this.player, weapon.name, isHeadshot);
    } else if (hitWall) {
      this.spawnImpactSparksAndDust(_wallHitPt, _rayDir);
    }
  }

  public applyDamage(
    victim: CombatantState,
    damage: number,
    attacker: CombatantState,
    weaponName: string,
    isHeadshot: boolean,
  ) {
    if (!victim.isAlive) return;

    // Armor absorption calculation
    let effectiveDmg = damage;
    if (victim.armor > 0) {
      const absorbed = Math.min(victim.armor, damage * 0.45);
      victim.armor -= absorbed;
      effectiveDmg = damage * 0.55;
    }

    victim.health -= Math.round(effectiveDmg);

    // Alert victim bot so it turns toward the threat like a human player
    if (victim.isBot) {
      const botCtrl = this.botControllers.find((b) => b.id === victim.id);
      if (botCtrl) {
        botCtrl.alertTimer = 4.0;
        if (!botCtrl.alertPos) botCtrl.alertPos = new THREE.Vector3();
        botCtrl.alertPos.set(attacker.position[0], attacker.position[1], attacker.position[2]);
      }
    }

    if (victim.isLocalPlayer) {
      sound.playHitmark(false);
      const angle = Math.atan2(
        attacker.position[0] - victim.position[0],
        attacker.position[2] - victim.position[2],
      );
      this.callbacks.onDamageTaken(effectiveDmg, angle);
    }

    if (victim.health <= 0) {
      victim.health = 0;
      victim.isAlive = false;
      victim.deaths++;

      attacker.kills++;
      attacker.score += 100;
      attacker.money += weaponName.includes('Shotgun') ? 900 : 300;

      // Scavenge tactical ammo from eliminated enemy
      if (attacker.inventory.primary) {
        attacker.currentAmmo.primaryReserve = Math.min(
          attacker.inventory.primary.maxAmmo,
          attacker.currentAmmo.primaryReserve + 30,
        );
      }
      attacker.currentAmmo.secondaryReserve = Math.min(
        attacker.inventory.secondary.maxAmmo,
        attacker.currentAmmo.secondaryReserve + 15,
      );

      // Local player casualty handling
      if (victim.isLocalPlayer) {
        if (this.isDriving) {
          this.isDriving = false;
          this.activeVehicle = null;
          sound.updateVehicleEngine(0, false);
        }
        this.fpsGunGroup.visible = false;
        this.isScopeZoomed = false;
        this.camera.fov = 75;
        this.camera.updateProjectionMatrix();
        this.callbacks.onPlayerDeathInfo?.({
          killerName: attacker.name,
          weaponName,
          isHeadshot,
        });
      }

      // Realistic skeletal ragdoll collapse with glossy blood pool & dropped weapon
      this.triggerRagdollDeath(victim, attacker, weaponName, isHeadshot);

      const killEvent: KillEvent = {
        id: `kill_${Date.now()}_${Math.random()}`,
        killerName: attacker.name,
        killerTeam: attacker.team,
        victimName: victim.name,
        victimTeam: victim.team,
        weaponName,
        isHeadshot,
        timestamp: Date.now(),
      };

      this.callbacks.onKillEvent(killEvent);
      this.checkRoundEnd();
    }

    this.callbacks.onPlayerStateChange({ ...this.player });
  }

  private createTracer(origin: THREE.Vector3, dir: THREE.Vector3, dist: number) {
    const end = _scratchVec1.copy(origin).addScaledVector(dir, dist);
    const geo = new THREE.BufferGeometry().setFromPoints([origin, end]);
    const mat = new THREE.LineBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.8,
    });
    const line = new THREE.Line(geo, mat);
    this.particlesGroup.add(line);
    this.tracers.push({ mesh: line, life: 0.06 });
  }

  // --- Round & Match Lifecycle ---
  public startRound() {
    this.matchScore.roundPhase = 'buy';
    this.matchScore.roundTimeRemaining = 4;
    this.survivalTime = 0;
    if (
      this.matchScore.currentRound === 1 &&
      this.matchScore.blueRoundsWon === 0 &&
      this.matchScore.redRoundsWon === 0
    ) {
      this.shotsFired = 0;
      this.shotsHit = 0;
    }

    // Reset vehicle driving state
    if (this.isDriving) {
      this.isDriving = false;
      this.activeVehicle = null;
      sound.updateVehicleEngine(0, false);
    }

    // Reset vehicles back to 3-per-spawn lineup
    this.mapData.vehicles.forEach(resetVehicleToSpawn);

    // Clean up ragdoll decals, droplets & dropped weapons
    this.spawnedBloodDecals.forEach((decal) => this.scene.remove(decal));
    this.spawnedBloodDecals = [];
    this.bloodDroplets.forEach((d) => this.particlesGroup.remove(d.mesh));
    this.bloodDroplets = [];
    this.droppedWeapons.forEach((dw) => {
      this.scene.remove(dw.mesh);
      this.scene.remove(dw.ringMesh);
    });
    this.droppedWeapons = [];
    this.lastNearbyWeaponId = null;
    this.callbacks.onNearbyWeaponChange?.(null);
    this.callbacks.onPlayerDeathInfo?.(null);
    this.activeRagdolls = [];
    this.camera.rotation.z = 0;
    this.fpsGunGroup.visible = !this.isThirdPerson;

    // Reset player position & hp
    const spawns = this.player.team === 'blue' ? this.mapData.blueSpawns : this.mapData.redSpawns;
    const startPos = spawns[0] || [0, 0, 25];
    this.player.isAlive = true;
    this.player.health = 100;
    this.player.isReloading = false;
    this.player.reloadTimer = 0;
    this.player.position = [startPos[0], startPos[1], startPos[2]];
    this.cameraYaw = this.player.team === 'blue' ? Math.PI : 0;
    this.cameraPitch = 0;
    this.camera.position.set(startPos[0], startPos[1] + 1.65, startPos[2]);

    if (this.playerMesh) {
      this.playerMesh.visible = this.isThirdPerson;
      this.playerMesh.position.set(startPos[0], startPos[1], startPos[2]);
      this.playerMesh.rotation.set(0, this.cameraYaw + Math.PI, 0);
      const torso = this.playerMesh.getObjectByName('torso');
      if (torso) {
        torso.position.y = 0;
        torso.rotation.set(0, 0, 0);
      }
      const head = this.playerMesh.getObjectByName('head');
      if (head) head.rotation.set(0, 0, 0);
      const lArm = this.playerMesh.getObjectByName('leftArmGroup');
      if (lArm) lArm.rotation.set(0, 0, 0);
      const rArm = this.playerMesh.getObjectByName('rightArmGroup');
      if (rArm) rArm.rotation.set(0, 0, 0);
      const lLeg = this.playerMesh.getObjectByName('leftLeg');
      if (lLeg) lLeg.rotation.set(0, 0, 0);
      const rLeg = this.playerMesh.getObjectByName('rightLeg');
      if (rLeg) rLeg.rotation.set(0, 0, 0);
      const lKnee = this.playerMesh.getObjectByName('leftKneeGroup');
      if (lKnee) lKnee.rotation.set(0, 0, 0);
      const rKnee = this.playerMesh.getObjectByName('rightKneeGroup');
      if (rKnee) rKnee.rotation.set(0, 0, 0);
    }

    // Reset combatants with independent team spawn indexing & tactical lane spread
    let blueIdx = this.player.team === 'blue' ? 1 : 0;
    let redIdx = this.player.team === 'red' ? 1 : 0;
    let blueBotOrder = 0;
    let redBotOrder = 0;
    const laneCount = Math.max(1, this.mapData.lanes?.length || 1);

    this.botControllers.forEach((bot) => {
      const isBlue = bot.state.team === 'blue';
      const bSpawns = isBlue ? this.mapData.blueSpawns : this.mapData.redSpawns;
      const slotIdx = isBlue ? blueIdx++ : redIdx++;
      const orderIdx = isBlue ? blueBotOrder++ : redBotOrder++;
      const bPos = bSpawns[slotIdx % bSpawns.length] || [0, 0, 0];
      bot.state.isAlive = true;
      bot.state.health = 100;
      bot.state.position = [bPos[0], bPos[1], bPos[2]];
      bot.state.rotationY = isBlue ? Math.PI : 0;
      bot.mesh.position.set(bPos[0], bPos[1], bPos[2]);
      bot.mesh.rotation.set(0, isBlue ? Math.PI : 0, 0);

      // Reset anatomical skeletal joint angles
      const torso = bot.mesh.getObjectByName('torso');
      if (torso) {
        torso.position.y = 0;
        torso.rotation.set(0, 0, 0);
      }
      const head = bot.mesh.getObjectByName('head');
      if (head) head.rotation.set(0, 0, 0);
      const lArm = bot.mesh.getObjectByName('leftArmGroup');
      if (lArm) lArm.rotation.set(0, 0, 0);
      const rArm = bot.mesh.getObjectByName('rightArmGroup');
      if (rArm) rArm.rotation.set(0, 0, 0);
      const lLeg = bot.mesh.getObjectByName('leftLeg');
      if (lLeg) lLeg.rotation.set(0, 0, 0);
      const rLeg = bot.mesh.getObjectByName('rightLeg');
      if (rLeg) rLeg.rotation.set(0, 0, 0);
      const lKnee = bot.mesh.getObjectByName('leftKneeGroup');
      if (lKnee) lKnee.rotation.set(0, 0, 0);
      const rKnee = bot.mesh.getObjectByName('rightKneeGroup');
      if (rKnee) rKnee.rotation.set(0, 0, 0);

      // Distribute squad across map lanes each round
      const laneOffset = (this.matchScore.currentRound + orderIdx) % laneCount;
      const laneLen = this.mapData.lanes?.[laneOffset]?.length || 1;
      bot.laneIndex = laneOffset;
      bot.laneDir = isBlue ? 1 : -1;
      bot.laneStep = isBlue ? 0 : Math.max(0, laneLen - 1);
      bot.role = bot.state.team === this.player.team && orderIdx < 2 ? 'escort' : 'assault';
      bot.escortSide = orderIdx % 2 === 0 ? 1 : -1;

      bot.seenEnemy = false;
      bot.targetId = null;
      bot.reactionTimer = 0.25 + Math.random() * 0.22;
      bot.alertTimer = 0;
      bot.pauseTimer = 0;
      bot.stuckTimer = 0;
      bot.lastCheckPos = undefined;
      bot.lastCheckTime = undefined;

      // Bot buys weapon & updates visible 3D weapon
      botBuyDecision(bot.state);
      this.syncBotWeaponMesh(bot);
    });

    sound.playRoundStart();
    this.callbacks.onMatchScoreChange({ ...this.matchScore });
    this.callbacks.onPlayerStateChange({ ...this.player });
  }

  private checkRoundEnd() {
    if (this.matchScore.roundPhase === 'round_end' || this.matchScore.roundPhase === 'match_end') return;

    const blueAlive = this.combatants.filter((c) => c.team === 'blue' && c.isAlive).length;
    const redAlive = this.combatants.filter((c) => c.team === 'red' && c.isAlive).length;

    if (blueAlive === 0 || redAlive === 0) {
      const winningTeam: TeamId = blueAlive > 0 ? 'blue' : 'red';
      this.matchScore.roundPhase = 'round_end';
      this.matchScore.winningTeam = winningTeam;

      if (winningTeam === 'blue') this.matchScore.blueRoundsWon++;
      else this.matchScore.redRoundsWon++;

      const playerWon = this.player.team === winningTeam;
      sound.playRoundWin(playerWon);

      // Award round bonuses
      this.combatants.forEach((c) => {
        if (c.team === winningTeam) c.money += 3250;
        else c.money += 1400;
      });

      this.callbacks.onMatchScoreChange({ ...this.matchScore });

      // Next round after 4 seconds
      setTimeout(() => {
        if (this.matchScore.blueRoundsWon >= 7 || this.matchScore.redRoundsWon >= 7) {
          this.matchScore.roundPhase = 'match_end';
          this.callbacks.onMatchScoreChange({ ...this.matchScore });
        } else {
          this.matchScore.currentRound++;
          this.startRound();
        }
      }, 4000);
    }
  }

  // --- 60fps Game Loop & Kinematics ---
  public start() {
    this.isRunning = true;
    this.lastTime = performance.now();
    this.callbacks.onCameraModeChange?.(this.isThirdPerson);
    this.tick();
  }

  public stop() {
    this.isRunning = false;
    cancelAnimationFrame(this.animationFrameId);
  }

  private tick = () => {
    if (!this.isRunning) return;

    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.05); // clamped delta
    this.lastTime = now;

    // Update Round Timer & Player Current Survival Time
    if (this.matchScore.roundPhase === 'buy' || this.matchScore.roundPhase === 'live') {
      if (this.player.isAlive) {
        this.survivalTime += dt;
      }
      this.matchScore.roundTimeRemaining -= dt;
      if (this.matchScore.roundPhase === 'buy' && this.matchScore.roundTimeRemaining <= 0) {
        this.matchScore.roundPhase = 'live';
        this.matchScore.roundTimeRemaining = 105;
        if (this.buyMenuOpen) {
          this.buyMenuOpen = false;
          this.callbacks.onBuyMenuToggle(false);
        }
      } else if (this.matchScore.roundPhase === 'live' && this.matchScore.roundTimeRemaining <= 0) {
        this.checkRoundEnd();
      }
      this.callbacks.onMatchScoreChange({ ...this.matchScore });
    }

    // Update Player Movement & Collision
    this.updatePlayerMovement(dt);

    // Update Viewmodel Springs & Sway
    this.updateViewmodel(dt);

    // Update Bots AI & Combat
    this.updateBots(dt);

    // Update Tracers & Particles
    this.updateParticles(dt);

    // Update Active Ragdoll Collapses
    for (let i = this.activeRagdolls.length - 1; i >= 0; i--) {
      const rag = this.activeRagdolls[i];
      rag.age += dt;

      // Gravity pulls body down
      rag.velocity.y -= 19 * dt;

      rag.mesh.position.x += rag.velocity.x * dt;
      rag.mesh.position.y += rag.velocity.y * dt;
      rag.mesh.position.z += rag.velocity.z * dt;

      // Ground impact
      if (rag.mesh.position.y <= 0.16) {
        rag.mesh.position.y = 0.16;
        if (!rag.landed) {
          rag.landed = true;
          sound.playBodyThud();
        }
        rag.velocity.x *= 0.78;
        rag.velocity.z *= 0.78;
        rag.velocity.y = 0;
        rag.mesh.rotation.x = THREE.MathUtils.damp(rag.mesh.rotation.x, Math.PI / 2, 10, dt);
        rag.mesh.rotation.z = THREE.MathUtils.damp(rag.mesh.rotation.z, 0.2, 8, dt);
      } else {
        rag.mesh.rotation.x += rag.rotVel.x * dt;
        rag.mesh.rotation.y += rag.rotVel.y * dt;
        rag.mesh.rotation.z += rag.rotVel.z * dt;
      }

      // Smoothly settle organic blood stain on ground
      if (rag.bloodDecal) {
        rag.bloodDecal.scale.x = THREE.MathUtils.damp(rag.bloodDecal.scale.x, 1.15, 2.5, dt);
        rag.bloodDecal.scale.z = rag.bloodDecal.scale.x;
      }

      // Settle after 3.2s
      if (rag.age > 3.2 && rag.landed) {
        this.activeRagdolls.splice(i, 1);
      }
    }

    // Local Player Casualty Slump & Camera Roll onto floor
    if (!this.player.isAlive) {
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 0.24, 7, dt);
      this.camera.rotation.z = THREE.MathUtils.damp(this.camera.rotation.z, 0.55, 6, dt);
      this.camera.rotation.x = THREE.MathUtils.damp(this.camera.rotation.x, 0.18, 5, dt);
    }

    // Render Scene
    this.renderer.render(this.scene, this.camera);

    this.animationFrameId = requestAnimationFrame(this.tick);
  };

  private updatePlayerMovement(dt: number) {
    if (!this.player.isAlive) return;

    // --- DRIVING VEHICLE MODE ---
    if (this.isDriving && this.activeVehicle) {
      const v = this.activeVehicle;
      const vInput = {
        forward: !!(this.keys['KeyW'] || this.keys['ArrowUp']),
        backward: !!(this.keys['KeyS'] || this.keys['ArrowDown']),
        left: !!(this.keys['KeyA'] || this.keys['ArrowLeft']),
        right: !!(this.keys['KeyD'] || this.keys['ArrowRight']),
        handbrake: !!this.keys['Space'],
      };

      updateDrivableVehicle(
        v,
        dt,
        vInput,
        this.combatants,
        this.mapData.colliders,
        (victim, speed) => this.handleRoadkill(victim, v, speed),
      );

      // Sync player coordinates to vehicle
      this.player.position[0] = v.position.x;
      this.player.position[1] = v.position.y;
      this.player.position[2] = v.position.z;

      // Update engine audio
      const speedRatio = Math.abs(v.speed) / v.maxSpeed;
      sound.updateVehicleEngine(speedRatio, true);

      // 3rd-person chase camera smoothly trailing behind vehicle (+Z is vehicle forward hood)
      const fwdX = Math.sin(v.rotationY);
      const fwdZ = Math.cos(v.rotationY);
      const camDist = v.length * 0.95 + 1.8;
      const camHeight = 2.35;
      const targetCamX = v.position.x - fwdX * camDist;
      const targetCamY = v.position.y + camHeight;
      const targetCamZ = v.position.z - fwdZ * camDist;

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetCamX, 12, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetCamY, 12, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetCamZ, 12, dt);
      this.camera.lookAt(v.position.x + fwdX * 2.2, v.position.y + 1.2, v.position.z + fwdZ * 2.2);

      this.callbacks.onVehicleStateChange?.({
        isDriving: true,
        vehicleName: v.name,
        speedKmh: Math.abs(v.speed) * 3.6,
        nearbyVehicleName: null,
      });

      return;
    }

    // Vehicle proximity check for [F] prompt when on foot
    let nearV: DrivableVehicle | null = null;
    const pPos = _scratchVec1.set(this.player.position[0], 0, this.player.position[2]);
    for (const veh of this.mapData.vehicles) {
      if (pPos.distanceTo(veh.position) < 3.8) {
        nearV = veh;
        break;
      }
    }
    this.nearbyVehicle = nearV;
    sound.updateVehicleEngine(0, false);
    this.callbacks.onVehicleStateChange?.({
      isDriving: false,
      vehicleName: null,
      speedKmh: 0,
      nearbyVehicleName: nearV ? nearV.name : null,
    });

    // Nearby dropped weapon check for [E] pickup prompt
    let closestDrop: (typeof this.droppedWeapons)[number] | null = null;
    let closestDropDist = 2.6;
    for (const dw of this.droppedWeapons) {
      dw.ringMesh.rotation.z += dt * 1.5;
      const d = Math.hypot(dw.position.x - this.player.position[0], dw.position.z - this.player.position[2]);
      if (d < closestDropDist && Math.abs(dw.position.y - this.player.position[1]) < 1.8) {
        closestDropDist = d;
        closestDrop = dw;
      }
    }
    const nearWepId = closestDrop ? closestDrop.id : null;
    if (nearWepId !== this.lastNearbyWeaponId) {
      this.lastNearbyWeaponId = nearWepId;
      this.callbacks.onNearbyWeaponChange?.(
        closestDrop
          ? {
              name: closestDrop.weaponDef.name,
              ammo: closestDrop.ammoInMag,
              reserve: closestDrop.reserveAmmo,
            }
          : null,
      );
    }

    // Continuous shooting for automatic weapons
    if (this.mouseButtons.left && !this.buyMenuOpen) {
      const wep = this.getActiveWeapon();
      if (wep && wep.isAutomatic) {
        this.handlePlayerShoot();
      }
    }

    if (this.shootCooldown > 0) {
      this.shootCooldown -= dt;
    }

    // Reload timer
    if (this.player.isReloading) {
      this.player.reloadTimer -= dt;
      if (this.player.reloadTimer <= 0) {
        this.player.isReloading = false;
        const slot = this.player.activeSlot === 'primary' ? 'primary' : 'secondary';
        const wep = this.getActiveWeapon();
        if (wep) {
          const needed = wep.magazineSize - this.player.currentAmmo[slot];
          const reserve = slot === 'primary' ? this.player.currentAmmo.primaryReserve : this.player.currentAmmo.secondaryReserve;
          const toAdd = Math.min(needed, reserve);
          this.player.currentAmmo[slot] += toAdd;
          if (slot === 'primary') this.player.currentAmmo.primaryReserve -= toAdd;
          else this.player.currentAmmo.secondaryReserve -= toAdd;
        }
        this.callbacks.onPlayerStateChange({ ...this.player });
      }
    }

    // WASD & Arrow Keys Movement
    let moveFwd = 0;
    let moveRight = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) moveFwd += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) moveFwd -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) moveRight += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) moveRight -= 1;

    this.isCrouching = !!(this.keys['KeyC'] || this.keys['ControlLeft'] || this.keys['ControlRight']);
    this.isSprinting = !this.isCrouching && !!(this.keys['ShiftLeft'] || this.keys['ShiftRight']); // Shift = Hızlı Koşma (Sprint Boost)

    // Normalize diagonal movement speed
    const inputMag = Math.hypot(moveFwd, moveRight);
    let normFwd = moveFwd;
    let normRight = moveRight;
    if (inputMag > 1) {
      normFwd /= inputMag;
      normRight /= inputMag;
    }

    let targetSpeed = 6.4;
    if (this.isCrouching) targetSpeed = 2.9;
    else if (this.isSprinting) targetSpeed = 9.8; // User requested: Shift accelerates movement

    // In Three.js with camera rotation order 'YXZ' (looking along -Z):
    const fwdX = -Math.sin(this.cameraYaw);
    const fwdZ = -Math.cos(this.cameraYaw);
    const rightX = Math.cos(this.cameraYaw);
    const rightZ = -Math.sin(this.cameraYaw);

    const targetVx = (fwdX * normFwd + rightX * normRight) * targetSpeed;
    const targetVz = (fwdZ * normFwd + rightZ * normRight) * targetSpeed;

    // Smooth exponential damping
    this.velocity.x = THREE.MathUtils.damp(this.velocity.x, targetVx, 14, dt);
    this.velocity.z = THREE.MathUtils.damp(this.velocity.z, targetVz, 14, dt);

    // Ladder climbing check
    const onLadder = this.isNearLadder(this.player.position[0], this.player.position[2], this.player.position[1]);

    if (onLadder) {
      if (this.keys['KeyW'] || this.keys['ArrowUp'] || this.keys['Space']) {
        this.velocity.y = 4.6;
        this.isGrounded = false;
      } else if (this.keys['KeyS'] || this.keys['ArrowDown'] || this.keys['ControlLeft'] || this.keys['ControlRight']) {
        this.velocity.y = -3.8;
      } else {
        this.velocity.y = 0;
      }
    } else {
      // Jump with Space
      if (this.keys['Space'] && this.isGrounded) {
        this.velocity.y = 6.4;
        this.isGrounded = false;
        sound.playFootstep('concrete');
      }

      // Apply Gravity
      if (!this.isGrounded) {
        this.velocity.y -= 19.5 * dt;
      }
    }

    // Footsteps sound (dynamic pace based on sprint and crouch)
    if ((Math.abs(this.velocity.x) > 1.2 || Math.abs(this.velocity.z) > 1.2) && this.isGrounded && !onLadder) {
      const stepInterval = this.isCrouching ? 520 : this.isSprinting ? 240 : 380;
      if (now() % stepInterval < 25) {
        sound.playFootstep('dust');
      }
    }

    // Apply horizontal velocity with step-up & collision
    const curY = this.player.position[1];
    const newX = this.player.position[0] + this.velocity.x * dt;
    const newZ = this.player.position[2] + this.velocity.z * dt;

    // Test X motion
    if (!this.checkPlayerCollision(newX, this.player.position[2], curY)) {
      this.player.position[0] = newX;
    } else {
      // Check step-up onto low obstacle (curb, sandbag, step)
      const groundAtNewX = this.getGroundY(newX, this.player.position[2], curY);
      if (groundAtNewX > curY && groundAtNewX <= curY + 0.45 && !this.checkPlayerCollision(newX, this.player.position[2], groundAtNewX)) {
        this.player.position[0] = newX;
        this.player.position[1] = groundAtNewX;
      } else {
        this.velocity.x = 0;
      }
    }

    // Test Z motion
    if (!this.checkPlayerCollision(this.player.position[0], newZ, this.player.position[1])) {
      this.player.position[2] = newZ;
    } else {
      const groundAtNewZ = this.getGroundY(this.player.position[0], newZ, this.player.position[1]);
      if (groundAtNewZ > this.player.position[1] && groundAtNewZ <= this.player.position[1] + 0.45 && !this.checkPlayerCollision(this.player.position[0], newZ, groundAtNewZ)) {
        this.player.position[2] = newZ;
        this.player.position[1] = groundAtNewZ;
      } else {
        this.velocity.z = 0;
      }
    }

    // Apply Y vertical motion & platform landing
    this.player.position[1] += this.velocity.y * dt;
    const groundY = this.getGroundY(this.player.position[0], this.player.position[2], this.player.position[1]);

    if (this.player.position[1] <= groundY) {
      this.player.position[1] = groundY;
      this.velocity.y = 0;
      if (!this.isGrounded) {
        this.isGrounded = true;
        sound.playFootstep('concrete');
      }
    } else if (!onLadder && this.player.position[1] > groundY + 0.1) {
      this.isGrounded = false;
    }

    // Update Camera position & rotation with smooth crouching and CS2 1st/3rd person support
    const targetEyeHeight = this.isCrouching ? 0.95 : 1.65;
    this.cameraHeight = THREE.MathUtils.damp(this.cameraHeight ?? 1.65, targetEyeHeight, 18, dt);
    this.player.isCrouching = this.isCrouching;
    this.player.rotationY = this.cameraYaw;
    this.player.pitch = this.cameraPitch;

    if (this.isThirdPerson) {
      // Over-the-right-shoulder pivot with raycast wall anti-clipping
      const cosP = Math.cos(this.cameraPitch);
      const lookX = -Math.sin(this.cameraYaw) * cosP;
      const lookY = Math.sin(this.cameraPitch);
      const lookZ = -Math.cos(this.cameraYaw) * cosP;

      const shoulderX = this.player.position[0] + rightX * 0.46;
      const shoulderY = this.player.position[1] + (this.isCrouching ? 1.08 : 1.56);
      const shoulderZ = this.player.position[2] + rightZ * 0.46;

      _rayOrigin.set(shoulderX, shoulderY, shoulderZ);
      _rayDir.set(-lookX, -lookY, -lookZ).normalize();
      _scratchRay.set(_rayOrigin, _rayDir);

      let maxAllowedDist = 2.85;
      for (const c of this.mapData.colliders) {
        if (c.isLadder || c.maxY <= 0.35) continue;
        _targetBox.min.set(c.minX, c.minY, c.minZ);
        _targetBox.max.set(c.maxX, c.maxY, c.maxZ);
        if (_scratchRay.intersectBox(_targetBox, _intersectPt)) {
          const d = _intersectPt.distanceTo(_rayOrigin);
          if (d < maxAllowedDist) {
            maxAllowedDist = d;
          }
        }
      }

      const targetDist = Math.max(0.45, Math.min(2.85, maxAllowedDist - 0.25));
      this.thirdPersonCamDist = THREE.MathUtils.damp(this.thirdPersonCamDist, targetDist, 22, dt);

      this.camera.position.set(
        shoulderX + _rayDir.x * this.thirdPersonCamDist,
        Math.max(this.player.position[1] + 0.35, shoulderY + _rayDir.y * this.thirdPersonCamDist + 0.14),
        shoulderZ + _rayDir.z * this.thirdPersonCamDist,
      );
    } else {
      this.camera.position.x = this.player.position[0];
      this.camera.position.y = this.player.position[1] + this.cameraHeight;
      this.camera.position.z = this.player.position[2];
    }

    this.camera.rotation.set(this.cameraPitch, this.cameraYaw, 0, 'YXZ');
    this.updatePlayerThirdPersonMesh(dt);
  }

  private updatePlayerThirdPersonMesh(dt: number) {
    if (!this.playerMesh) return;
    const show3p = this.isThirdPerson && !this.isDriving && this.player.isAlive;
    this.playerMesh.visible = show3p;
    if (!show3p) return;

    this.playerMesh.position.set(this.player.position[0], this.player.position[1], this.player.position[2]);
    this.playerMesh.rotation.set(0, this.cameraYaw + Math.PI, 0);

    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    const isMoving = speed > 0.25;
    const isRunning = speed > 7.2;

    const leftLeg = this.playerMesh.getObjectByName('leftLeg');
    const rightLeg = this.playerMesh.getObjectByName('rightLeg');
    const leftKnee = this.playerMesh.getObjectByName('leftKneeGroup');
    const rightKnee = this.playerMesh.getObjectByName('rightKneeGroup');
    const torso = this.playerMesh.getObjectByName('torso');
    const head = this.playerMesh.getObjectByName('head');
    const leftArm = this.playerMesh.getObjectByName('leftArmGroup');
    const rightArm = this.playerMesh.getObjectByName('rightArmGroup');

    const crouchDrop = this.isCrouching ? -0.32 : 0;

    if (leftLeg && rightLeg) {
      if (isMoving) {
        this.playerWalkPhase += dt * (isRunning ? 7.8 : 5.4);
        const phase = this.playerWalkPhase;
        const hipAmp = this.isCrouching ? 0.32 : isRunning ? 0.62 : 0.46;
        const crouchHip = this.isCrouching ? -0.58 : 0;
        leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, crouchHip + Math.sin(phase) * hipAmp, 14, dt);
        rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, crouchHip - Math.sin(phase) * hipAmp, 14, dt);

        if (leftKnee && rightKnee) {
          const crouchKnee = this.isCrouching ? 0.95 : 0;
          const kneeAmp = isRunning ? 1.0 : 0.7;
          leftKnee.rotation.x = THREE.MathUtils.damp(
            leftKnee.rotation.x,
            crouchKnee + Math.max(0, -Math.sin(phase + 0.35)) * kneeAmp,
            16,
            dt,
          );
          rightKnee.rotation.x = THREE.MathUtils.damp(
            rightKnee.rotation.x,
            crouchKnee + Math.max(0, -Math.sin(phase + Math.PI + 0.35)) * kneeAmp,
            16,
            dt,
          );
        }

        if (torso) {
          const bounce = Math.abs(Math.sin(phase)) * (isRunning ? 0.045 : 0.028);
          torso.position.y = THREE.MathUtils.damp(torso.position.y, crouchDrop + bounce, 14, dt);
          torso.rotation.y = THREE.MathUtils.damp(torso.rotation.y, Math.sin(phase) * 0.06, 10, dt);
          torso.rotation.x = THREE.MathUtils.damp(torso.rotation.x, (isRunning ? 0.12 : 0.05) + (this.isCrouching ? 0.14 : 0), 10, dt);
        }
      } else {
        this.playerIdleTime += dt;
        const breath = Math.sin(this.playerIdleTime * 2.2);
        const crouchHip = this.isCrouching ? -0.58 : 0;
        const crouchKnee = this.isCrouching ? 0.98 : 0.04;
        leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, crouchHip, 12, dt);
        rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, crouchHip, 12, dt);
        if (leftKnee && rightKnee) {
          leftKnee.rotation.x = THREE.MathUtils.damp(leftKnee.rotation.x, crouchKnee, 12, dt);
          rightKnee.rotation.x = THREE.MathUtils.damp(rightKnee.rotation.x, crouchKnee, 12, dt);
        }
        if (torso) {
          torso.position.y = THREE.MathUtils.damp(torso.position.y, crouchDrop + breath * 0.008, 12, dt);
          torso.rotation.x = THREE.MathUtils.damp(torso.rotation.x, this.isCrouching ? 0.15 : breath * 0.01, 10, dt);
          torso.rotation.y = THREE.MathUtils.damp(torso.rotation.y, 0, 10, dt);
        }
      }
    }

    // Track camera pitch in head & aiming arms + animate knife slash on 3rd-person arm
    const pitchFollow = THREE.MathUtils.clamp(-this.cameraPitch * 0.65, -0.45, 0.45);
    if (head) {
      head.rotation.x = THREE.MathUtils.damp(head.rotation.x, pitchFollow * 0.75, 16, dt);
    }
    if (leftArm && rightArm) {
      let slashPitch = 0;
      let slashYaw = 0;
      if (this.knifeSlashTimer > 0) {
        const sp = 1 - this.knifeSlashTimer / this.knifeSlashDuration;
        const swing = Math.sin(sp * Math.PI);
        slashPitch = -swing * 0.75;
        slashYaw = swing * this.knifeSlashToggle * 0.45;
      }
      leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, pitchFollow, 16, dt);
      rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, pitchFollow + slashPitch, 18, dt);
      rightArm.rotation.y = THREE.MathUtils.damp(rightArm.rotation.y, slashYaw, 18, dt);
    }
  }

  private getGroundY(x: number, z: number, currentY: number): number {
    let groundY = 0;
    const footRadius = 0.32;
    for (const c of this.mapData.colliders) {
      if (c.isLadder) continue;
      if (
        x + footRadius > c.minX &&
        x - footRadius < c.maxX &&
        z + footRadius > c.minZ &&
        z - footRadius < c.maxZ
      ) {
        if (c.maxY <= currentY + 0.45 && c.maxY > groundY) {
          groundY = c.maxY;
        }
      }
    }
    return groundY;
  }

  private isNearLadder(x: number, z: number, y: number): boolean {
    const checkRadius = 0.52;
    for (const c of this.mapData.colliders) {
      if (!c.isLadder) continue;
      if (
        x + checkRadius > c.minX &&
        x - checkRadius < c.maxX &&
        z + checkRadius > c.minZ &&
        z - checkRadius < c.maxZ &&
        y + 1.8 > c.minY &&
        y < c.maxY
      ) {
        return true;
      }
    }
    return false;
  }

  private checkPlayerCollision(x: number, z: number, y: number): boolean {
    const radius = 0.38;
    const playerBottom = y;
    const playerTop = y + (this.isCrouching ? 1.05 : 1.75);

    for (const c of this.mapData.colliders) {
      if (c.isLadder) continue;

      if (
        x + radius > c.minX &&
        x - radius < c.maxX &&
        z + radius > c.minZ &&
        z - radius < c.maxZ
      ) {
        // If obstacle is beneath feet or within step-up height, does not block
        if (c.maxY <= playerBottom + 0.42) {
          continue;
        }
        // If obstacle is above player's head (e.g. ceiling/roof when inside a container), does not block
        if (c.minY >= playerTop - 0.05) {
          continue;
        }
        return true;
      }
    }
    return false;
  }

  private updateViewmodel(dt: number) {
    if (this.isDriving || this.isThirdPerson) return;
    // Decay recoil offset and rotation
    this.recoilOffset.x = THREE.MathUtils.damp(this.recoilOffset.x, 0, 16, dt);
    this.recoilOffset.y = THREE.MathUtils.damp(this.recoilOffset.y, 0, 16, dt);
    this.recoilOffset.z = THREE.MathUtils.damp(this.recoilOffset.z, 0, 16, dt);
    this.recoilRotation.x = THREE.MathUtils.damp(this.recoilRotation.x, 0, 16, dt);
    this.swayOffset.x = THREE.MathUtils.damp(this.swayOffset.x, 0, 10, dt);
    this.swayOffset.y = THREE.MathUtils.damp(this.swayOffset.y, 0, 10, dt);

    // Muzzle flash fade
    this.muzzleFlashLight.intensity = THREE.MathUtils.damp(this.muzzleFlashLight.intensity, 0, 25, dt);
    const flashMat = this.muzzleFlashMesh.material as THREE.MeshBasicMaterial;
    flashMat.opacity = THREE.MathUtils.damp(flashMat.opacity, 0, 25, dt);

    // Weapon Walk Bobbing
    const speed = this.velocity.length();
    const bobTime = performance.now() * 0.008;
    const isAds = this.isScopeZoomed && this.getActiveWeapon()?.id !== 'awp';
    const bobMult = isAds ? 0.0006 : 0.003;
    const bobX = Math.sin(bobTime) * (speed * bobMult);
    const bobY = Math.abs(Math.cos(bobTime)) * (speed * bobMult);

    const isKnife = this.player.activeSlot === 'knife';
    const knifePose = this.getKnifeRestPose();
    const targetBaseX = isAds ? 0.0 : isKnife ? knifePose.x : 0.23;
    const targetBaseY = isAds ? -0.16 : isKnife ? knifePose.y : -0.180;
    const targetBaseZ = isAds ? -0.32 : isKnife ? knifePose.z : -0.44;

    let baseX = targetBaseX + this.swayOffset.x * (isAds ? 0.25 : 1.0) + bobX + this.recoilOffset.x;
    let baseY = targetBaseY + this.swayOffset.y * (isAds ? 0.25 : 1.0) - bobY + this.recoilOffset.y;
    let baseZ = targetBaseZ + this.recoilOffset.z;

    // Keep left support hand subtle & hidden during ADS, knives, or grenades
    if (this.fpsLeftHand) {
      const usesSupportHand =
        (this.player.activeSlot === 'primary' || this.player.activeSlot === 'secondary') &&
        !this.isScopeZoomed;
      this.fpsLeftHand.visible = usesSupportHand;
    }

    const safeHandle = isKnife && this.currentGunMesh ? this.currentGunMesh.getObjectByName('safeHandlePivot') : undefined;
    const biteHandle = isKnife && this.currentGunMesh ? this.currentGunMesh.getObjectByName('biteHandlePivot') : undefined;
    const rightFingers = this.fpsRightHand?.getObjectByName('fingersPivot');

    // Sync right hand to rest pose before animation modifiers
    if (this.fpsRightHand) {
      this.fpsRightHand.position.copy(this.rightHandBasePos);
      this.fpsRightHand.rotation.copy(this.rightHandBaseRot);
    }
    if (rightFingers) {
      rightFingers.rotation.z = THREE.MathUtils.damp(rightFingers.rotation.z, 0, 20, dt);
    }

    // 1. Left-click CS2 alternating melee slash swing (hand + blade move together)
    if (this.knifeSlashTimer > 0 && isKnife && this.currentGunMesh) {
      this.knifeSlashTimer = Math.max(0, this.knifeSlashTimer - dt);
      const sp = 1 - this.knifeSlashTimer / this.knifeSlashDuration;
      // Snappy forward strike peaking around sp=0.35 then smooth CS2 return
      const strike = sp < 0.35 ? Math.sin((sp / 0.35) * (Math.PI / 2)) : Math.cos(((sp - 0.35) / 0.65) * (Math.PI / 2));
      const dir = this.knifeSlashToggle;

      baseX -= strike * (dir > 0 ? 0.16 : 0.08);
      baseY -= strike * (dir > 0 ? 0.045 : -0.025);
      baseZ -= strike * 0.12;

      this.currentGunMesh.rotation.set(
        knifePose.rx - strike * 0.72,
        knifePose.ry + strike * dir * 0.55,
        knifePose.rz + strike * dir * 0.95,
      );
      if (this.fpsRightHand) {
        this.fpsRightHand.rotation.set(
          this.rightHandBaseRot.x - strike * 0.45,
          this.rightHandBaseRot.y + strike * dir * 0.35,
          this.rightHandBaseRot.z + strike * dir * 0.55,
        );
      }
      this.fpsGunGroup.rotation.set(this.recoilRotation.x - strike * 0.22, strike * dir * 0.36, strike * dir * 0.28);
      if (safeHandle) safeHandle.rotation.x = 0;
      if (biteHandle) biteHandle.rotation.x = 0;
      this.fpsGunGroup.position.set(baseX, baseY, baseZ);
      return;
    }

    // 2. Quick CS2 Knife Equip / Draw Animation on slot [1]
    if (this.equipTimer > 0 && this.equipDuration > 0 && isKnife && this.currentGunMesh) {
      this.equipTimer = Math.max(0, this.equipTimer - dt);
      const ep = 1 - this.equipTimer / this.equipDuration;
      const easeOut = 1 - Math.pow(1 - ep, 3);

      baseY -= (1 - easeOut) * 0.12;
      baseZ += (1 - easeOut) * 0.06;

      if (this.knifeType === 'butterfly') {
        const snap = 1 - easeOut;
        if (biteHandle) biteHandle.rotation.x = snap * 2.35;
        if (safeHandle) safeHandle.rotation.x = -snap * 1.45;
        if (rightFingers) rightFingers.rotation.z = -snap * 0.32;
        this.currentGunMesh.rotation.set(
          knifePose.rx + snap * 0.55,
          knifePose.ry - snap * 0.4,
          knifePose.rz - snap * 0.45,
        );
      } else if (this.knifeType === 'karambit') {
        // Quick 1-spin finger ring draw into talon hold
        this.currentGunMesh.rotation.set(
          knifePose.rx - (1 - easeOut) * Math.PI * 2,
          knifePose.ry - (1 - easeOut) * 0.35,
          knifePose.rz,
        );
        if (rightFingers) rightFingers.rotation.z = -Math.sin(ep * Math.PI) * 0.2;
      } else {
        this.currentGunMesh.rotation.set(
          knifePose.rx - (1 - easeOut) * 0.65,
          knifePose.ry - (1 - easeOut) * 0.45,
          knifePose.rz,
        );
      }
      this.fpsGunGroup.rotation.set(this.recoilRotation.x - (1 - easeOut) * 0.18, 0, 0);
      this.fpsGunGroup.position.set(baseX, baseY, baseZ);
      return;
    }

    // 3. [F] CS2-Authentic Bespoke Knife Inspect / Firearm Showcase
    if (this.inspectTimer > 0 && this.inspectDuration > 0) {
      this.inspectTimer = Math.max(0, this.inspectTimer - dt);
      const p = 1 - this.inspectTimer / this.inspectDuration;
      const arc = Math.sin(p * Math.PI);

      if (isKnife && this.currentGunMesh) {
        if (this.knifeType === 'butterfly') {
          // Authentic 3-stage CS2 Balisong Rollover + Counter-Scissor Handle Fanning + Tactile Snap
          if (p < 0.22) {
            const u = p / 0.22;
            const s = u * u * (3 - 2 * u);
            baseX -= s * 0.055;
            baseY -= s * 0.02;
            if (biteHandle) biteHandle.rotation.x = s * 2.65;
            if (safeHandle) safeHandle.rotation.x = -s * 1.05;
            if (rightFingers) rightFingers.rotation.z = -s * 0.38;
            this.currentGunMesh.rotation.set(
              knifePose.rx + s * 0.28,
              knifePose.ry + s * 0.18,
              knifePose.rz - s * 0.32,
            );
          } else if (p < 0.78) {
            const u = (p - 0.22) / 0.56;
            const spinEase = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
            const fanArc = Math.sin(u * Math.PI);
            baseX -= 0.055 + fanArc * 0.05;
            baseY += fanArc * 0.065;
            baseZ -= fanArc * 0.04;
            if (biteHandle) biteHandle.rotation.x = 2.65 - Math.sin(u * Math.PI * 2) * 1.45;
            if (safeHandle) safeHandle.rotation.x = -1.05 - Math.sin(u * Math.PI * 2) * 1.65;
            if (rightFingers) rightFingers.rotation.z = -0.38 - fanArc * 0.08;
            this.currentGunMesh.rotation.set(
              knifePose.rx + 0.28 + spinEase * Math.PI * 2,
              knifePose.ry + 0.18 + fanArc * 0.26,
              knifePose.rz - 0.32 + fanArc * 0.52,
            );
          } else {
            const u = (p - 0.78) / 0.22;
            const snap = 1 - Math.pow(1 - u, 3);
            baseX -= (1 - snap) * 0.055;
            baseY -= Math.sin(u * Math.PI) * 0.018;
            if (biteHandle) biteHandle.rotation.x = (1 - snap) * 2.65;
            if (safeHandle) safeHandle.rotation.x = -(1 - snap) * 1.05;
            if (rightFingers) rightFingers.rotation.z = -(1 - snap) * 0.38;
            this.currentGunMesh.rotation.set(
              knifePose.rx + (1 - snap) * 0.28,
              knifePose.ry + (1 - snap) * 0.18,
              knifePose.rz - (1 - snap) * 0.32,
            );
          }
          if (this.fpsRightHand) {
            this.fpsRightHand.rotation.set(
              this.rightHandBaseRot.x + arc * 0.14,
              this.rightHandBaseRot.y - arc * 0.1,
              this.rightHandBaseRot.z + arc * 0.08,
            );
          }
          this.fpsGunGroup.rotation.set(this.recoilRotation.x + arc * 0.08, arc * 0.16, 0);
        } else if (this.knifeType === 'karambit') {
          // CS2 Karambit Ring-Centered Spin: rotates smoothly around index finger at (0,0,0)
          const spin = 1 - Math.pow(1 - p, 2.5);
          baseX -= arc * 0.065;
          baseY += arc * 0.055;
          baseZ -= arc * 0.045;
          if (rightFingers) rightFingers.rotation.z = -arc * 0.24;
          if (this.fpsRightHand) {
            this.fpsRightHand.rotation.set(
              this.rightHandBaseRot.x + arc * 0.12,
              this.rightHandBaseRot.y + arc * 0.16,
              this.rightHandBaseRot.z,
            );
          }
          this.currentGunMesh.rotation.set(
            knifePose.rx + spin * Math.PI * 4,
            knifePose.ry + arc * 0.2,
            knifePose.rz + arc * 0.16,
          );
          this.fpsGunGroup.rotation.set(this.recoilRotation.x + arc * 0.08, arc * 0.16, 0);
        } else if (this.knifeType === 'axe') {
          // Heavy CS2-Style Toss & Catch with Palm Shock Absorption
          const flip = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
          const catchDrop = p > 0.80 ? Math.sin(((p - 0.80) / 0.20) * Math.PI) * 0.028 : 0;
          baseX -= arc * 0.06;
          baseY += Math.sin(p * Math.PI) * 0.12 - catchDrop;
          baseZ -= arc * 0.04;
          if (rightFingers) rightFingers.rotation.z = -arc * 0.44;
          if (this.fpsRightHand) {
            this.fpsRightHand.position.y = this.rightHandBasePos.y - arc * 0.025 - catchDrop * 0.6;
            this.fpsRightHand.rotation.x = this.rightHandBaseRot.x - catchDrop * 4.0;
          }
          this.currentGunMesh.rotation.set(
            knifePose.rx - flip * Math.PI * 2,
            knifePose.ry + arc * 0.18,
            knifePose.rz + arc * 0.12,
          );
          this.fpsGunGroup.rotation.set(this.recoilRotation.x + arc * 0.1, arc * 0.15, 0);
        } else {
          // M9 Bayonet Reverse-Grip Flip & Dual-Side Blade Showcase
          const flip = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
          baseX -= arc * 0.075;
          baseY += arc * 0.065;
          baseZ -= arc * 0.045;
          if (rightFingers) rightFingers.rotation.z = -arc * 0.35;
          if (this.fpsRightHand) {
            this.fpsRightHand.position.y = this.rightHandBasePos.y - arc * 0.018;
            this.fpsRightHand.rotation.y = this.rightHandBaseRot.y + arc * 0.22;
          }
          this.currentGunMesh.rotation.set(
            knifePose.rx + flip * Math.PI * 2,
            knifePose.ry + Math.sin(p * Math.PI * 2) * 0.42,
            knifePose.rz + arc * 0.24,
          );
          this.fpsGunGroup.rotation.set(this.recoilRotation.x + arc * 0.08, arc * 0.15, 0);
        }
      } else {
        // Tactical side-tilt inspect to admire firearm skin with gloved hands
        baseX -= arc * 0.08;
        baseY += arc * 0.04;
        baseZ -= arc * 0.05;
        this.fpsGunGroup.rotation.set(this.recoilRotation.x + arc * 0.14, arc * 0.72, -arc * 0.28);
      }
    } else {
      this.fpsGunGroup.rotation.x = this.recoilRotation.x;
      this.fpsGunGroup.rotation.y = THREE.MathUtils.damp(this.fpsGunGroup.rotation.y, 0, 18, dt);
      this.fpsGunGroup.rotation.z = THREE.MathUtils.damp(this.fpsGunGroup.rotation.z, 0, 18, dt);
      if (this.currentGunMesh) {
        const restX = isKnife ? knifePose.rx : 0;
        const restY = isKnife ? knifePose.ry : 0;
        const restZ = isKnife ? knifePose.rz : 0;
        this.currentGunMesh.rotation.x = THREE.MathUtils.damp(this.currentGunMesh.rotation.x, restX, 18, dt);
        this.currentGunMesh.rotation.y = THREE.MathUtils.damp(this.currentGunMesh.rotation.y, restY, 18, dt);
        this.currentGunMesh.rotation.z = THREE.MathUtils.damp(this.currentGunMesh.rotation.z, restZ, 18, dt);
      }
      if (safeHandle) safeHandle.rotation.x = THREE.MathUtils.damp(safeHandle.rotation.x, 0, 20, dt);
      if (biteHandle) biteHandle.rotation.x = THREE.MathUtils.damp(biteHandle.rotation.x, 0, 20, dt);
    }

    this.fpsGunGroup.position.set(baseX, baseY, baseZ);
  }

  private updateBots(dt: number) {
    for (const bot of this.botControllers) {
      // Animate walking limbs with realistic biomechanics
      const speed = bot.velocity.length();
      const isMoving = speed > 0.16;
      const isRunning = speed > 3.6;

      const leftLeg = bot.mesh.getObjectByName('leftLeg');
      const rightLeg = bot.mesh.getObjectByName('rightLeg');
      const leftKnee = bot.mesh.getObjectByName('leftKneeGroup');
      const rightKnee = bot.mesh.getObjectByName('rightKneeGroup');
      const torso = bot.mesh.getObjectByName('torso');
      const leftArm = bot.mesh.getObjectByName('leftArmGroup');
      const rightArm = bot.mesh.getObjectByName('rightArmGroup');

      if (leftLeg && rightLeg) {
        if (isMoving) {
          // Advance stride phase proportional to actual movement speed (no sliding)
          const strideRate = isRunning ? 6.4 : 4.6;
          bot.walkPhase = (bot.walkPhase || 0) + dt * strideRate;
          const phase = bot.walkPhase;

          // 1. Hip Stride Angle (smooth sine wave)
          const hipAmp = isRunning ? 0.60 : 0.44;
          const leftHip = Math.sin(phase) * hipAmp;
          const rightHip = -leftHip;

          leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, leftHip, 14, dt);
          rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, rightHip, 14, dt);

          // 2. Knee Joint Flexion (Anatomically bends backward to lift foot, extends on plant)
          if (leftKnee && rightKnee) {
            const kneeAmp = isRunning ? 1.05 : 0.72;
            const targetLeftKnee = Math.max(0, -Math.sin(phase + 0.35)) * kneeAmp;
            const targetRightKnee = Math.max(0, -Math.sin(phase + Math.PI + 0.35)) * kneeAmp;

            leftKnee.rotation.x = THREE.MathUtils.damp(leftKnee.rotation.x, targetLeftKnee, 16, dt);
            rightKnee.rotation.x = THREE.MathUtils.damp(rightKnee.rotation.x, targetRightKnee, 16, dt);
          }

          // 3. Torso Bounce & Counter-Twist
          if (torso) {
            // Vertical pelvic bounce (rises twice per full stride cycle)
            const bounce = Math.abs(Math.sin(phase)) * (isRunning ? 0.045 : 0.032);
            torso.position.y = THREE.MathUtils.damp(torso.position.y, bounce, 12, dt);

            // Pelvic / spine counter-rotation (opposite to leg swing)
            const twist = Math.sin(phase) * 0.07;
            torso.rotation.y = THREE.MathUtils.damp(torso.rotation.y, twist, 10, dt);

            // Lateral sway over support leg
            const sway = Math.cos(phase) * (isRunning ? 0.04 : 0.025);
            torso.rotation.z = THREE.MathUtils.damp(torso.rotation.z, sway, 10, dt);

            // Forward forward-running lean
            const forwardLean = isRunning ? 0.12 : 0.06;
            torso.rotation.x = THREE.MathUtils.damp(torso.rotation.x, forwardLean, 8, dt);
          }

          // 4. Arms & Tactical Weapon Bobbing
          if (leftArm && rightArm) {
            const armBob = Math.sin(phase) * 0.055;
            const baseArmPitch = isRunning ? -0.12 : -0.04;
            leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, baseArmPitch + armBob, 10, dt);
            rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, baseArmPitch + armBob, 10, dt);
          }
        } else {
          // Idle Stance & Natural Breathing Loop
          bot.idleTime = (bot.idleTime || 0) + dt;
          const idleBreath = Math.sin(bot.idleTime * 2.2);

          // Smoothly return legs to neutral standing posture
          leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, 0, 10, dt);
          rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, 0, 10, dt);
          if (leftKnee && rightKnee) {
            leftKnee.rotation.x = THREE.MathUtils.damp(leftKnee.rotation.x, 0.05, 10, dt);
            rightKnee.rotation.x = THREE.MathUtils.damp(rightKnee.rotation.x, 0.05, 10, dt);
          }

          if (torso) {
            // Subtle chest breathing heave
            torso.position.y = THREE.MathUtils.damp(torso.position.y, idleBreath * 0.008, 6, dt);
            torso.rotation.x = THREE.MathUtils.damp(torso.rotation.x, idleBreath * 0.008, 6, dt);
            torso.rotation.y = THREE.MathUtils.damp(torso.rotation.y, 0, 8, dt);
            torso.rotation.z = THREE.MathUtils.damp(torso.rotation.z, 0, 8, dt);
          }

          if (leftArm && rightArm) {
            // Subtle weapon ready breathing motion
            const armBreath = idleBreath * 0.015;
            leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, armBreath, 6, dt);
            rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, armBreath, 6, dt);
          }
        }
      }

      updateBotAI(
        bot,
        dt,
        this.combatants,
        this.mapData.waypoints,
        this.mapData.colliders,
        this.matchScore.roundPhase,
        (shooter, target, isHeadshot, didHit) => {
          // Verify strict unobstructed line of sight at the moment of firing (no wallbangs)
          const shooterEyeY = shooter.state.isCrouching ? 1.05 : 1.48;
          const targetHitY = isHeadshot ? (target.isCrouching ? 0.98 : 1.52) : (target.isCrouching ? 0.65 : 1.05);
          _botEyeVec.set(shooter.state.position[0], shooter.state.position[1] + shooterEyeY, shooter.state.position[2]);
          _targetEyeVec.set(target.position[0], target.position[1] + targetHitY, target.position[2]);

          if (!hasLineOfSight(_botEyeVec, _targetEyeVec, this.mapData.colliders)) {
            return;
          }

          const wep = shooter.state.activeSlot === 'primary' && shooter.state.inventory.primary
            ? shooter.state.inventory.primary
            : shooter.state.inventory.secondary;

          sound.playGunshot(wep.id, false);
          this.alertBotsOfGunfire(shooter.state.position, shooter.state.team);

          if (!didHit) {
            // Human miss: fire visible off-target bullet tracer whizzing past target
            _targetEyeVec.x += (Math.random() > 0.5 ? 1 : -1) * (0.65 + Math.random() * 0.95);
            _targetEyeVec.y += (Math.random() - 0.35) * 0.85;
            _targetEyeVec.z += (Math.random() > 0.5 ? 1 : -1) * (0.65 + Math.random() * 0.95);
            const mDir = _scratchVec2.copy(_targetEyeVec).sub(_botEyeVec);
            const mDist = mDir.length();
            if (mDist > 0.1) {
              mDir.divideScalar(mDist);
              this.createTracer(_botEyeVec, mDir, mDist);
            }
            return;
          }

          // Spawn visible tracer beam for accurate hit
          const tDir = _scratchVec2.copy(_targetEyeVec).sub(_botEyeVec);
          const tDist = tDir.length();
          if (tDist > 0.1) {
            tDir.divideScalar(tDist);
            this.createTracer(_botEyeVec, tDir, tDist);
          }

          const baseDmg = wep.damage;
          const finalDmg = isHeadshot ? baseDmg * wep.headshotMultiplier : baseDmg;

          this.applyDamage(target, finalDmg, shooter.state, wep.name, isHeadshot);
        },
        this.mapData.lanes,
        this.player,
      );
    }
  }

  private detonateGrenade(type: 'he' | 'molotov' | 'smoke' | 'flash', pos: THREE.Vector3) {
    if (type === 'he') {
      sound.playExplosion();
      // Flash sphere visual
      const flashMesh = new THREE.Mesh(
        new THREE.SphereGeometry(1.2, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xffaa33, transparent: true, opacity: 0.9 }),
      );
      flashMesh.position.copy(pos);
      this.scene.add(flashMesh);
      setTimeout(() => this.scene.remove(flashMesh), 120);

      // Area damage blocked by solid walls (no wallbangs)
      const blastOrigin = new THREE.Vector3(pos.x, pos.y + 0.35, pos.z);
      for (const combatant of this.combatants) {
        if (!combatant.isAlive) continue;
        const d = Math.hypot(combatant.position[0] - pos.x, combatant.position[2] - pos.z);
        if (d < 8.0) {
          _targetEyeVec.set(combatant.position[0], combatant.position[1] + 1.0, combatant.position[2]);
          if (hasLineOfSight(blastOrigin, _targetEyeVec, this.mapData.colliders)) {
            const dmg = Math.max(15, 115 * (1 - d / 8.0));
            this.applyDamage(combatant, dmg, this.player, 'El Bombası (HE)', false);
          }
        }
      }
    } else if (type === 'molotov') {
      sound.playMolotovIgnite();
      // Create glowing flame ground patch
      const fireGroup = new THREE.Group();
      fireGroup.position.set(pos.x, 0.05, pos.z);

      const fireDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(3.2, 3.2, 0.35, 18),
        new THREE.MeshStandardMaterial({
          color: 0xf97316,
          emissive: 0xef4444,
          emissiveIntensity: 1.8,
          transparent: true,
          opacity: 0.8,
        }),
      );
      fireGroup.add(fireDisc);

      const innerHot = new THREE.Mesh(
        new THREE.CylinderGeometry(1.8, 1.8, 0.5, 14),
        new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.85 }),
      );
      fireGroup.add(innerHot);

      const fireLight = new THREE.PointLight(0xf97316, 4.0, 10);
      fireLight.position.set(pos.x, 0.8, pos.z);
      this.scene.add(fireLight);
      this.scene.add(fireGroup);

      this.firePatches.push({
        mesh: fireGroup,
        light: fireLight,
        pos: pos.clone(),
        radius: 3.5,
        life: 8.0,
      });
    } else if (type === 'smoke') {
      sound.playSmokeHiss();
      // Volumetric expanding smoke cloud
      const smokeMesh = new THREE.Mesh(
        new THREE.SphereGeometry(5.2, 16, 12),
        new THREE.MeshStandardMaterial({
          color: 0xcbd5e1,
          transparent: true,
          opacity: 0.88,
          depthWrite: false,
          roughness: 0.9,
        }),
      );
      smokeMesh.position.set(pos.x, 1.8, pos.z);
      this.scene.add(smokeMesh);
      this.smokeClouds.push({
        mesh: smokeMesh,
        life: 15.0,
        maxLife: 15.0,
      });
    } else if (type === 'flash') {
      sound.playFlashbang();
      const dist = this.camera.position.distanceTo(pos);
      if (dist < 26) {
        this.callbacks.onFlashbangEffect(1.0);
      }
    }
  }

  private updateParticles(dt: number) {
    // Update Tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tracer = this.tracers[i];
      tracer.life -= dt;
      if (tracer.life <= 0) {
        this.particlesGroup.remove(tracer.mesh);
        this.tracers.splice(i, 1);
      }
    }

    // Update Ejected Shell Casings
    for (let i = this.ejectedCasings.length - 1; i >= 0; i--) {
      const c = this.ejectedCasings[i];
      c.life -= dt;
      if (c.life <= 0) {
        this.scene.remove(c.mesh);
        this.ejectedCasings.splice(i, 1);
        continue;
      }

      c.vel.y -= 9.8 * dt; // gravity
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.rotVel.x * dt;
      c.mesh.rotation.y += c.rotVel.y * dt;
      c.mesh.rotation.z += c.rotVel.z * dt;

      // Bounce on ground
      if (c.mesh.position.y <= 0.015) {
        c.mesh.position.y = 0.015;
        c.vel.y = -c.vel.y * 0.35;
        c.vel.x *= 0.6;
        c.vel.z *= 0.6;
        c.rotVel.multiplyScalar(0.5);
      }
    }

    // Update Wall Impact Sparks
    for (let i = this.sparkParticles.length - 1; i >= 0; i--) {
      const s = this.sparkParticles[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.particlesGroup.remove(s.mesh);
        this.sparkParticles.splice(i, 1);
        continue;
      }
      s.vel.y -= 9.8 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
    }

    // Update Arterial Blood Droplets
    for (let i = this.bloodDroplets.length - 1; i >= 0; i--) {
      const b = this.bloodDroplets[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.particlesGroup.remove(b.mesh);
        this.bloodDroplets.splice(i, 1);
        continue;
      }
      if (!b.landed) {
        b.vel.y -= 16.5 * dt;
        b.mesh.position.addScaledVector(b.vel, dt);
        if (b.mesh.position.y <= 0.025) {
          b.mesh.position.y = 0.025;
          b.landed = true;
          b.mesh.scale.set(2.4, 0.18, 2.4);
        }
      }
    }

    // Update Barrel Smoke Puffs
    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const puff = this.smokePuffs[i];
      puff.life -= dt;
      if (puff.life <= 0) {
        this.particlesGroup.remove(puff.mesh);
        this.smokePuffs.splice(i, 1);
        continue;
      }
      puff.mesh.position.addScaledVector(puff.vel, dt);
      const s = 1 + (0.4 - puff.life) * 4;
      puff.mesh.scale.set(s, s, s);
      const mat = puff.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, (puff.life / 0.4) * 0.45);
    }

    // Update Thrown Grenades
    for (let i = this.thrownGrenades.length - 1; i >= 0; i--) {
      const g = this.thrownGrenades[i];
      g.timer -= dt;
      g.vel.y -= 19.0 * dt;
      g.pos.addScaledVector(g.vel, dt);
      g.mesh.position.copy(g.pos);
      g.mesh.rotation.x += dt * 6;
      g.mesh.rotation.y += dt * 4;

      let detonated = false;
      if (g.pos.y <= 0.15) {
        g.pos.y = 0.15;
        if (g.type === 'molotov') {
          detonated = true;
        } else {
          g.vel.y = -g.vel.y * 0.45;
          g.vel.x *= 0.7;
          g.vel.z *= 0.7;
          if (Math.abs(g.vel.y) > 1.2) {
            sound.playFootstep('metal');
          }
        }
      }

      if (g.timer <= 0 || detonated) {
        this.scene.remove(g.mesh);
        this.thrownGrenades.splice(i, 1);
        this.detonateGrenade(g.type, g.pos);
      }
    }

    // Update Fire Patches (Molotov)
    for (let i = this.firePatches.length - 1; i >= 0; i--) {
      const fire = this.firePatches[i];
      fire.life -= dt;
      const flicker = 1.0 + Math.sin(performance.now() * 0.02) * 0.35;
      fire.light.intensity = 3.5 * flicker * Math.min(1, fire.life);
      fire.mesh.scale.set(1, flicker, 1);

      for (const combatant of this.combatants) {
        if (!combatant.isAlive) continue;
        const dist = Math.hypot(combatant.position[0] - fire.pos.x, combatant.position[2] - fire.pos.z);
        if (dist < fire.radius) {
          const burnDmg = 24 * dt;
          this.applyDamage(combatant, burnDmg, this.player, 'Molotof Ateşi', false);
        }
      }

      if (fire.life <= 0) {
        this.scene.remove(fire.mesh);
        this.scene.remove(fire.light);
        this.firePatches.splice(i, 1);
      }
    }

    // Update Smoke Clouds
    for (let i = this.smokeClouds.length - 1; i >= 0; i--) {
      const s = this.smokeClouds[i];
      s.life -= dt;
      if (s.life < 3.0) {
        const mat = s.mesh.material as THREE.MeshStandardMaterial;
        mat.opacity = (s.life / 3.0) * 0.88;
      }
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.smokeClouds.splice(i, 1);
      }
    }
  }

  public dispose() {
    this.isDisposed = true;
    if (this.pendingLockTimeout) {
      window.clearTimeout(this.pendingLockTimeout);
      this.pendingLockTimeout = null;
    }
    this.stop();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('pointerlockerror', this.onPointerLockError);
    this.renderer.dispose();
  }
}

function now(): number {
  return Math.floor(performance.now());
}
