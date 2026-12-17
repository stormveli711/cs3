import * as THREE from 'three';
import { MapId, MapMeta } from '../types/game';
import {
  createMilitaryCrate,
  createOilBarrel,
  createPalmTree,
  createSandbagBarrier,
  createRealisticShippingContainer,
  createConcreteJerseyBarrier,
  createWalkInShippingContainer,
  createMilitaryWatchtower,
} from './proceduralModels';
import {
  createRealisticHumvee,
  createRealisticPickup,
  createRealisticSedan,
  DrivableVehicle,
} from './vehicleSystem';

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  isLadder?: boolean;
}

export interface MapData {
  meta: MapMeta;
  sceneGroup: THREE.Group;
  colliders: BoxCollider[];
  vehicles: DrivableVehicle[];
  blueSpawns: [number, number, number][];
  redSpawns: [number, number, number][];
  waypoints: [number, number, number][];
  lanes: [number, number, number][][];
  siteA: [number, number, number];
  siteB: [number, number, number];
}

export const MAPS_CATALOG: Record<MapId, MapMeta> = {
  dust: {
    id: 'dust',
    name: 'Dust Kasabası',
    subtitle: 'Büyük Çöl Karakolu & Tarihi Avlu',
    theme: 'desert',
    description: '220 metrelik devasa operasyon alanı: Çıkılabilir keskin nişancı kuleleri, askeri Humvee ve devriye araçları, içine girilebilir konteynerler ve 8v8 büyük takım çatışması.',
    skyColor: 0xd9c5a0,
    fogColor: 0xd4b996,
    ambientColor: 0xffedd5,
    sunColor: 0xfff7ed,
    accentColor: '#f59e0b',
  },
  bunker: {
    id: 'bunker',
    name: 'Siber Sığınak',
    subtitle: 'Yeraltı Savunma Üssü',
    theme: 'cyber',
    description: '180 metrelik genişletilmiş askeri tesis: Taktik zırhlı araç hangarları, güvenlik gözetleme kuleleri, sunucu salonları ve 8v8 operasyon.',
    skyColor: 0x090d16,
    fogColor: 0x0b1120,
    ambientColor: 0x1e293b,
    sunColor: 0x38bdf8,
    accentColor: '#06b6d4',
  },
  harbor: {
    id: 'harbor',
    name: 'Liman Hangarı',
    subtitle: 'Konteyner İskelesi & Depo Terminali',
    theme: 'industrial',
    description: '200 metrelik yük konteyneri labirenti: Çıkılabilir rıhtım gözetleme kuleleri, askeri araçlar, tünel konteynerleri ve 8v8 çatışma caddeleri.',
    skyColor: 0x94a3b8,
    fogColor: 0x64748b,
    ambientColor: 0x334155,
    sunColor: 0xf8fafc,
    accentColor: '#10b981',
  },
};

// Texture Generators (512px SRGBColorSpace)
function createSandstoneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#dfc59c');
  grad.addColorStop(0.75, '#d2b282');
  grad.addColorStop(1, '#b89460');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle Ashlar masonry mortar courses
  ctx.strokeStyle = 'rgba(130, 96, 54, 0.18)';
  ctx.lineWidth = 2;
  for (let row = 0; row < 8; row++) {
    const y = row * 64;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
    const offset = (row % 2) * 64;
    for (let col = offset; col < 512; col += 128) {
      ctx.beginPath();
      ctx.moveTo(col, y);
      ctx.lineTo(col, y + 64);
      ctx.stroke();
    }
  }

  // Layered stucco grain & sun-baked speckles
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(176, 138, 86, 0.25)' : 'rgba(246, 228, 194, 0.22)';
    ctx.fillRect(x, y, 2 + Math.random() * 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createCobblestoneLaneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#a89274';
  ctx.fillRect(0, 0, 512, 512);

  for (let r = 0; r < 16; r++) {
    const y = r * 32;
    const xOff = (r % 2) * 24;
    for (let c = -1; c < 12; c++) {
      const x = c * 48 + xOff;
      const v = Math.floor(155 + Math.random() * 34);
      ctx.fillStyle = `rgb(${v + 12}, ${v}, ${v - 18})`;
      ctx.fillRect(x + 2, y + 2, 44, 28);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createWoodDoorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#5c3c22';
  ctx.fillRect(0, 0, 256, 512);

  for (let p = 0; p < 6; p++) {
    const x = p * (256 / 6);
    ctx.fillStyle = p % 2 === 0 ? '#664326' : '#53351d';
    ctx.fillRect(x + 2, 0, 256 / 6 - 4, 512);
    ctx.fillStyle = '#2d1a0b';
    ctx.fillRect(x, 0, 2, 512);
  }
  // Iron reinforcement horizontal straps
  ctx.fillStyle = '#1f242b';
  ctx.fillRect(0, 80, 256, 22);
  ctx.fillRect(0, 410, 256, 22);
  ctx.fillStyle = '#64748b';
  for (let r = 20; r < 245; r += 44) {
    ctx.beginPath();
    ctx.arc(r, 91, 4, 0, Math.PI * 2);
    ctx.arc(r, 421, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTileFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#162032';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle brushed metal plating variations
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#1b273c' : '#172235';
      ctx.fillRect(c * 128 + 4, r * 128 + 4, 120, 120);
      // Corner panel rivets
      ctx.fillStyle = '#334155';
      [[14, 14], [114, 14], [14, 114], [114, 114]].forEach(([rx, ry]) => {
        ctx.fillRect(c * 128 + rx, r * 128 + ry, 4, 4);
      });
    }
  }
  ctx.strokeStyle = '#090f1a';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 512; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createAsphaltPortTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3b4554';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.16)';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createSiteRingTexture(letter: 'A' | 'B', hexColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  // Dashed tactical perimeter ring
  ctx.strokeStyle = hexColor;
  ctx.lineWidth = 18;
  ctx.setLineDash([42, 24]);
  ctx.beginPath();
  ctx.arc(256, 256, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(256, 256, 176, 0, Math.PI * 2);
  ctx.stroke();

  // Bold Military Stencil Letter
  ctx.fillStyle = hexColor;
  ctx.font = '900 180px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 256, 264);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildMap(mapId: MapId): MapData {
  const meta = MAPS_CATALOG[mapId] || MAPS_CATALOG.dust;
  const sceneGroup = new THREE.Group();
  sceneGroup.name = `map_${mapId}`;
  const colliders: BoxCollider[] = [];
  const vehicles: DrivableVehicle[] = [];

  function addStaticBox(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    material: THREE.Material,
    hasCollision = true,
  ): THREE.Mesh {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    sceneGroup.add(mesh);

    if (hasCollision) {
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        minY: y,
        maxY: y + h,
      });
    }
    return mesh;
  }

  let blueSpawns: [number, number, number][] = [];
  let redSpawns: [number, number, number][] = [];
  let waypoints: [number, number, number][] = [];
  let lanes: [number, number, number][][] = [];
  let siteA: [number, number, number] = [0, 0, 0];
  let siteB: [number, number, number] = [0, 0, 0];

  if (mapId === 'dust') {
    const sandTex = createSandstoneTexture();
    sandTex.repeat.set(30, 30);
    const sandMat = new THREE.MeshStandardMaterial({
      map: sandTex,
      color: 0xe6ca94,
      roughness: 0.92,
    });

    const wallTex = createSandstoneTexture();
    wallTex.repeat.set(5, 2);
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      color: 0xdcc092,
      roughness: 0.82,
    });

    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xaa834d,
      roughness: 0.72,
    });

    const cobbleTex = createCobblestoneLaneTexture();
    cobbleTex.repeat.set(4, 16);
    const cobbleMat = new THREE.MeshStandardMaterial({
      map: cobbleTex,
      roughness: 0.86,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const shutterWoodMat = new THREE.MeshStandardMaterial({
      color: 0x4b321d,
      roughness: 0.85,
    });

    // Extended Desert Floor (360m x 360m so terrain extends naturally beyond outer boundary)
    const groundGeo = new THREE.PlaneGeometry(360, 360);
    const ground = new THREE.Mesh(groundGeo, sandMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    sceneGroup.add(ground);

    // Cobblestone Tactical Pathways (Mid Avenue, Site A Plaza, Site B Plaza)
    const addPathOverlay = (x: number, z: number, w: number, d: number) => {
      const road = new THREE.Mesh(new THREE.PlaneGeometry(w, d), cobbleMat);
      road.rotation.x = -Math.PI / 2;
      road.position.set(x, 0.02, z);
      road.receiveShadow = true;
      sceneGroup.add(road);
    };
    addPathOverlay(0, 0, 14, 152);      // Main Mid Avenue
    addPathOverlay(54, -2, 16, 136);    // Long A Boulevard
    addPathOverlay(-54, 2, 16, 136);    // B Corridor Plaza

    // Architectural Building Detail Helper (plinths, parapet trim, shuttered windows)
    const decorateBuildingBlock = (cx: number, cz: number, w: number, h: number, d: number) => {
      // Base sandstone plinth molding
      addStaticBox(cx, 0, cz, w + 0.36, 0.85, d + 0.36, trimMat, false);
      // Top cornice lip
      addStaticBox(cx, h - 0.35, cz, w + 0.45, 0.45, d + 0.45, trimMat, false);
      // Recessed upper-story wooden window shutters on side faces
      const winCount = Math.max(1, Math.floor(Math.max(w, d) / 14));
      for (let i = 0; i < winCount; i++) {
        const offset = (i - (winCount - 1) / 2) * 11;
        if (d >= w) {
          addStaticBox(cx - w / 2 - 0.05, h * 0.56, cz + offset, 0.14, 1.35, 1.0, shutterWoodMat, false);
          addStaticBox(cx + w / 2 + 0.05, h * 0.56, cz + offset, 0.14, 1.35, 1.0, shutterWoodMat, false);
        } else {
          addStaticBox(cx + offset, h * 0.56, cz - d / 2 - 0.05, 1.0, 1.35, 0.14, shutterWoodMat, false);
          addStaticBox(cx + offset, h * 0.56, cz + d / 2 + 0.05, 1.0, 1.35, 0.14, shutterWoodMat, false);
        }
      }
    };

    // Desert Dune Ridges & Distant Citadel Skyline Silhouettes Outside Playable Perimeter
    const duneMat = new THREE.MeshStandardMaterial({ color: 0xd3b17a, roughness: 0.96 });
    const skylineMat = new THREE.MeshStandardMaterial({ color: 0xc2a173, roughness: 0.9 });
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const r = 122 + (i % 3) * 14;
      const dx = Math.cos(ang) * r;
      const dz = Math.sin(ang) * r;
      const bW = 14 + (i % 4) * 5;
      const bH = 12 + (i % 3) * 7;
      const bD = 14 + ((i + 1) % 3) * 4;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(bW, bH, bD), skylineMat);
      tower.position.set(dx, bH / 2 - 0.5, dz);
      tower.rotation.y = ang * 0.5;
      sceneGroup.add(tower);

      if (i % 3 === 0) {
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(bW * 0.36, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
          trimMat,
        );
        dome.position.set(dx, bH - 0.5, dz);
        sceneGroup.add(dome);
      }
      const dune = new THREE.Mesh(new THREE.ConeGeometry(28, 8 + (i % 2) * 4, 8), duneMat);
      dune.position.set(Math.cos(ang + 0.2) * (r + 18), 3.2, Math.sin(ang + 0.2) * (r + 18));
      dune.scale.set(1.6, 1, 1.2);
      sceneGroup.add(dune);
    }

    // Natural Desert Outer Perimeter Walls (200m playable boundary)
    addStaticBox(0, 0, -100, 200, 9, 4, wallMat);
    addStaticBox(0, 0, 100, 200, 9, 4, wallMat);
    addStaticBox(-100, 0, 0, 4, 9, 200, wallMat);
    addStaticBox(100, 0, 0, 4, 9, 200, wallMat);

    // === 1. MIDDLE LANE (Mid) ===
    // Mid corridor dividers with CS2 facade architecture
    addStaticBox(-18, 0, 0, 12, 7, 64, wallMat);
    decorateBuildingBlock(-18, 0, 12, 7, 64);
    addStaticBox(18, 0, 0, 12, 7, 64, wallMat);
    decorateBuildingBlock(18, 0, 12, 7, 64);

    // CS2 Mid Double Doors choke point (North Mid) + Sandstone Overhead Archway
    addStaticBox(-5.5, 0, -22, 5, 6, 2, trimMat);
    addStaticBox(5.5, 0, -22, 5, 6, 2, trimMat);
    addStaticBox(0, 5.2, -22, 16, 1.8, 2.2, wallMat, false);

    const doorMat = new THREE.MeshStandardMaterial({
      map: createWoodDoorTexture(),
      roughness: 0.78,
      metalness: 0.08,
    });
    const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(2.35, 5.1, 0.22), doorMat);
    leftDoor.position.set(-2.35, 2.55, -21.8);
    leftDoor.rotation.y = 0.24;
    leftDoor.castShadow = true;
    sceneGroup.add(leftDoor);

    const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(2.35, 5.1, 0.22), doorMat);
    rightDoor.position.set(2.35, 2.55, -22.2);
    rightDoor.rotation.y = -0.28;
    rightDoor.castShadow = true;
    sceneGroup.add(rightDoor);

    // Market Cloth Awnings (Vibrant Dust Bazaar Sun Canopies over Mid & Site A)
    const addMarketAwning = (ax: number, ay: number, az: number, aw: number, ad: number, hex: number, rotY = 0) => {
      const cloth = new THREE.Mesh(
        new THREE.BoxGeometry(aw, 0.09, ad),
        new THREE.MeshStandardMaterial({ color: hex, roughness: 0.92, side: THREE.DoubleSide }),
      );
      cloth.position.set(ax, ay, az);
      cloth.rotation.set(0.14, rotY, 0);
      cloth.castShadow = true;
      sceneGroup.add(cloth);
    };
    addMarketAwning(-10.5, 4.3, 18, 4.2, 7.5, 0xb45309);
    addMarketAwning(10.5, 4.3, -10, 4.2, 7.5, 0x1e40af);
    addMarketAwning(44, 4.4, -36, 4.8, 7.2, 0x991b1b);

    // Overhead Catwalk Bridge connecting A and B sides over Mid
    const catwalk = addStaticBox(0, 5.8, 0, 24, 1.2, 5, trimMat, true);
    catwalk.castShadow = true;

    // Catwalk guardrails
    addStaticBox(0, 6.7, -2.4, 24, 0.9, 0.2, trimMat, true);
    addStaticBox(0, 6.7, 2.4, 24, 0.9, 0.2, trimMat, true);

    // === 2. LONG A LANE (East Side) ===
    // Long A Street building walls + Facade Details
    addStaticBox(42, 0, 26, 20, 7, 40, wallMat);
    decorateBuildingBlock(42, 0, 20, 7, 40);
    addStaticBox(42, 0, -26, 20, 7, 40, wallMat);
    decorateBuildingBlock(42, 0, 20, 7, 40);

    // Long A Pit (protective bunker & sniper ramp)
    addStaticBox(64, 0, 48, 16, 2.2, 14, trimMat);
    addStaticBox(64, 2.2, 41, 16, 1.0, 1.2, trimMat);

    // Site A Courtyard & Platform
    siteA = [52, 0, -48];
    // A Site elevated plateau
    addStaticBox(52, 0, -58, 30, 1.5, 24, trimMat);
    addStaticBox(52, 0, -74, 34, 6, 8, wallMat);
    addStaticBox(72, 0, -48, 8, 6, 38, wallMat);

    // Ramp up to A Site
    addStaticBox(52, 0, -44, 8, 0.8, 4, trimMat);

    // === 3. B TUNNELS & B SITE (West Side) ===
    // Upper B Tunnel enclosing walls + Architecture
    addStaticBox(-46, 0, -22, 24, 7, 36, wallMat);
    decorateBuildingBlock(-46, 0, 24, 7, 36);
    addStaticBox(-46, 0, 18, 24, 7, 30, wallMat);
    decorateBuildingBlock(-46, 0, 24, 7, 30);

    // Tunnel covered ceiling section with arched sandstone beams
    const tunnelRoof = addStaticBox(-46, 6.8, -2, 24, 0.8, 20, wallMat, false);
    tunnelRoof.castShadow = true;

    // Site B Fortified Courtyard
    siteB = [-54, 0, 44];
    // B Site elevated platform & chemical storage silo
    addStaticBox(-54, 0, 56, 30, 1.5, 24, trimMat);
    addStaticBox(-54, 0, 72, 34, 6, 8, wallMat);
    addStaticBox(-74, 0, 44, 8, 6, 38, wallMat);

    // B Chemical Silo Tower (Realistic Industrial Curved Tank with Welded Ribs & Warning Decal)
    const siloMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.75,
      roughness: 0.28,
    });
    const siloDarkMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.85,
      roughness: 0.35,
    });
    const bSilo = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.2, 7.8, 32),
      siloMat,
    );
    bSilo.position.set(-54, 3.9, 54);
    bSilo.castShadow = true;
    bSilo.receiveShadow = true;
    sceneGroup.add(bSilo);

    // Domed Top Cap
    const domeCap = new THREE.Mesh(
      new THREE.SphereGeometry(4.2, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      siloMat,
    );
    domeCap.position.set(-54, 7.8, 54);
    domeCap.castShadow = true;
    sceneGroup.add(domeCap);

    // Welded Structural Steel Torus Rings
    [-1.8, 0, 1.8].forEach((ry) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(4.24, 0.08, 8, 32), siloDarkMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(-54, 3.9 + ry, 54);
      sceneGroup.add(ring);
    });

    // Yellow / Black Chemical Hazard Strip
    const hazardMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.4,
      metalness: 0.1,
    });
    const hazardBand = new THREE.Mesh(
      new THREE.CylinderGeometry(4.25, 4.25, 0.4, 32),
      hazardMat,
    );
    hazardBand.position.set(-54, 4.8, 54);
    sceneGroup.add(hazardBand);

    colliders.push({
      minX: -58.5,
      maxX: -49.5,
      minZ: 49.5,
      maxZ: 58.5,
      minY: 0,
      maxY: 8.5,
    });

    // === 4. SPAWN BASES FOR 8v8 (16 Players) ===
    // Blue Team (CT) Spawn at South [z = 84]
    blueSpawns = [
      [-21, 0, 84],
      [-15, 0, 84],
      [-9, 0, 84],
      [-3, 0, 84],
      [3, 0, 84],
      [9, 0, 84],
      [15, 0, 84],
      [21, 0, 84],
    ];

    // Red Team (T) Spawn at North [z = -84]
    redSpawns = [
      [-21, 0, -84],
      [-15, 0, -84],
      [-9, 0, -84],
      [-3, 0, -84],
      [3, 0, -84],
      [9, 0, -84],
      [15, 0, -84],
      [21, 0, -84],
    ];

    // CT Spawn protective barriers
    addStaticBox(0, 0, 92, 52, 4, 3, wallMat);
    // T Spawn protective barriers
    addStaticBox(0, 0, -92, 52, 4, 3, wallMat);

    // === 5. CLIMBABLE MILITARY WATCHTOWERS (Sniper Perches) ===
    // 1. Long A / Pit Sniper Tower (overlooking Long A street)
    const towerLongA = createMilitaryWatchtower(74, 0, 36, -Math.PI / 2, { platformHeight: 5.6 });
    sceneGroup.add(towerLongA.group);
    colliders.push(...towerLongA.colliders);

    // 2. Mid Courtyard Observation Tower (overlooking Mid corridor & Double Doors)
    const towerMid = createMilitaryWatchtower(-18, 0, -34, 0, { platformHeight: 5.6 });
    sceneGroup.add(towerMid.group);
    colliders.push(...towerMid.colliders);

    // 3. B Site Defensive Overwatch Tower
    const towerB = createMilitaryWatchtower(-74, 0, 24, Math.PI / 4, { platformHeight: 5.6 });
    sceneGroup.add(towerB.group);
    colliders.push(...towerB.colliders);

    // === 6. REALISTIC DRIVABLE 3D VEHICLES (3 Lined-Up at Each Spawn + Mid Support) ===
    // Blue Team (CT) Motor Pool: 3 vehicles lined up side-by-side facing North (-Z -> rotY = Math.PI)
    const blueConvoyDust = [
      createRealisticHumvee('humvee_dust_blue_1', -9, 0, 73, Math.PI),
      createRealisticPickup('pickup_dust_blue_2', 0, 0, 73, Math.PI),
      createRealisticSedan('sedan_dust_blue_3', 9, 0, 73, Math.PI, true),
    ];
    blueConvoyDust.forEach((v) => {
      sceneGroup.add(v.group);
      colliders.push(...v.colliders);
      vehicles.push(v);
    });

    // Red Team (T) Motor Pool: 3 vehicles lined up side-by-side facing South (+Z -> rotY = 0)
    const redConvoyDust = [
      createRealisticHumvee('humvee_dust_red_1', -9, 0, -73, 0),
      createRealisticPickup('pickup_dust_red_2', 0, 0, -73, 0),
      createRealisticSedan('sedan_dust_red_3', 9, 0, -73, 0, false),
    ];
    redConvoyDust.forEach((v) => {
      sceneGroup.add(v.group);
      colliders.push(...v.colliders);
      vehicles.push(v);
    });

    // Mid-field tactical vehicles in open zones
    const humveeLongA = createRealisticHumvee('humvee_dust_longA', 56, 0, 14, -0.35);
    sceneGroup.add(humveeLongA.group);
    colliders.push(...humveeLongA.colliders);
    vehicles.push(humveeLongA);

    const pickupB = createRealisticPickup('pickup_dust_b', -32, 0, 28, 0.45);
    sceneGroup.add(pickupB.group);
    colliders.push(...pickupB.colliders);
    vehicles.push(pickupB);

    // === 7. COVERS (Crates, Barrels, Sandbags) ===
    const cratePositions = [
      // Site A
      [46, -40], [48, -40], [47, -42], [58, -50], [60, -50],
      // Long A
      [64, 22], [64, 24], [62, -8],
      // Mid
      [0, -32], [4, -10], [-4, 10], [0, 36],
      // B Tunnels & Site B
      [-50, 32], [-48, 32], [-60, 48], [-62, 48],
      [-42, -12], [-42, 4],
      // Spawns
      [-16, 68], [16, 68], [-16, -68], [16, -68],
    ];

    cratePositions.forEach(([cx, cz]) => {
      const crate = createMilitaryCrate();
      crate.position.set(cx, 0, cz);
      sceneGroup.add(crate);
      colliders.push({
        minX: cx - 0.7,
        maxX: cx + 0.7,
        minZ: cz - 0.7,
        maxZ: cz + 0.7,
        minY: 0,
        maxY: 1.5,
      });
    });

    // Barrels
    const barrelPositions = [
      [44, -46], [-44, 46], [8, -4], [-8, 4],
      [66, 34], [-66, 26], [2, 54], [-2, -54],
    ];
    barrelPositions.forEach(([bx, bz]) => {
      const barrel = createOilBarrel();
      barrel.position.set(bx, 0, bz);
      sceneGroup.add(barrel);
      colliders.push({
        minX: bx - 0.45,
        maxX: bx + 0.45,
        minZ: bz - 0.45,
        maxZ: bz + 0.45,
        minY: 0,
        maxY: 1.3,
      });
    });

    // Sandbags
    [
      [0, 52], [0, -52],
      [54, -38], [-54, 38],
      [66, 12], [-66, 12],
      [0, 20], [0, -20],
    ].forEach(([sx, sz]) => {
      const sb = createSandbagBarrier();
      sb.position.set(sx, 0, sz);
      sceneGroup.add(sb);
      colliders.push({
        minX: sx - 1.2,
        maxX: sx + 1.2,
        minZ: sz - 0.4,
        maxZ: sz + 0.4,
        minY: 0,
        maxY: 1.0,
      });
    });

    // Walk-In & Climbable Military Shipping Containers (Enter inside + Climb on roof via ladder/crates)
    const dustContainers: Array<{
      x: number;
      z: number;
      rotY: number;
      colorTheme: 'sand' | 'green' | 'grey';
      shippingLine: string;
      serial: string;
      isTunnel?: boolean;
    }> = [
      { x: 64, z: 24, rotY: Math.PI / 2, colorTheme: 'sand', shippingLine: 'US FORCES', serial: 'USMC 901422-7', isTunnel: false },
      { x: -52, z: 16, rotY: 0, colorTheme: 'green', shippingLine: 'UN PEACEKEEPING', serial: 'UNPK 440192-3', isTunnel: true },
      { x: -28, z: -10, rotY: Math.PI / 2, colorTheme: 'grey', shippingLine: 'DEFENSE LOGISTICS', serial: 'DLA 782011-4', isTunnel: false },
    ];

    dustContainers.forEach(({ x, z, rotY, colorTheme, shippingLine, serial, isTunnel }) => {
      const { group: contGroup, colliders: contColliders } = createWalkInShippingContainer(
        x, 0, z, rotY, {
          length: 7.5,
          height: 2.9,
          width: 2.8,
          colorTheme,
          shippingLine,
          serial,
          isTunnel: isTunnel ?? false,
          hasLadder: true,
          hasSteppingCrates: true,
        },
      );
      sceneGroup.add(contGroup);
      colliders.push(...contColliders);
    });

    // Heavy Reinforced Concrete K-Rail Jersey Barriers at Choke Points
    const jerseyBarriers: Array<{ x: number; z: number; rotY: number }> = [
      { x: 0, z: -12, rotY: 0 },
      { x: 56, z: 10, rotY: Math.PI / 2 },
      { x: -56, z: -10, rotY: Math.PI / 2 },
      { x: 14, z: 46, rotY: 0 },
      { x: -14, z: -46, rotY: 0 },
    ];
    jerseyBarriers.forEach(({ x, z, rotY }) => {
      const jb = createConcreteJerseyBarrier();
      jb.position.set(x, 0, z);
      jb.rotation.y = rotY;
      sceneGroup.add(jb);
      const isRot = Math.abs(rotY) > 0.1;
      const bw = isRot ? 0.76 : 3.5;
      const bd = isRot ? 3.5 : 0.76;
      colliders.push({
        minX: x - bw / 2,
        maxX: x + bw / 2,
        minZ: z - bd / 2,
        maxZ: z + bd / 2,
        minY: 0,
        maxY: 1.15,
      });
    });

    // Decorative Palm Trees in Courtyards
    const palmPositions = [
      [-78, -78], [78, 78], [-78, 78], [78, -78],
      [-32, 54], [32, -54], [78, 0], [-78, 0],
    ];
    palmPositions.forEach(([px, pz]) => {
      const palm = createPalmTree();
      palm.position.set(px, 0, pz);
      sceneGroup.add(palm);
      colliders.push({
        minX: px - 0.5,
        maxX: px + 0.5,
        minZ: pz - 0.5,
        maxZ: pz + 0.5,
        minY: 0,
        maxY: 6,
      });
    });

    // Bombsite Stencil Decals (A & B tactical circles)
    const aDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(9.5, 9.5),
      new THREE.MeshStandardMaterial({
        map: createSiteRingTexture('A', '#ef4444'),
        transparent: true,
        opacity: 0.85,
        roughness: 0.88,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    aDecal.rotation.x = -Math.PI / 2;
    aDecal.position.set(siteA[0], 0.03, siteA[2]);
    sceneGroup.add(aDecal);

    const bDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(9.5, 9.5),
      new THREE.MeshStandardMaterial({
        map: createSiteRingTexture('B', '#3b82f6'),
        transparent: true,
        opacity: 0.85,
        roughness: 0.88,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    bDecal.rotation.x = -Math.PI / 2;
    bDecal.position.set(siteB[0], 0.03, siteB[2]);
    sceneGroup.add(bDecal);

    // Warm Courtyard Lantern Posts
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.6 });
    [[-11.5, 36], [11.5, -36], [42, -52], [-42, 42]].forEach(([lx, lz]) => {
      addStaticBox(lx, 0, lz, 0.25, 4.4, 0.25, shutterWoodMat, false);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), lampMat);
      bulb.position.set(lx, 4.5, lz);
      sceneGroup.add(bulb);
    });

    // Clean, unobstructed tactical lanes & waypoints spanning the 220m Dust arena
    lanes = [
      // Lane 0: Mid Avenue -> Double Doors
      [[-15, 0, 76], [-5, 0, 44], [-5, 0, 14], [0, 0, -14], [0, 0, -22], [0, 0, -38], [15, 0, -64]],
      // Lane 1: Inner East Alley (between Mid & Long A buildings)
      [[16, 0, 78], [28, 0, 58], [28, 0, 26], [28, 0, 0], [28, 0, -28], [28, 0, -58], [16, 0, -78]],
      // Lane 2: Outer Long A Boulevard -> Site A
      [[24, 0, 76], [50, 0, 62], [62, 0, 32], [62, 0, 2], [62, 0, -26], [52, 0, -40], [30, 0, -48], [26, 0, -68]],
      // Lane 3: Inner West Alley (between Mid & B Tunnels)
      [[-16, 0, 78], [-28, 0, 58], [-28, 0, 34], [-28, 0, 0], [-28, 0, -34], [-28, 0, -58], [-16, 0, -78]],
      // Lane 4: Outer West Flank -> Site B
      [[-24, 0, 76], [-44, 0, 42], [-64, 0, 22], [-64, 0, 0], [-64, 0, -26], [-62, 0, -52], [-28, 0, -66]],
    ];

    waypoints = lanes.flat();
  } else if (mapId === 'bunker') {
    // --- CYBER BUNKER (140m Expanded Facility) ---
    const floorTex = createTileFloorTexture();
    floorTex.repeat.set(16, 16);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.35,
      metalness: 0.65,
    });

    const steelWallMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.4,
      metalness: 0.7,
    });

    const neonCyan = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.5,
    });

    const neonOrange = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xf97316,
      emissiveIntensity: 1.5,
    });

    // Floor
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), floorMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    sceneGroup.add(ground);

    // Subterranean Hangar Overhead Ceiling Vault & Glowing Skylight Panels (Non-colliding)
    const ceilingMat = new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.6, metalness: 0.6 });
    addStaticBox(0, 8.2, 0, 134, 0.6, 134, ceilingMat, false);
    for (let z = -48; z <= 48; z += 24) {
      addStaticBox(0, 7.6, z, 128, 0.6, 1.4, steelWallMat, false);
      const skyPanel = new THREE.Mesh(new THREE.BoxGeometry(84, 0.12, 1.6), neonCyan);
      skyPanel.position.set(0, 8.12, z + 12);
      sceneGroup.add(skyPanel);
    }

    // Outer Perimeter Blast Walls (130m) + Ribbed Steel Buttresses
    addStaticBox(0, 0, -65, 130, 8.4, 4, steelWallMat);
    addStaticBox(0, 0, 65, 130, 8.4, 4, steelWallMat);
    addStaticBox(-65, 0, 0, 4, 8.4, 130, steelWallMat);
    addStaticBox(65, 0, 0, 4, 8.4, 130, steelWallMat);
    for (let p = -50; p <= 50; p += 20) {
      addStaticBox(-62.5, 0, p, 1.2, 8.2, 1.8, steelWallMat, false);
      addStaticBox(62.5, 0, p, 1.2, 8.2, 1.8, steelWallMat, false);
    }

    // Central Reactor Core Tower + Accent Glow
    const core = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 8.2, 28), steelWallMat);
    core.position.set(0, 4.1, 0);
    sceneGroup.add(core);
    colliders.push({
      minX: -6.5,
      maxX: 6.5,
      minZ: -6.5,
      maxZ: 6.5,
      minY: 0,
      maxY: 8,
    });

    // Neon Reactor Containment Rings & Ambient Light
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(6.6, 0.2, 8, 28), neonCyan);
    ring1.rotation.x = Math.PI / 2;
    ring1.position.set(0, 2.8, 0);
    sceneGroup.add(ring1);

    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(6.6, 0.2, 8, 28), neonOrange);
    ring2.rotation.x = Math.PI / 2;
    ring2.position.set(0, 5.4, 0);
    sceneGroup.add(ring2);

    const reactorLight = new THREE.PointLight(0x06b6d4, 2.5, 42);
    reactorLight.position.set(0, 6.2, 10);
    sceneGroup.add(reactorLight);

    // Server Corridors & Partitions + Glowing Server Rack Cabinets
    addStaticBox(-28, 0, 0, 6, 6.2, 48, steelWallMat);
    addStaticBox(28, 0, 0, 6, 6.2, 48, steelWallMat);

    const rackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.8 });
    for (let rz = -18; rz <= 18; rz += 9) {
      // Cyan server blades on west wall, Amber blades on east wall
      const rackW = new THREE.Mesh(new THREE.BoxGeometry(0.9, 3.6, 3.2), rackMat);
      rackW.position.set(-24.4, 1.8, rz);
      sceneGroup.add(rackW);
      const ledW = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.8, 0.14), neonCyan);
      ledW.position.set(-23.9, 1.9, rz + 0.6);
      sceneGroup.add(ledW);

      const rackE = new THREE.Mesh(new THREE.BoxGeometry(0.9, 3.6, 3.2), rackMat);
      rackE.position.set(24.4, 1.8, rz);
      sceneGroup.add(rackE);
      const ledE = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.8, 0.14), neonOrange);
      ledE.position.set(23.9, 1.9, rz - 0.6);
      sceneGroup.add(ledE);
    }

    // Neon wall strips
    const stripA = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.25, 44), neonCyan);
    stripA.position.set(-24.9, 4.4, 0);
    sceneGroup.add(stripA);

    const stripB = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.25, 44), neonOrange);
    stripB.position.set(24.9, 4.4, 0);
    sceneGroup.add(stripB);

    // Security Overwatch Tower inside Bunker Vault
    const bunkerTower = createMilitaryWatchtower(0, 0, 0, 0, { platformHeight: 5.2, colorTheme: 'industrial' });
    sceneGroup.add(bunkerTower.group);
    colliders.push(...bunkerTower.colliders);

    // Bunker Motor Pools: 3 lined-up vehicles at Blue Spawn & 3 lined-up vehicles at Red Spawn
    const blueConvoyBunker = [
      createRealisticHumvee('humvee_bunker_blue_1', -9, 0, 45, Math.PI),
      createRealisticPickup('pickup_bunker_blue_2', 0, 0, 45, Math.PI),
      createRealisticSedan('sedan_bunker_blue_3', 9, 0, 45, Math.PI, true),
    ];
    blueConvoyBunker.forEach((v) => {
      sceneGroup.add(v.group);
      colliders.push(...v.colliders);
      vehicles.push(v);
    });

    const redConvoyBunker = [
      createRealisticHumvee('humvee_bunker_red_1', -9, 0, -45, 0),
      createRealisticPickup('pickup_bunker_red_2', 0, 0, -45, 0),
      createRealisticSedan('sedan_bunker_red_3', 9, 0, -45, 0, false),
    ];
    redConvoyBunker.forEach((v) => {
      sceneGroup.add(v.group);
      colliders.push(...v.colliders);
      vehicles.push(v);
    });

    siteA = [44, 0, -36];
    siteB = [-44, 0, 36];

    // Holographic Tactical Site Pads
    const bunkerSiteA = new THREE.Mesh(
      new THREE.PlaneGeometry(8.5, 8.5),
      new THREE.MeshBasicMaterial({ map: createSiteRingTexture('A', '#f97316'), transparent: true, opacity: 0.85, depthWrite: false }),
    );
    bunkerSiteA.rotation.x = -Math.PI / 2;
    bunkerSiteA.position.set(siteA[0], 0.03, siteA[2]);
    sceneGroup.add(bunkerSiteA);

    const bunkerSiteB = new THREE.Mesh(
      new THREE.PlaneGeometry(8.5, 8.5),
      new THREE.MeshBasicMaterial({ map: createSiteRingTexture('B', '#06b6d4'), transparent: true, opacity: 0.85, depthWrite: false }),
    );
    bunkerSiteB.rotation.x = -Math.PI / 2;
    bunkerSiteB.position.set(siteB[0], 0.03, siteB[2]);
    sceneGroup.add(bunkerSiteB);

    // 8v8 Spawns (16 players)
    blueSpawns = [
      [-21, 0, 56],
      [-15, 0, 56],
      [-9, 0, 56],
      [-3, 0, 56],
      [3, 0, 56],
      [9, 0, 56],
      [15, 0, 56],
      [21, 0, 56],
    ];

    redSpawns = [
      [-21, 0, -56],
      [-15, 0, -56],
      [-9, 0, -56],
      [-3, 0, -56],
      [3, 0, -56],
      [9, 0, -56],
      [15, 0, -56],
      [21, 0, -56],
    ];

    lanes = [
      // West Core Bypass
      [[-16, 0, 52], [-16, 0, 26], [-16, 0, 0], [-16, 0, -26], [-16, 0, -52]],
      // East Core Bypass
      [[16, 0, 52], [16, 0, 26], [16, 0, 0], [16, 0, -26], [16, 0, -52]],
      // Outer West Flank / Site B
      [[-22, 0, 50], [-44, 0, 36], [-46, 0, 10], [-46, 0, -12], [-44, 0, -36], [-22, 0, -50]],
      // Outer East Flank / Site A
      [[22, 0, 50], [44, 0, 36], [46, 0, 10], [46, 0, -12], [44, 0, -36], [22, 0, -50]],
    ];

    waypoints = lanes.flat();

    // Crates
    [
      [14, 18], [-14, -18], [38, 22], [-38, -22],
      [0, 20], [0, -20], [42, -20], [-42, 20],
    ].forEach(([cx, cz]) => {
      const crate = createMilitaryCrate();
      crate.position.set(cx, 0, cz);
      sceneGroup.add(crate);
      colliders.push({
        minX: cx - 0.7,
        maxX: cx + 0.7,
        minZ: cz - 0.7,
        maxZ: cz + 0.7,
        minY: 0,
        maxY: 1.5,
      });
    });
  } else {
    // --- HARBOR (200m Expanded Container Port & Naval Logistics Terminal) ---
    const asphaltTex = createAsphaltPortTexture();
    asphaltTex.repeat.set(20, 20);
    const groundMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      color: 0x526071,
      roughness: 0.82,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(196, 196), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    sceneGroup.add(ground);

    // Surrounding Shimmering Ocean Sea Beyond Dock Quay
    const seaMat = new THREE.MeshStandardMaterial({
      color: 0x164e63,
      roughness: 0.16,
      metalness: 0.45,
    });
    const ocean = new THREE.Mesh(new THREE.PlaneGeometry(380, 380), seaMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.65;
    sceneGroup.add(ocean);

    // Dock Quay Safety Yellow Stripes & Painted A/B Port Stencils
    const dockLineMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.75,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    addStaticBox(0, 0.01, -92.5, 186, 0.04, 0.65, dockLineMat, false);
    addStaticBox(0, 0.01, 92.5, 186, 0.04, 0.65, dockLineMat, false);
    addStaticBox(-92.5, 0.01, 0, 0.65, 0.04, 186, dockLineMat, false);
    addStaticBox(92.5, 0.01, 0, 0.65, 0.04, 186, dockLineMat, false);

    // Towering Steel Shipyard Gantry Cranes Flanking the Harbor
    const craneYellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.42, metalness: 0.55 });
    const craneDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.7 });
    [-82, 82].forEach((gx) => {
      // Twin Crane Legs + Overhead Cantilever Boom
      addStaticBox(gx, 0, -28, 2.2, 16, 2.2, craneYellowMat, false);
      addStaticBox(gx, 0, 28, 2.2, 16, 2.2, craneYellowMat, false);
      addStaticBox(gx, 15.5, 0, 2.6, 2.2, 68, craneYellowMat, false);
      addStaticBox(gx + (gx < 0 ? 12 : -12), 14.8, 0, 24, 1.4, 2.4, craneDarkMat, false);
    });

    // Outer Boundary Walls (190m playable area)
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 });
    addStaticBox(0, 0, -95, 190, 7, 3, fenceMat);
    addStaticBox(0, 0, 95, 190, 7, 3, fenceMat);
    addStaticBox(-95, 0, 0, 3, 7, 190, fenceMat);
    addStaticBox(95, 0, 0, 3, 7, 190, fenceMat);

    // Climbable Watchtowers at Harbor Terminal
    // 1. East Dock Watchtower (overlooking Site A and ship berth)
    const harborTowerEast = createMilitaryWatchtower(54, 0, 42, -Math.PI / 3, { platformHeight: 5.8 });
    sceneGroup.add(harborTowerEast.group);
    colliders.push(...harborTowerEast.colliders);

    // 2. West Crane Yard Watchtower (overlooking Site B and main container avenues)
    const harborTowerWest = createMilitaryWatchtower(-54, 0, -42, Math.PI / 3, { platformHeight: 5.8 });
    sceneGroup.add(harborTowerWest.group);
    colliders.push(...harborTowerWest.colliders);

    // Harbor Motor Pools: 3 lined-up vehicles at Blue Spawn & 3 lined-up vehicles at Red Spawn
    const blueConvoyHarbor = [
      createRealisticHumvee('humvee_harbor_blue_1', -9, 0, 66, Math.PI),
      createRealisticPickup('pickup_harbor_blue_2', 0, 0, 66, Math.PI),
      createRealisticSedan('sedan_harbor_blue_3', 9, 0, 66, Math.PI, true),
    ];
    blueConvoyHarbor.forEach((v) => {
      sceneGroup.add(v.group);
      colliders.push(...v.colliders);
      vehicles.push(v);
    });

    const redConvoyHarbor = [
      createRealisticHumvee('humvee_harbor_red_1', -9, 0, -66, 0),
      createRealisticPickup('pickup_harbor_red_2', 0, 0, -66, 0),
      createRealisticSedan('sedan_harbor_red_3', 9, 0, -66, 0, false),
    ];
    redConvoyHarbor.forEach((v) => {
      sceneGroup.add(v.group);
      colliders.push(...v.colliders);
      vehicles.push(v);
    });

    // Mid-yard tactical vehicles
    const harborPickup = createRealisticPickup('pickup_harbor_mid', -24, 0, 24, -0.65);
    sceneGroup.add(harborPickup.group);
    colliders.push(...harborPickup.colliders);
    vehicles.push(harborPickup);

    const harborHumvee = createRealisticHumvee('humvee_harbor_mid', 20, 0, -24, 0.45);
    sceneGroup.add(harborHumvee.group);
    colliders.push(...harborHumvee.colliders);
    vehicles.push(harborHumvee);

    // Harbor Walk-in Containers (Pass-through tunnels and walk-in armories with ladders)
    const walkInHarborContainers: Array<{
      x: number;
      z: number;
      rotY: number;
      colorTheme: 'blue' | 'red' | 'green' | 'orange' | 'grey';
      shippingLine: string;
      isTunnel?: boolean;
    }> = [
      { x: 0, z: 14, rotY: Math.PI / 2, colorTheme: 'grey', shippingLine: 'PACIFIC CARGO', isTunnel: true },
      { x: 0, z: -14, rotY: Math.PI / 2, colorTheme: 'blue', shippingLine: 'MAERSK', isTunnel: true },
      { x: -38, z: 20, rotY: 0, colorTheme: 'red', shippingLine: 'HAPAG-LLOYD', isTunnel: false },
      { x: 38, z: -20, rotY: 0, colorTheme: 'green', shippingLine: 'EVERGREEN', isTunnel: false },
    ];

    walkInHarborContainers.forEach(({ x, z, rotY, colorTheme, shippingLine, isTunnel }) => {
      const { group: contGroup, colliders: contColliders } = createWalkInShippingContainer(
        x, 0, z, rotY, {
          length: 8.0,
          height: 3.0,
          width: 3.0,
          colorTheme,
          shippingLine,
          isTunnel: isTunnel ?? false,
          hasLadder: true,
          hasSteppingCrates: true,
        },
      );
      sceneGroup.add(contGroup);
      colliders.push(...contColliders);
    });

    // Solid & Stacked Upper Shipping Containers (8.0m x 3.0m x 3.0m)
    const solidContainerConfigs: Array<{
      x: number;
      y: number;
      z: number;
      colorTheme: 'blue' | 'red' | 'green' | 'orange' | 'grey';
      shippingLine: string;
      rotY: number;
    }> = [
      { x: -24, y: 0, z: -24, colorTheme: 'blue', shippingLine: 'MAERSK', rotY: 0 },
      { x: -24, y: 3.0, z: -24, colorTheme: 'red', shippingLine: 'HAPAG-LLOYD', rotY: 0 },
      { x: 24, y: 0, z: 24, colorTheme: 'green', shippingLine: 'EVERGREEN', rotY: 0 },
      { x: 24, y: 3.0, z: 24, colorTheme: 'orange', shippingLine: 'CMA CGM', rotY: 0 },
      { x: -22, y: 0, z: 42, colorTheme: 'orange', shippingLine: 'CMA CGM', rotY: Math.PI / 2 },
      { x: 22, y: 0, z: -42, colorTheme: 'blue', shippingLine: 'SEALAND', rotY: Math.PI / 2 },
      { x: -46, y: 0, z: -44, colorTheme: 'grey', shippingLine: 'ONE LINE', rotY: 0 },
      { x: 46, y: 0, z: 44, colorTheme: 'red', shippingLine: 'HAPAG-LLOYD', rotY: 0 },
    ];

    solidContainerConfigs.forEach(({ x, y, z, colorTheme, shippingLine, rotY }) => {
      const cont = createRealisticShippingContainer({
        length: 8.0,
        height: 3.0,
        width: 3.0,
        colorTheme,
        shippingLine,
      });
      cont.position.set(x, y, z);
      cont.rotation.y = rotY;
      sceneGroup.add(cont);

      const isRot = rotY !== 0;
      const w = isRot ? 3.0 : 8.0;
      const d = isRot ? 8.0 : 3.0;
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        minY: y,
        maxY: y + 3.0,
      });
    });

    // Harbor Concrete Jersey Barriers
    const harborBarriers: Array<{ x: number; z: number; rotY: number }> = [
      { x: 0, z: 0, rotY: 0 },
      { x: 16, z: 14, rotY: Math.PI / 2 },
      { x: -16, z: -14, rotY: Math.PI / 2 },
      { x: -32, z: 48, rotY: 0 },
      { x: 32, z: -48, rotY: 0 },
    ];
    harborBarriers.forEach(({ x, z, rotY }) => {
      const jb = createConcreteJerseyBarrier();
      jb.position.set(x, 0, z);
      jb.rotation.y = rotY;
      sceneGroup.add(jb);
      const isRot = Math.abs(rotY) > 0.1;
      const bw = isRot ? 0.76 : 3.5;
      const bd = isRot ? 3.5 : 0.76;
      colliders.push({
        minX: x - bw / 2,
        maxX: x + bw / 2,
        minZ: z - bd / 2,
        maxZ: z + bd / 2,
        minY: 0,
        maxY: 1.15,
      });
    });

    // Harbor Industrial Barrels (Red, Blue, Yellow)
    const harborBarrels: Array<{ x: number; z: number; theme: 'red' | 'blue' | 'yellow' }> = [
      { x: -28, z: -20, theme: 'red' },
      { x: -27, z: -21, theme: 'yellow' },
      { x: 28, z: 20, theme: 'blue' },
      { x: 29, z: 21, theme: 'red' },
      { x: 4, z: 16, theme: 'yellow' },
      { x: -4, z: -16, theme: 'blue' },
      { x: 34, z: -34, theme: 'red' },
      { x: -34, z: 34, theme: 'red' },
    ];
    harborBarrels.forEach(({ x, z, theme }) => {
      const b = createOilBarrel(theme);
      b.position.set(x, 0, z);
      sceneGroup.add(b);
      colliders.push({
        minX: x - 0.45,
        maxX: x + 0.45,
        minZ: z - 0.45,
        maxZ: z + 0.45,
        minY: 0,
        maxY: 1.3,
      });
    });

    // Harbor Military Weapons Crates
    [
      [-18, -28], [18, 28], [-38, 24], [38, -24],
      [10, 48], [-10, -48],
    ].forEach(([cx, cz]) => {
      const c = createMilitaryCrate();
      c.position.set(cx, 0, cz);
      sceneGroup.add(c);
      colliders.push({
        minX: cx - 0.7,
        maxX: cx + 0.7,
        minZ: cz - 0.7,
        maxZ: cz + 0.7,
        minY: 0,
        maxY: 1.5,
      });
    });

    siteA = [42, 0, -42];
    siteB = [-42, 0, 42];

    const harborSiteA = new THREE.Mesh(
      new THREE.PlaneGeometry(9.0, 9.0),
      new THREE.MeshBasicMaterial({ map: createSiteRingTexture('A', '#ef4444'), transparent: true, opacity: 0.85, depthWrite: false }),
    );
    harborSiteA.rotation.x = -Math.PI / 2;
    harborSiteA.position.set(siteA[0], 0.03, siteA[2]);
    sceneGroup.add(harborSiteA);

    const harborSiteB = new THREE.Mesh(
      new THREE.PlaneGeometry(9.0, 9.0),
      new THREE.MeshBasicMaterial({ map: createSiteRingTexture('B', '#10b981'), transparent: true, opacity: 0.85, depthWrite: false }),
    );
    harborSiteB.rotation.x = -Math.PI / 2;
    harborSiteB.position.set(siteB[0], 0.03, siteB[2]);
    sceneGroup.add(harborSiteB);

    // 8v8 Spawns for Harbor
    blueSpawns = [
      [-21, 0, 78],
      [-15, 0, 78],
      [-9, 0, 78],
      [-3, 0, 78],
      [3, 0, 78],
      [9, 0, 78],
      [15, 0, 78],
      [21, 0, 78],
    ];

    redSpawns = [
      [-21, 0, -78],
      [-15, 0, -78],
      [-9, 0, -78],
      [-3, 0, -78],
      [3, 0, -78],
      [9, 0, -78],
      [15, 0, -78],
      [21, 0, -78],
    ];

    lanes = [
      // West Avenue
      [[-14, 0, 72], [-14, 0, 48], [-10, 0, 24], [-10, 0, 0], [-10, 0, -24], [-14, 0, -48], [-14, 0, -72]],
      // East Avenue
      [[14, 0, 72], [14, 0, 48], [10, 0, 24], [10, 0, 0], [10, 0, -24], [14, 0, -48], [14, 0, -72]],
      // West Yard Flank / Site B
      [[-22, 0, 70], [-42, 0, 42], [-48, 0, 12], [-50, 0, -14], [-36, 0, -42], [-22, 0, -70]],
      // East Dock Flank / Site A
      [[22, 0, 70], [36, 0, 42], [50, 0, 14], [48, 0, -12], [42, 0, -42], [22, 0, -70]],
    ];

    waypoints = lanes.flat();
  }

  return {
    meta,
    sceneGroup,
    colliders,
    vehicles,
    blueSpawns,
    redSpawns,
    waypoints,
    lanes,
    siteA,
    siteB,
  };
}
