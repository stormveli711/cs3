import * as THREE from 'three';
import { BoxCollider, CombatantState } from '../types/game';
import { sound } from '../audio/soundSystem';

export interface VehicleWheelPivots {
  fl: THREE.Group; // Front Left (steers & rolls)
  fr: THREE.Group; // Front Right (steers & rolls)
  rl: THREE.Mesh;  // Rear Left (rolls)
  rr: THREE.Mesh;  // Rear Right (rolls)
  flWheel: THREE.Mesh;
  frWheel: THREE.Mesh;
}

export interface DrivableVehicle {
  id: string;
  name: string;
  type: 'humvee' | 'pickup' | 'sedan';
  group: THREE.Group;
  position: THREE.Vector3;
  rotationY: number;
  spawnPosition: THREE.Vector3;
  spawnRotationY: number;
  speed: number;
  steerAngle: number;
  maxSpeed: number;
  reverseSpeed: number;
  accel: number;
  brakePower: number;
  friction: number;
  turnRate: number;
  length: number;
  width: number;
  height: number;
  wheels: VehicleWheelPivots;
  headlightSpotL: THREE.SpotLight;
  headlightSpotR: THREE.SpotLight;
  taillightMat: THREE.MeshBasicMaterial;
  colliders: BoxCollider[];
  hitCooldown: Map<string, number>; // prevent multiple hits in same frame
}

// Procedural materials cache
const vMaterials = new Map<string, THREE.Material>();
function getVMat(key: string, create: () => THREE.Material): THREE.Material {
  if (!vMaterials.has(key)) vMaterials.set(key, create());
  return vMaterials.get(key)!;
}

// Helper: Build a realistic high-polygon wheel with alloy rim, brake disc & caliper
function createDetailedWheel(radius: number, width: number): { wheelMesh: THREE.Mesh; wheelGroup: THREE.Group } {
  const wheelGroup = new THREE.Group();

  const tireMat = getVMat('vTireMat', () => new THREE.MeshStandardMaterial({
    color: 0x14171a,
    roughness: 0.94,
    metalness: 0.05,
  }));

  const rimMat = getVMat('vRimMat', () => new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    roughness: 0.22,
    metalness: 0.88,
  }));

  const brakeMat = getVMat('vBrakeMat', () => new THREE.MeshStandardMaterial({
    color: 0xdc2626, // red sport caliper
    roughness: 0.4,
    metalness: 0.6,
  }));

  const rotorMat = getVMat('vRotorMat', () => new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.25,
    metalness: 0.95,
  }));

  // Main tire cylinder (32 segments for silky smooth curve)
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 32);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wheelGroup.add(tire);

  // Rounded outer shoulder torus for realistic radial tire profile
  const shoulderGeo = new THREE.TorusGeometry(radius - 0.04, 0.045, 12, 32);
  shoulderGeo.rotateY(Math.PI / 2);
  const shoulderL = new THREE.Mesh(shoulderGeo, tireMat);
  shoulderL.position.x = -width / 2 + 0.02;
  wheelGroup.add(shoulderL);
  const shoulderR = new THREE.Mesh(shoulderGeo, tireMat);
  shoulderR.position.x = width / 2 - 0.02;
  wheelGroup.add(shoulderR);

  // Wheel rim face
  const rimFaceGeo = new THREE.CylinderGeometry(radius * 0.65, radius * 0.65, width + 0.01, 24);
  rimFaceGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimFaceGeo, rimMat);
  wheelGroup.add(rim);

  // 5 Sculpted rim spokes
  for (let s = 0; s < 5; s++) {
    const angle = (s / 5) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.04, radius * 0.55, width * 0.8), rimMat);
    spoke.position.set(0, (Math.cos(angle) * radius * 0.28), (Math.sin(angle) * radius * 0.28));
    spoke.rotation.x = angle;
    wheelGroup.add(spoke);
  }

  // Center chrome lug nut cap
  const centerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, width + 0.03, 12), rimMat);
  centerCap.rotateZ(Math.PI / 2);
  wheelGroup.add(centerCap);

  // Internal brake rotor disc
  const rotor = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, 0.02, 18), rotorMat);
  rotor.rotateZ(Math.PI / 2);
  wheelGroup.add(rotor);

  // Red brake caliper
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.06, radius * 0.28, 0.12), brakeMat);
  caliper.position.set(0, radius * 0.28, 0.04);
  wheelGroup.add(caliper);

  return { wheelMesh: tire, wheelGroup };
}

// 1. REALISTIC TACTICAL HUMVEE (Sculpted Military Armored Vehicle)
export function createRealisticHumvee(
  id: string,
  x: number,
  y: number,
  z: number,
  rotY: number = 0,
): DrivableVehicle {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotY;

  const length = 5.0;
  const width = 2.3;
  const height = 1.95;

  const bodyMat = getVMat('humveeArmorDrab', () => new THREE.MeshStandardMaterial({
    color: 0x4d5e43,
    roughness: 0.55,
    metalness: 0.35,
  }));

  const darkSteel = getVMat('vDarkSteel', () => new THREE.MeshStandardMaterial({
    color: 0x181c22,
    roughness: 0.45,
    metalness: 0.85,
  }));

  const glassMat = getVMat('vTintedGlass', () => new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.2,
    transmission: 0.88,
    transparent: true,
    opacity: 0.8,
  }));

  const taillightMat = new THREE.MeshBasicMaterial({ color: 0x991b1b });

  // A. Heavy Chassis Frame
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, 0.35, length - 0.4), darkSteel);
  chassis.position.set(0, 0.45, 0);
  chassis.castShadow = true;
  group.add(chassis);

  // Front Heavy Bullbar with Tow Hooks
  const bullbar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.05, 0.55, 0.14), darkSteel);
  bullbar.position.set(0, 0.65, length / 2 + 0.08);
  bullbar.castShadow = true;
  group.add(bullbar);

  // B. Sculpted Lower Body Hull with Wheel Arches
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(width, 0.6, length), bodyMat);
  lowerHull.position.set(0, 0.82, 0);
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  group.add(lowerHull);

  // C. Sloped Armored Hood with Radiator Vents
  const hoodL = 1.65;
  const hood = new THREE.Mesh(new THREE.BoxGeometry(width - 0.15, 0.32, hoodL), bodyMat);
  hood.position.set(0, 1.15, length / 2 - hoodL / 2 - 0.05);
  hood.rotation.x = -0.05;
  hood.castShadow = true;
  hood.receiveShadow = true;
  group.add(hood);

  // Hood Grille cooling louvers
  const grille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.65, 0.32, 0.06), darkSteel);
  grille.position.set(0, 0.95, length / 2 + 0.03);
  group.add(grille);

  // D. Armored Cabin & Roof
  const cabinL = 2.7;
  const cabinW = width - 0.12;
  const cabinH = 0.85;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(cabinW, cabinH, cabinL), bodyMat);
  cabin.position.set(0, 1.52, -0.42);
  cabin.castShadow = true;
  cabin.receiveShadow = true;
  group.add(cabin);

  // Angled Windshield
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(cabinW - 0.14, 0.52, 0.05), glassMat);
  windshield.position.set(0, 1.48, length / 2 - 1.72);
  windshield.rotation.x = -0.34;
  group.add(windshield);

  // 4 Side Windows
  [-cabinW / 2 - 0.01, cabinW / 2 + 0.01].forEach((wx) => {
    [-0.1, -0.85].forEach((wz) => {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.58), glassMat);
      win.position.set(wx, 1.54, wz);
      group.add(win);
    });
  });

  // E. Interior Cabin Details (Visible through windows)
  // Steering Wheel
  const steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.02, 8, 18), darkSteel);
  steeringWheel.position.set(-0.45, 1.35, 0.35);
  steeringWheel.rotation.x = -Math.PI / 4;
  group.add(steeringWheel);

  // Bucket Seats
  [-0.45, 0.45].forEach((sx) => {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.55, 0.44), darkSteel);
    seat.position.set(sx, 1.15, 0.05);
    group.add(seat);
  });

  // F. Headlights with Real Spotlights
  const headlightBeamL = new THREE.SpotLight(0xfff7ed, 4.5, 38, Math.PI / 6, 0.35);
  headlightBeamL.position.set(-0.7, 0.98, length / 2 + 0.15);
  headlightBeamL.target.position.set(-0.7, 0.2, length / 2 + 25);
  group.add(headlightBeamL);
  group.add(headlightBeamL.target);

  const headlightBeamR = new THREE.SpotLight(0xfff7ed, 4.5, 38, Math.PI / 6, 0.35);
  headlightBeamR.position.set(0.7, 0.98, length / 2 + 0.15);
  headlightBeamR.target.position.set(0.7, 0.2, length / 2 + 25);
  group.add(headlightBeamR);
  group.add(headlightBeamR.target);

  // Glowing headlight lens caps
  [-0.7, 0.7].forEach((lx) => {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.04), getVMat('vHeadlightMat', () => new THREE.MeshBasicMaterial({ color: 0xfffbeb })));
    lens.position.set(lx, 0.98, length / 2 + 0.03);
    group.add(lens);
  });

  // Rear Taillights
  [-0.8, 0.8].forEach((lx) => {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.04), taillightMat);
    tail.position.set(lx, 0.98, -length / 2 - 0.03);
    group.add(tail);
  });

  // G. 4 Detailed Wheels with Steering Pivots
  const wheelR = 0.46;
  const wheelW = 0.34;

  // Front Left Wheel Pivot (Steering)
  const pivotFL = new THREE.Group();
  pivotFL.position.set(-width / 2 - 0.05, wheelR, 1.5);
  group.add(pivotFL);
  const { wheelMesh: flMesh, wheelGroup: flGroup } = createDetailedWheel(wheelR, wheelW);
  pivotFL.add(flGroup);

  // Front Right Wheel Pivot (Steering)
  const pivotFR = new THREE.Group();
  pivotFR.position.set(width / 2 + 0.05, wheelR, 1.5);
  group.add(pivotFR);
  const { wheelMesh: frMesh, wheelGroup: frGroup } = createDetailedWheel(wheelR, wheelW);
  pivotFR.add(frGroup);

  // Rear Left Wheel
  const { wheelMesh: rlMesh, wheelGroup: rlGroup } = createDetailedWheel(wheelR, wheelW);
  rlGroup.position.set(-width / 2 - 0.05, wheelR, -1.5);
  group.add(rlGroup);

  // Rear Right Wheel
  const { wheelMesh: rrMesh, wheelGroup: rrGroup } = createDetailedWheel(wheelR, wheelW);
  rrGroup.position.set(width / 2 + 0.05, wheelR, -1.5);
  group.add(rrGroup);

  // Roof Luggage Rack & Spare Tire
  const rack = new THREE.Mesh(new THREE.BoxGeometry(cabinW - 0.2, 0.12, cabinL - 0.4), darkSteel);
  rack.position.set(0, 1.98, -0.42);
  group.add(rack);

  const spare = createDetailedWheel(wheelR * 0.85, wheelW * 0.85).wheelGroup;
  spare.position.set(0, 2.12, -0.65);
  spare.rotation.x = Math.PI / 2;
  group.add(spare);

  // Bounding box colliders for standing on it when parked
  const colliders: BoxCollider[] = [
    { minX: x - width / 2, maxX: x + width / 2, minZ: z - length / 2, maxZ: z + length / 2, minY: y, maxY: y + 1.25 },
    { minX: x - cabinW / 2, maxX: x + cabinW / 2, minZ: z - 1.8, maxZ: z + 0.9, minY: y + 1.25, maxY: y + 2.0 },
  ];

  return {
    id,
    name: 'Askeri Humvee',
    type: 'humvee',
    group,
    position: group.position,
    rotationY: rotY,
    spawnPosition: new THREE.Vector3(x, y, z),
    spawnRotationY: rotY,
    speed: 0,
    steerAngle: 0,
    maxSpeed: 21,
    reverseSpeed: -8,
    accel: 15,
    brakePower: 26,
    friction: 9.5,
    turnRate: 2.3,
    length,
    width,
    height,
    wheels: {
      fl: pivotFL,
      fr: pivotFR,
      rl: rlMesh,
      rr: rrMesh,
      flWheel: flMesh,
      frWheel: frMesh,
    },
    headlightSpotL: headlightBeamL,
    headlightSpotR: headlightBeamR,
    taillightMat,
    colliders,
    hitCooldown: new Map(),
  };
}

// 2. REALISTIC HEAVY PICKUP TRUCK (Tactical Off-Roader with Open Bed)
export function createRealisticPickup(
  id: string,
  x: number,
  y: number,
  z: number,
  rotY: number = 0,
): DrivableVehicle {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotY;

  const length = 5.3;
  const width = 2.2;
  const height = 1.9;

  const paintMat = getVMat('pickupDarkNavy', () => new THREE.MeshStandardMaterial({
    color: 0x1e3a5f, // deep tactical metallic navy
    roughness: 0.42,
    metalness: 0.65,
  }));

  const darkSteel = getVMat('vDarkSteel', () => new THREE.MeshStandardMaterial({
    color: 0x181c22,
    roughness: 0.45,
    metalness: 0.85,
  }));

  const glassMat = getVMat('vTintedGlass', () => new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.2,
    transmission: 0.88,
    transparent: true,
  }));

  const taillightMat = new THREE.MeshBasicMaterial({ color: 0x991b1b });

  // Chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, 0.32, length - 0.3), darkSteel);
  chassis.position.set(0, 0.42, 0);
  chassis.castShadow = true;
  group.add(chassis);

  // Front Heavy Push Bumper
  const fPushBumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.46, 0.18), darkSteel);
  fPushBumper.position.set(0, 0.58, length / 2 + 0.08);
  fPushBumper.castShadow = true;
  group.add(fPushBumper);

  // Front Engine Bay & Curved Hood
  const hoodL = 1.7;
  const hood = new THREE.Mesh(new THREE.BoxGeometry(width, 0.46, hoodL), paintMat);
  hood.position.set(0, 0.98, length / 2 - hoodL / 2 - 0.08);
  hood.rotation.x = -0.04;
  hood.castShadow = true;
  hood.receiveShadow = true;
  group.add(hood);

  // Chrome / Black Mesh Grille
  const grille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.34, 0.06), darkSteel);
  grille.position.set(0, 0.88, length / 2 + 0.03);
  group.add(grille);

  // Crew Cabin
  const cabL = 1.85;
  const cabW = width - 0.08;
  const cabH = 0.88;
  const cab = new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, cabL), paintMat);
  cab.position.set(0, 1.45, 0.48);
  cab.castShadow = true;
  cab.receiveShadow = true;
  group.add(cab);

  // Windshield
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(cabW - 0.12, 0.56, 0.06), glassMat);
  windshield.position.set(0, 1.45, 1.42);
  windshield.rotation.x = -0.38;
  group.add(windshield);

  // Rear Bed (Open Cargo Bed)
  const bedL = 2.2;
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(width - 0.22, 0.14, bedL), darkSteel);
  bedFloor.position.set(0, 0.72, -1.35);
  bedFloor.castShadow = true;
  bedFloor.receiveShadow = true;
  group.add(bedFloor);

  // Bed Sides
  const sideGeo = new THREE.BoxGeometry(0.14, 0.58, bedL);
  const leftPanel = new THREE.Mesh(sideGeo, paintMat);
  leftPanel.position.set(-width / 2 + 0.07, 1.0, -1.35);
  leftPanel.castShadow = true;
  group.add(leftPanel);

  const rightPanel = new THREE.Mesh(sideGeo, paintMat);
  rightPanel.position.set(width / 2 - 0.07, 1.0, -1.35);
  rightPanel.castShadow = true;
  group.add(rightPanel);

  const tailgate = new THREE.Mesh(new THREE.BoxGeometry(width - 0.14, 0.58, 0.12), paintMat);
  tailgate.position.set(0, 1.0, -length / 2 + 0.06);
  tailgate.castShadow = true;
  group.add(tailgate);

  // Tubular Rollbar Cage over bed
  const rollbar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, width - 0.35, 8), darkSteel);
  rollbar.rotation.z = Math.PI / 2;
  rollbar.position.set(0, 1.9, -0.45);
  group.add(rollbar);
  [-width / 2 + 0.22, width / 2 - 0.22].forEach((rx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 8), darkSteel);
    post.position.set(rx, 1.48, -0.45);
    group.add(post);
  });

  // Headlights & Taillights
  const headlightBeamL = new THREE.SpotLight(0xfff7ed, 4.5, 38, Math.PI / 6, 0.35);
  headlightBeamL.position.set(-0.7, 0.95, length / 2 + 0.15);
  headlightBeamL.target.position.set(-0.7, 0.2, length / 2 + 25);
  group.add(headlightBeamL);
  group.add(headlightBeamL.target);

  const headlightBeamR = new THREE.SpotLight(0xfff7ed, 4.5, 38, Math.PI / 6, 0.35);
  headlightBeamR.position.set(0.7, 0.95, length / 2 + 0.15);
  headlightBeamR.target.position.set(0.7, 0.2, length / 2 + 25);
  group.add(headlightBeamR);
  group.add(headlightBeamR.target);

  [-0.72, 0.72].forEach((lx) => {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.04), getVMat('vHeadlightMat', () => new THREE.MeshBasicMaterial({ color: 0xfffbeb })));
    lens.position.set(lx, 0.95, length / 2 + 0.03);
    group.add(lens);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.04), taillightMat);
    tail.position.set(lx, 1.02, -length / 2 - 0.02);
    group.add(tail);
  });

  // Wheels
  const wheelR = 0.44;
  const wheelW = 0.32;

  const pivotFL = new THREE.Group();
  pivotFL.position.set(-width / 2 - 0.05, wheelR, 1.55);
  group.add(pivotFL);
  const { wheelMesh: flMesh, wheelGroup: flGroup } = createDetailedWheel(wheelR, wheelW);
  pivotFL.add(flGroup);

  const pivotFR = new THREE.Group();
  pivotFR.position.set(width / 2 + 0.05, wheelR, 1.55);
  group.add(pivotFR);
  const { wheelMesh: frMesh, wheelGroup: frGroup } = createDetailedWheel(wheelR, wheelW);
  pivotFR.add(frGroup);

  const { wheelMesh: rlMesh, wheelGroup: rlGroup } = createDetailedWheel(wheelR, wheelW);
  rlGroup.position.set(-width / 2 - 0.05, wheelR, -1.55);
  group.add(rlGroup);

  const { wheelMesh: rrMesh, wheelGroup: rrGroup } = createDetailedWheel(wheelR, wheelW);
  rrGroup.position.set(width / 2 + 0.05, wheelR, -1.55);
  group.add(rrGroup);

  const colliders: BoxCollider[] = [
    { minX: x - width / 2, maxX: x + width / 2, minZ: z - length / 2, maxZ: z + length / 2, minY: y, maxY: y + 1.2 },
    { minX: x - cabW / 2, maxX: x + cabW / 2, minZ: z - 0.4, maxZ: z + 1.4, minY: y + 1.2, maxY: y + 1.95 },
  ];

  return {
    id,
    name: 'Ağır Kamyonet',
    type: 'pickup',
    group,
    position: group.position,
    rotationY: rotY,
    spawnPosition: new THREE.Vector3(x, y, z),
    spawnRotationY: rotY,
    speed: 0,
    steerAngle: 0,
    maxSpeed: 23,
    reverseSpeed: -8.5,
    accel: 16,
    brakePower: 28,
    friction: 9.8,
    turnRate: 2.4,
    length,
    width,
    height,
    wheels: {
      fl: pivotFL,
      fr: pivotFR,
      rl: rlMesh,
      rr: rrMesh,
      flWheel: flMesh,
      frWheel: frMesh,
    },
    headlightSpotL: headlightBeamL,
    headlightSpotR: headlightBeamR,
    taillightMat,
    colliders,
    hitCooldown: new Map(),
  };
}

// 3. REALISTIC PATROL SEDAN (Police / Tactical Interceptor)
export function createRealisticSedan(
  id: string,
  x: number,
  y: number,
  z: number,
  rotY: number = 0,
  isPolice: boolean = true,
): DrivableVehicle {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotY;

  const length = 4.7;
  const width = 2.0;
  const height = 1.48;

  const blackPaint = getVMat('sedanBlack', () => new THREE.MeshStandardMaterial({
    color: 0x090d16,
    roughness: 0.35,
    metalness: 0.75,
  }));

  const whiteDoors = getVMat('sedanWhite', () => new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.32,
    metalness: 0.3,
  }));

  const darkTrim = getVMat('vDarkSteel', () => new THREE.MeshStandardMaterial({
    color: 0x181c22,
    roughness: 0.45,
    metalness: 0.85,
  }));

  const glassMat = getVMat('vTintedGlass', () => new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.2,
    transmission: 0.88,
    transparent: true,
  }));

  const taillightMat = new THREE.MeshBasicMaterial({ color: 0x991b1b });

  // Chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(width, 0.3, length), darkTrim);
  chassis.position.set(0, 0.35, 0);
  chassis.castShadow = true;
  group.add(chassis);

  // Main Body
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(width, 0.44, length * 0.94), isPolice ? whiteDoors : blackPaint);
  mainBody.position.set(0, 0.65, 0);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  group.add(mainBody);

  // Black Front Hood & Rear Trunk (Police Interceptor styling)
  const hoodL = 1.45;
  const hood = new THREE.Mesh(new THREE.BoxGeometry(width - 0.12, 0.16, hoodL), blackPaint);
  hood.position.set(0, 0.82, length / 2 - hoodL / 2 - 0.08);
  hood.rotation.x = -0.04;
  hood.castShadow = true;
  group.add(hood);

  const trunkL = 1.05;
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(width - 0.12, 0.16, trunkL), blackPaint);
  trunk.position.set(0, 0.82, -length / 2 + trunkL / 2 + 0.08);
  trunk.castShadow = true;
  group.add(trunk);

  // Aerodynamic Passenger Cabin
  const cabinL = 2.15;
  const cabinW = width - 0.16;
  const cabinH = 0.58;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(cabinW, cabinH, cabinL), blackPaint);
  cabin.position.set(0, 1.16, 0.05);
  cabin.castShadow = true;
  cabin.receiveShadow = true;
  group.add(cabin);

  // Windshield & Rear Window
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(cabinW - 0.08, 0.48, 0.05), glassMat);
  windshield.position.set(0, 1.14, 1.08);
  windshield.rotation.x = -0.42;
  group.add(windshield);

  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(cabinW - 0.08, 0.44, 0.05), glassMat);
  rearGlass.position.set(0, 1.14, -0.98);
  rearGlass.rotation.x = 0.38;
  group.add(rearGlass);

  // Police Emergency Lightbar on Roof
  if (isPolice) {
    const barFrame = new THREE.Mesh(new THREE.BoxGeometry(width * 0.65, 0.08, 0.18), darkTrim);
    barFrame.position.set(0, 1.48, 0.1);
    group.add(barFrame);

    const blueStrobe = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.28, 0.08, 0.16),
      getVMat('policeBlue', () => new THREE.MeshBasicMaterial({ color: 0x2563eb })),
    );
    blueStrobe.position.set(-width * 0.16, 1.52, 0.1);
    group.add(blueStrobe);

    const redStrobe = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.28, 0.08, 0.16),
      getVMat('policeRed', () => new THREE.MeshBasicMaterial({ color: 0xef4444 })),
    );
    redStrobe.position.set(width * 0.16, 1.52, 0.1);
    group.add(redStrobe);
  }

  // Headlights & Taillights
  const headlightBeamL = new THREE.SpotLight(0xfff7ed, 4.5, 38, Math.PI / 6, 0.35);
  headlightBeamL.position.set(-0.65, 0.72, length / 2 + 0.15);
  headlightBeamL.target.position.set(-0.65, 0.2, length / 2 + 25);
  group.add(headlightBeamL);
  group.add(headlightBeamL.target);

  const headlightBeamR = new THREE.SpotLight(0xfff7ed, 4.5, 38, Math.PI / 6, 0.35);
  headlightBeamR.position.set(0.65, 0.72, length / 2 + 0.15);
  headlightBeamR.target.position.set(0.65, 0.2, length / 2 + 25);
  group.add(headlightBeamR);
  group.add(headlightBeamR.target);

  [-0.68, 0.68].forEach((hx) => {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.04), getVMat('vHeadlightMat', () => new THREE.MeshBasicMaterial({ color: 0xffffff })));
    head.position.set(hx, 0.72, length / 2 + 0.02);
    group.add(head);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.04), taillightMat);
    tail.position.set(hx, 0.74, -length / 2 - 0.02);
    group.add(tail);
  });

  // Wheels
  const wheelR = 0.35;
  const wheelW = 0.26;

  const pivotFL = new THREE.Group();
  pivotFL.position.set(-width / 2 - 0.04, wheelR, 1.35);
  group.add(pivotFL);
  const { wheelMesh: flMesh, wheelGroup: flGroup } = createDetailedWheel(wheelR, wheelW);
  pivotFL.add(flGroup);

  const pivotFR = new THREE.Group();
  pivotFR.position.set(width / 2 + 0.04, wheelR, 1.35);
  group.add(pivotFR);
  const { wheelMesh: frMesh, wheelGroup: frGroup } = createDetailedWheel(wheelR, wheelW);
  pivotFR.add(frGroup);

  const { wheelMesh: rlMesh, wheelGroup: rlGroup } = createDetailedWheel(wheelR, wheelW);
  rlGroup.position.set(-width / 2 - 0.04, wheelR, -1.35);
  group.add(rlGroup);

  const { wheelMesh: rrMesh, wheelGroup: rrGroup } = createDetailedWheel(wheelR, wheelW);
  rrGroup.position.set(width / 2 + 0.04, wheelR, -1.35);
  group.add(rrGroup);

  const colliders: BoxCollider[] = [
    { minX: x - width / 2, maxX: x + width / 2, minZ: z - length / 2, maxZ: z + length / 2, minY: y, maxY: y + 0.95 },
    { minX: x - cabinW / 2, maxX: x + cabinW / 2, minZ: z - 1.1, maxZ: z + 1.1, minY: y + 0.95, maxY: y + 1.55 },
  ];

  return {
    id,
    name: isPolice ? 'Polis Devriye Aracı' : 'Sivil Sedan',
    type: 'sedan',
    group,
    position: group.position,
    rotationY: rotY,
    spawnPosition: new THREE.Vector3(x, y, z),
    spawnRotationY: rotY,
    speed: 0,
    steerAngle: 0,
    maxSpeed: 25,
    reverseSpeed: -9,
    accel: 18,
    brakePower: 30,
    friction: 10,
    turnRate: 2.6,
    length,
    width,
    height,
    wheels: {
      fl: pivotFL,
      fr: pivotFR,
      rl: rlMesh,
      rr: rrMesh,
      flWheel: flMesh,
      frWheel: frMesh,
    },
    headlightSpotL: headlightBeamL,
    headlightSpotR: headlightBeamR,
    taillightMat,
    colliders,
    hitCooldown: new Map(),
  };
}

// Update vehicle physics and return roadkill events
export function updateDrivableVehicle(
  vehicle: DrivableVehicle,
  dt: number,
  input: { forward: boolean; backward: boolean; left: boolean; right: boolean; handbrake: boolean },
  allCombatants: CombatantState[],
  mapColliders: BoxCollider[],
  onRoadkill: (victim: CombatantState, speed: number) => void,
): void {
  // 1. Acceleration & Braking
  const isBraking = input.backward && vehicle.speed > 0.5;
  if (input.forward) {
    vehicle.speed = Math.min(vehicle.maxSpeed, vehicle.speed + vehicle.accel * dt);
  } else if (input.backward) {
    if (vehicle.speed > 0.5) {
      // Brake
      vehicle.speed = Math.max(0, vehicle.speed - vehicle.brakePower * dt);
    } else {
      // Reverse
      vehicle.speed = Math.max(vehicle.reverseSpeed, vehicle.speed - vehicle.accel * 0.7 * dt);
    }
  } else {
    // Natural rolling friction
    if (vehicle.speed > 0) {
      vehicle.speed = Math.max(0, vehicle.speed - vehicle.friction * dt);
    } else if (vehicle.speed < 0) {
      vehicle.speed = Math.min(0, vehicle.speed + vehicle.friction * dt);
    }
  }

  // Handbrake
  if (input.handbrake) {
    vehicle.speed = THREE.MathUtils.damp(vehicle.speed, 0, 16, dt);
  }

  // Update taillights glow when braking
  if (isBraking || input.handbrake) {
    vehicle.taillightMat.color.setHex(0xff0000);
  } else {
    vehicle.taillightMat.color.setHex(0x991b1b);
  }

  // 2. Steering & Turning
  const targetSteer = input.left ? 0.55 : input.right ? -0.55 : 0;
  vehicle.steerAngle = THREE.MathUtils.damp(vehicle.steerAngle, targetSteer, 14, dt);

  // Turn front wheels visually
  vehicle.wheels.fl.rotation.y = vehicle.steerAngle;
  vehicle.wheels.fr.rotation.y = vehicle.steerAngle;

  // Turn vehicle body based on forward motion and steering
  if (Math.abs(vehicle.speed) > 0.1) {
    const turnMult = vehicle.speed >= 0 ? 1 : -1;
    vehicle.rotationY += vehicle.steerAngle * vehicle.turnRate * (vehicle.speed / vehicle.maxSpeed) * turnMult * dt;
    vehicle.group.rotation.y = vehicle.rotationY;
  }

  // 3. Roll Wheels visually
  const wheelRollSpeed = (vehicle.speed * dt) / 0.44;
  vehicle.wheels.flWheel.rotation.x += wheelRollSpeed;
  vehicle.wheels.frWheel.rotation.x += wheelRollSpeed;
  vehicle.wheels.rl.rotation.x += wheelRollSpeed;
  vehicle.wheels.rr.rotation.x += wheelRollSpeed;

  // 4. Move Vehicle in world (+Z local is front hood & headlights)
  const fwdX = Math.sin(vehicle.rotationY);
  const fwdZ = Math.cos(vehicle.rotationY);

  const nextX = vehicle.position.x + fwdX * vehicle.speed * dt;
  const nextZ = vehicle.position.z + fwdZ * vehicle.speed * dt;

  // Check collision against static map obstacles
  let collidedWithWall = false;
  const halfW = vehicle.width * 0.48;
  const halfL = vehicle.length * 0.48;

  for (const c of mapColliders) {
    if (c.isLadder) continue;
    // Skip if it's the vehicle's own parked colliders
    if (vehicle.colliders.includes(c)) continue;

    if (
      nextX + halfW > c.minX &&
      nextX - halfW < c.maxX &&
      nextZ + halfL > c.minZ &&
      nextZ - halfL < c.maxZ &&
      c.maxY > 0.5
    ) {
      collidedWithWall = true;
      break;
    }
  }

  if (!collidedWithWall) {
    vehicle.position.x = nextX;
    vehicle.position.z = nextZ;
  } else {
    // Crash into wall
    if (Math.abs(vehicle.speed) > 4) {
      sound.playVehicleCrash();
    }
    vehicle.speed = -vehicle.speed * 0.35; // bounce back slightly
  }

  // Sync group position
  vehicle.group.position.x = vehicle.position.x;
  vehicle.group.position.z = vehicle.position.z;

  // Sync vehicle colliders with updated world position & yaw
  const cosR = Math.abs(Math.cos(vehicle.rotationY));
  const sinR = Math.abs(Math.sin(vehicle.rotationY));
  const effHalfX = (vehicle.width * 0.5) * cosR + (vehicle.length * 0.5) * sinR;
  const effHalfZ = (vehicle.width * 0.5) * sinR + (vehicle.length * 0.5) * cosR;
  if (vehicle.colliders[0]) {
    vehicle.colliders[0].minX = vehicle.position.x - effHalfX;
    vehicle.colliders[0].maxX = vehicle.position.x + effHalfX;
    vehicle.colliders[0].minZ = vehicle.position.z - effHalfZ;
    vehicle.colliders[0].maxZ = vehicle.position.z + effHalfZ;
  }
  if (vehicle.colliders[1]) {
    vehicle.colliders[1].minX = vehicle.position.x - effHalfX * 0.72;
    vehicle.colliders[1].maxX = vehicle.position.x + effHalfX * 0.72;
    vehicle.colliders[1].minZ = vehicle.position.z - effHalfZ * 0.72;
    vehicle.colliders[1].maxZ = vehicle.position.z + effHalfZ * 0.72;
  }

  // 5. ROADKILL DETECTION (Ezme mekaniği)
  // Decay hit cooldowns
  vehicle.hitCooldown.forEach((time, id) => {
    if (time > 0) vehicle.hitCooldown.set(id, time - dt);
  });

  const absSpeed = Math.abs(vehicle.speed);
  if (absSpeed > 2.8) {
    const carBox = new THREE.Box3().setFromCenterAndSize(
      new THREE.Vector3(vehicle.position.x, 0.9, vehicle.position.z),
      new THREE.Vector3(vehicle.width + 0.3, 1.8, vehicle.length + 0.4),
    );

    const victimBox = new THREE.Box3();
    const vPos = new THREE.Vector3();

    for (const combatant of allCombatants) {
      if (!combatant.isAlive) continue;
      // Don't hit yourself if driving
      if (combatant.isLocalPlayer) continue;

      const cd = vehicle.hitCooldown.get(combatant.id) || 0;
      if (cd > 0) continue;

      vPos.set(combatant.position[0], 0.9, combatant.position[2]);
      victimBox.setFromCenterAndSize(vPos, new THREE.Vector3(0.8, 1.8, 0.8));

      if (carBox.intersectsBox(victimBox)) {
        vehicle.hitCooldown.set(combatant.id, 0.8);
        onRoadkill(combatant, absSpeed);
      }
    }
  }
}

export function resetVehicleToSpawn(vehicle: DrivableVehicle): void {
  vehicle.position.copy(vehicle.spawnPosition);
  vehicle.rotationY = vehicle.spawnRotationY;
  vehicle.group.position.copy(vehicle.spawnPosition);
  vehicle.group.rotation.y = vehicle.spawnRotationY;
  vehicle.speed = 0;
  vehicle.steerAngle = 0;
  vehicle.wheels.fl.rotation.y = 0;
  vehicle.wheels.fr.rotation.y = 0;
  vehicle.taillightMat.color.setHex(0x991b1b);
  vehicle.hitCooldown.clear();

  const cosR = Math.abs(Math.cos(vehicle.rotationY));
  const sinR = Math.abs(Math.sin(vehicle.rotationY));
  const effHalfX = (vehicle.width * 0.5) * cosR + (vehicle.length * 0.5) * sinR;
  const effHalfZ = (vehicle.width * 0.5) * sinR + (vehicle.length * 0.5) * cosR;
  if (vehicle.colliders[0]) {
    vehicle.colliders[0].minX = vehicle.position.x - effHalfX;
    vehicle.colliders[0].maxX = vehicle.position.x + effHalfX;
    vehicle.colliders[0].minZ = vehicle.position.z - effHalfZ;
    vehicle.colliders[0].maxZ = vehicle.position.z + effHalfZ;
  }
  if (vehicle.colliders[1]) {
    vehicle.colliders[1].minX = vehicle.position.x - effHalfX * 0.72;
    vehicle.colliders[1].maxX = vehicle.position.x + effHalfX * 0.72;
    vehicle.colliders[1].minZ = vehicle.position.z - effHalfZ * 0.72;
    vehicle.colliders[1].maxZ = vehicle.position.z + effHalfZ * 0.72;
  }
}
