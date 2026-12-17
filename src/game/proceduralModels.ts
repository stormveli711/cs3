import * as THREE from 'three';
import { TeamId, BoxCollider, SkinId, KnifeId } from '../types/game';

// Common shared procedural materials cache to maximize performance and 60fps
const materialsCache = new Map<string, THREE.Material>();

function getMaterial(key: string, createFn: () => THREE.Material): THREE.Material {
  if (!materialsCache.has(key)) {
    materialsCache.set(key, createFn());
  }
  return materialsCache.get(key)!;
}

// Procedural Canvas Textures for PBR details
function createWoodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#8B4513';
  ctx.fillRect(0, 0, 256, 256);
  // Wood grain rings & lines
  ctx.strokeStyle = '#5C2E0B';
  ctx.lineWidth = 3;
  for (let i = 0; i < 20; i++) {
    ctx.beginPath();
    ctx.arc(128, -50 + i * 20, 80 + i * 15, 0, Math.PI);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createHazardStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#111827';
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i - 16, 128);
    ctx.lineTo(i - 32, 128);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createCamoTexture(theme: 'blue' | 'red'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  if (theme === 'blue') {
    // Urban digital navy/slate/grey camo
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 256, 256);
    const colors = ['#0f172a', '#1e3a8a', '#334155', '#475569', '#2563eb'];
    for (let i = 0; i < 350; i++) {
      ctx.fillStyle = colors[i % colors.length];
      const w = 8 + (i % 5) * 4;
      const h = 8 + ((i * 3) % 5) * 4;
      ctx.fillRect((i * 23) % 256, (i * 37) % 256, w, h);
    }
  } else {
    // Desert / Woodland tactical multi-cam
    ctx.fillStyle = '#452b1b';
    ctx.fillRect(0, 0, 256, 256);
    const colors = ['#78350f', '#854d0e', '#3f4f38', '#1c1917', '#a16207'];
    for (let i = 0; i < 350; i++) {
      ctx.fillStyle = colors[i % colors.length];
      const w = 8 + (i % 5) * 4;
      const h = 8 + ((i * 3) % 5) * 4;
      ctx.fillRect((i * 29) % 256, (i * 41) % 256, w, h);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

// Helper: Extrude a 2D silhouette along X (centered at X=0) where shape coordinates are (z, y)
function createProfileExtrude(
  points: [number, number][],
  thickness: number,
  bevelSize: number = 0.004,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: bevelSize > 0,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
  });
  // Center along Z of extrude, then rotate so profile (x=zWorld, y=yWorld) aligns with -Z muzzle
  geo.translate(0, 0, -thickness / 2);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

// Helper: Add Picatinny rail notches along -Z
function addPicatinnyRail(
  parent: THREE.Group,
  x: number,
  y: number,
  zStart: number,
  zEnd: number,
  width: number,
  mat: THREE.Material,
) {
  const len = Math.abs(zEnd - zStart);
  const midZ = (zStart + zEnd) / 2;
  const base = new THREE.Mesh(new THREE.BoxGeometry(width, 0.01, len), mat);
  base.position.set(x, y, midZ);
  parent.add(base);

  const teethCount = Math.max(3, Math.floor(len / 0.022));
  const toothGeo = new THREE.BoxGeometry(width + 0.004, 0.007, 0.011);
  for (let i = 0; i < teethCount; i++) {
    const t = new THREE.Mesh(toothGeo, mat);
    const z = zStart - (i + 0.5) * (len / teethCount);
    t.position.set(x, y + 0.007, z);
    parent.add(t);
  }
}

function createSkinTexture(skinId: Exclude<SkinId, 'default'>): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  switch (skinId) {
    case 'crimson_web': {
      const grad = ctx.createLinearGradient(0, 0, 256, 256);
      grad.addColorStop(0, '#450a0a');
      grad.addColorStop(0.5, '#b91c1c');
      grad.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);

      // Crisp black spider-web centers & radial/concentric threads
      const hubs: [number, number][] = [
        [72, 76],
        [192, 184],
      ];
      ctx.strokeStyle = '#09090b';
      for (const [cx, cy] of hubs) {
        ctx.lineWidth = 2.2;
        for (let r = 22; r <= 120; r += 24) {
          ctx.beginPath();
          for (let a = 0; a <= 10; a++) {
            const ang = (a / 10) * Math.PI * 2;
            const rr = r + Math.sin(a * 3) * 3;
            const x = cx + Math.cos(ang) * rr;
            const y = cy + Math.sin(ang) * rr;
            if (a === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        ctx.lineWidth = 2.5;
        for (let a = 0; a < 10; a++) {
          const ang = (a / 10) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(ang) * 140, cy + Math.sin(ang) * 140);
          ctx.stroke();
        }
      }
      break;
    }

    case 'fade': {
      const grad = ctx.createLinearGradient(0, 0, 256, 256);
      grad.addColorStop(0.0, '#facc15');
      grad.addColorStop(0.28, '#f97316');
      grad.addColorStop(0.56, '#ec4899');
      grad.addColorStop(0.82, '#7c3aed');
      grad.addColorStop(1.0, '#38bdf8');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);

      // Subtle brushed metallic sheen lines
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1.5;
      for (let y = 0; y < 256; y += 6) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(256, y - 16);
        ctx.stroke();
      }
      break;
    }

    case 'doppler': {
      const grad = ctx.createLinearGradient(0, 0, 256, 256);
      grad.addColorStop(0, '#020617');
      grad.addColorStop(0.45, '#1e3a8a');
      grad.addColorStop(0.8, '#0284c7');
      grad.addColorStop(1, '#38bdf8');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);

      // Swirling metallic Doppler veins
      const colors = ['rgba(56,189,248,0.45)', 'rgba(29,78,216,0.5)', 'rgba(15,23,42,0.7)'];
      for (let i = 0; i < 18; i++) {
        ctx.strokeStyle = colors[i % colors.length];
        ctx.lineWidth = 10 + (i % 4) * 5;
        ctx.beginPath();
        ctx.moveTo(-20, i * 16);
        ctx.bezierCurveTo(80, i * 16 - 40, 176, i * 16 + 45, 280, i * 16 - 10);
        ctx.stroke();
      }
      break;
    }

    case 'asiimov': {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, 256, 256);

      // Crisp black & graphite tactical blocks
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(0, 155);
      ctx.lineTo(145, 256);
      ctx.lineTo(0, 256);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(150, 0);
      ctx.lineTo(256, 0);
      ctx.lineTo(256, 95);
      ctx.closePath();
      ctx.fill();

      // Vibrant safety-orange geometric stripes
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(0, 45);
      ctx.lineTo(195, 256);
      ctx.lineTo(145, 256);
      ctx.lineTo(0, 100);
      ctx.closePath();
      ctx.fill();

      ctx.fillRect(140, 62, 116, 22);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(28, 0);
      ctx.lineTo(256, 228);
      ctx.stroke();
      break;
    }

    case 'gold_damascus': {
      const grad = ctx.createLinearGradient(0, 0, 256, 256);
      grad.addColorStop(0, '#a16207');
      grad.addColorStop(0.5, '#facc15');
      grad.addColorStop(1, '#ca8a04');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);

      // Forged wavy Damascus steel bands
      for (let i = -4; i < 28; i++) {
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(113, 63, 18, 0.55)' : 'rgba(254, 240, 138, 0.45)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        for (let x = 0; x <= 256; x += 16) {
          const y = i * 11 + Math.sin(x * 0.05 + i * 0.6) * 10;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      break;
    }

    case 'emerald_gamma': {
      const grad = ctx.createLinearGradient(0, 0, 256, 256);
      grad.addColorStop(0, '#022c22');
      grad.addColorStop(0.5, '#059669');
      grad.addColorStop(1, '#34d399');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);

      const colors = ['rgba(110,231,183,0.45)', 'rgba(6,78,59,0.65)', 'rgba(16,185,129,0.5)'];
      for (let i = 0; i < 16; i++) {
        ctx.strokeStyle = colors[i % colors.length];
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(-20, i * 18);
        ctx.bezierCurveTo(90, i * 18 + 38, 170, i * 18 - 38, 280, i * 18 + 12);
        ctx.stroke();
      }
      break;
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 2.2);
  return tex;
}

function getSkinMaterial(skinId: SkinId): THREE.Material | null {
  if (skinId === 'default') return null;

  return getMaterial(`weapon_skin_${skinId}`, () => {
    const tex = createSkinTexture(skinId);
    if (skinId === 'asiimov') {
      return new THREE.MeshStandardMaterial({
        map: tex,
        metalness: 0.2,
        roughness: 0.36,
      });
    }
    if (skinId === 'gold_damascus') {
      return new THREE.MeshPhysicalMaterial({
        map: tex,
        metalness: 0.94,
        roughness: 0.16,
        clearcoat: 0.65,
      });
    }
    return new THREE.MeshPhysicalMaterial({
      map: tex,
      metalness: skinId === 'crimson_web' ? 0.52 : 0.88,
      roughness: skinId === 'crimson_web' ? 0.25 : 0.14,
      clearcoat: 0.9,
    });
  });
}

// --- Procedural 3D Weapon Models (FPS Viewmodels & 3rd Person) ---
export function createProceduralWeaponModel(
  weaponId: string,
  skinId: SkinId = 'default',
  knifeType: KnifeId = 'butterfly',
): THREE.Group {
  const group = new THREE.Group();
  group.name = `weapon_${weaponId}`;
  const skinMat = getSkinMaterial(skinId);

  const darkSteel = getMaterial('darkSteelPBR', () => new THREE.MeshStandardMaterial({
    color: 0x1b1e23,
    metalness: 0.88,
    roughness: 0.28,
  }));

  const gunmetalAnodized = getMaterial('gunmetalAnodized', () => new THREE.MeshStandardMaterial({
    color: 0x2b303a,
    metalness: 0.82,
    roughness: 0.34,
  }));

  const brushedSilver = getMaterial('brushedSilverPBR', () => new THREE.MeshStandardMaterial({
    color: 0xd8dee9,
    metalness: 0.94,
    roughness: 0.16,
  }));

  const polymer = getMaterial('polymerMatte', () => new THREE.MeshStandardMaterial({
    color: 0x13171f,
    metalness: 0.08,
    roughness: 0.86,
  }));

  const rubberGrip = getMaterial('rubberGripMat', () => new THREE.MeshStandardMaterial({
    color: 0x0b0e14,
    metalness: 0.04,
    roughness: 0.95,
  }));

  const woodMat = getMaterial('gunWoodPBR', () => new THREE.MeshStandardMaterial({
    map: createWoodTexture(),
    color: 0xa16207,
    metalness: 0.04,
    roughness: 0.56,
  }));

  const oliveSniperMat = getMaterial('oliveSniperPBR', () => new THREE.MeshStandardMaterial({
    color: 0x3f4f38,
    metalness: 0.18,
    roughness: 0.68,
  }));

  const fdeTan = getMaterial('scarTanPBR', () => new THREE.MeshStandardMaterial({
    color: 0xc29863,
    metalness: 0.42,
    roughness: 0.42,
  }));

  const brassMat = getMaterial('brassPBR', () => new THREE.MeshStandardMaterial({
    color: 0xd97706,
    metalness: 0.9,
    roughness: 0.22,
  }));

  const lensGlass = getMaterial('lensGlassPBR', () => new THREE.MeshPhysicalMaterial({
    color: 0x0ea5e9,
    metalness: 0.15,
    roughness: 0.06,
    clearcoat: 1.0,
    ior: 1.55,
    transparent: true,
    opacity: 0.86,
  }));

  const redDotEmissive = getMaterial('redDotEmissive', () => new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  const greenDotEmissive = getMaterial('greenDotEmissive', () => new THREE.MeshBasicMaterial({ color: 0x10b981 }));

  switch (weaponId) {
    case 'ak47': {
      // 1. Stamped Steel Receiver + Ribbed Dust Cover
      const receiverGeo = createProfileExtrude([
        [-0.22, -0.04], [0.22, -0.04], [0.23, 0.055], [-0.21, 0.055],
      ], 0.066, 0.005);
      const receiver = new THREE.Mesh(receiverGeo, skinMat ?? darkSteel);
      receiver.castShadow = true;
      group.add(receiver);

      const dustCover = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.034, 0.36, 12, 1, false, -Math.PI / 2, Math.PI),
        skinMat ?? gunmetalAnodized,
      );
      dustCover.rotation.x = Math.PI / 2;
      dustCover.position.set(0, 0.05, 0.02);
      group.add(dustCover);

      // Bolt Carrier Handle (right side)
      const boltCarrier = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.018, 0.09), brushedSilver);
      boltCarrier.position.set(0.038, 0.03, 0.01);
      group.add(boltCarrier);
      const boltKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.006, 0.032, 10), brushedSilver);
      boltKnob.rotation.z = -Math.PI / 2.3;
      boltKnob.position.set(0.052, 0.028, 0.02);
      group.add(boltKnob);

      // 2. Sculpted Oiled Walnut Stock + Steel Buttplate
      const stockGeo = createProfileExtrude([
        [-0.20, 0.035], [-0.54, 0.005], [-0.55, -0.105], [-0.20, -0.03],
      ], 0.052, 0.006);
      const stock = new THREE.Mesh(stockGeo, skinMat ?? woodMat);
      stock.position.set(0, 0, 0.02);
      stock.castShadow = true;
      group.add(stock);

      const buttPlate = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.115, 0.016), darkSteel);
      buttPlate.position.set(0, -0.048, 0.565);
      group.add(buttPlate);

      // 3. Lower & Upper Wooden Handguards with Cooling Slots
      const lowerHG = new THREE.Mesh(
        createProfileExtrude([[0.22, -0.025], [0.47, -0.015], [0.46, 0.035], [0.22, 0.038]], 0.058, 0.005),
        skinMat ?? woodMat,
      );
      group.add(lowerHG);

      const upperHG = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.22, 12), skinMat ?? woodMat);
      upperHG.rotation.x = Math.PI / 2;
      upperHG.position.set(0, 0.056, -0.33);
      group.add(upperHG);

      // 4. Lathe Fluted Barrel + Cleaning Rod + Gas Block
      const barrelPts = [
        new THREE.Vector2(0.0, 0),
        new THREE.Vector2(0.018, 0),
        new THREE.Vector2(0.018, 0.25),
        new THREE.Vector2(0.014, 0.28),
        new THREE.Vector2(0.014, 0.54),
        new THREE.Vector2(0.021, 0.55),
        new THREE.Vector2(0.023, 0.61),
        new THREE.Vector2(0.016, 0.61),
      ];
      const barrel = new THREE.Mesh(new THREE.LatheGeometry(barrelPts, 16), darkSteel);
      barrel.rotation.x = -Math.PI / 2;
      barrel.position.set(0, 0.024, -0.21);
      group.add(barrel);

      const cleanRod = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.42, 8), gunmetalAnodized);
      cleanRod.rotation.x = Math.PI / 2;
      cleanRod.position.set(0, -0.002, -0.46);
      group.add(cleanRod);

      // Angled 45-deg Gas Block & Hooded Front Sight
      const gasBlock = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.055, 0.042), darkSteel);
      gasBlock.position.set(0, 0.044, -0.46);
      gasBlock.rotation.x = 0.35;
      group.add(gasBlock);

      const frontSightTower = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.068, 0.032), darkSteel);
      frontSightTower.position.set(0, 0.054, -0.68);
      group.add(frontSightTower);
      const sightHood = new THREE.Mesh(
        new THREE.TorusGeometry(0.014, 0.003, 6, 14, Math.PI),
        darkSteel,
      );
      sightHood.position.set(0, 0.088, -0.68);
      group.add(sightHood);

      // 5. Curved Stamped Steel 7.62mm Banana Magazine (ExtrudeGeometry)
      const magGeo = createProfileExtrude([
        [0.03, -0.04], [0.14, -0.04], [0.19, -0.24], [0.25, -0.31], [0.13, -0.33], [0.06, -0.20],
      ], 0.044, 0.004);
      const mag = new THREE.Mesh(magGeo, gunmetalAnodized);
      group.add(mag);

      // 6. Ergonomic Bakelite/Walnut Pistol Grip + Trigger Guard
      const gripGeo = createProfileExtrude([
        [-0.08, -0.04], [-0.15, -0.04], [-0.21, -0.17], [-0.14, -0.19],
      ], 0.044, 0.005);
      const grip = new THREE.Mesh(gripGeo, woodMat);
      group.add(grip);

      const triggerGuard = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.004, 6, 14, Math.PI), darkSteel);
      triggerGuard.rotation.y = Math.PI / 2;
      triggerGuard.rotation.z = Math.PI;
      triggerGuard.position.set(0, -0.042, 0.05);
      group.add(triggerGuard);
      break;
    }

    case 'm4a1': {
      // 1. Forged Upper & Lower AR-15 Receivers + Brass Deflector
      const receiverGeo = createProfileExtrude([
        [-0.18, -0.048], [0.18, -0.048], [0.18, 0.058], [-0.19, 0.058],
      ], 0.058, 0.005);
      const receiver = new THREE.Mesh(receiverGeo, skinMat ?? gunmetalAnodized);
      receiver.castShadow = true;
      group.add(receiver);

      addPicatinnyRail(group, 0, 0.062, 0.16, -0.49, 0.04, darkSteel);

      // Buffer Tube & Magpul CTR Stock
      const buffer = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 14), darkSteel);
      buffer.rotation.x = Math.PI / 2;
      buffer.position.set(0, 0.026, 0.28);
      group.add(buffer);

      const stockGeo = createProfileExtrude([
        [-0.26, 0.048], [-0.46, 0.048], [-0.47, -0.09], [-0.30, -0.04],
      ], 0.05, 0.006);
      const stock = new THREE.Mesh(stockGeo, skinMat ?? polymer);
      group.add(stock);

      // 2. Quad-Rail Free-Float Handguard + Angled Foregrip + PEQ-15 Laser
      const handguard = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.32, 8), skinMat ?? gunmetalAnodized);
      handguard.rotation.x = Math.PI / 2;
      handguard.position.set(0, 0.02, -0.35);
      group.add(handguard);

      const afg = new THREE.Mesh(
        createProfileExtrude([[0.28, -0.02], [0.42, -0.02], [0.44, -0.055], [0.32, -0.075]], 0.044, 0.004),
        polymer,
      );
      group.add(afg);

      const peqBox = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.026, 0.095), fdeTan);
      peqBox.position.set(0.04, 0.022, -0.41);
      group.add(peqBox);
      const laserLens = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.006, 10), redDotEmissive);
      laserLens.rotation.x = Math.PI / 2;
      laserLens.position.set(0.044, 0.024, -0.46);
      group.add(laserLens);

      // 3. Lathe Ribbed KAC Suppressor
      const suppPts = [
        new THREE.Vector2(0.0, 0),
        new THREE.Vector2(0.014, 0),
        new THREE.Vector2(0.027, 0.02),
        new THREE.Vector2(0.027, 0.34),
        new THREE.Vector2(0.022, 0.36),
        new THREE.Vector2(0.010, 0.36),
      ];
      const silencer = new THREE.Mesh(new THREE.LatheGeometry(suppPts, 18), darkSteel);
      silencer.rotation.x = -Math.PI / 2;
      silencer.position.set(0, 0.02, -0.50);
      group.add(silencer);

      // 4. EOTech Holographic Sight with Glowing Red Reticle Lens
      const holoHood = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.062, 0.095), darkSteel);
      holoHood.position.set(0, 0.1, -0.03);
      group.add(holoHood);
      const holoLens = new THREE.Mesh(new THREE.PlaneGeometry(0.042, 0.036), lensGlass);
      holoLens.position.set(0, 0.105, -0.078);
      holoLens.rotation.y = Math.PI;
      group.add(holoLens);
      const holoDot = new THREE.Mesh(new THREE.SphereGeometry(0.003, 6, 6), redDotEmissive);
      holoDot.position.set(0, 0.105, -0.04);
      group.add(holoDot);

      // 5. STANAG Ribbed Magazine & Textured Grip
      const magGeo = createProfileExtrude([
        [0.02, -0.045], [0.11, -0.045], [0.125, -0.24], [0.035, -0.245],
      ], 0.042, 0.004);
      const mag = new THREE.Mesh(magGeo, gunmetalAnodized);
      group.add(mag);

      const gripGeo = createProfileExtrude([
        [-0.08, -0.045], [-0.145, -0.045], [-0.20, -0.165], [-0.135, -0.175],
      ], 0.042, 0.005);
      const grip = new THREE.Mesh(gripGeo, rubberGrip);
      group.add(grip);
      break;
    }

    case 'scar': {
      // 1. Monolithic CNC Extruded FDE Tan Upper Receiver
      const upperGeo = createProfileExtrude([
        [-0.21, -0.02], [0.42, -0.02], [0.41, 0.072], [-0.21, 0.072],
      ], 0.066, 0.005);
      const upper = new THREE.Mesh(upperGeo, skinMat ?? fdeTan);
      upper.castShadow = true;
      group.add(upper);

      addPicatinnyRail(group, 0, 0.077, 0.20, -0.40, 0.044, darkSteel);

      // Polymer Lower Receiver + Magwell Flare
      const lower = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.068, 0.30), polymer);
      lower.position.set(0, -0.052, 0.02);
      group.add(lower);

      // 2. Iconic SCAR "UGG Boot" Folding Stock with Cheek Riser
      const stockGeo = createProfileExtrude([
        [-0.21, 0.065], [-0.51, 0.04], [-0.52, -0.11], [-0.37, -0.11], [-0.21, -0.03],
      ], 0.056, 0.006);
      const stock = new THREE.Mesh(stockGeo, skinMat ?? fdeTan);
      group.add(stock);
      const cheekRiser = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.028, 0.17), polymer);
      cheekRiser.position.set(0, 0.068, 0.35);
      group.add(cheekRiser);

      // 3. Heavy Fluted Barrel + Gas Regulator + 3-Prong Flash Hider
      const barrelPts = [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.019, 0),
        new THREE.Vector2(0.019, 0.16),
        new THREE.Vector2(0.015, 0.18),
        new THREE.Vector2(0.024, 0.22),
        new THREE.Vector2(0.026, 0.28),
        new THREE.Vector2(0.015, 0.28),
      ];
      const barrel = new THREE.Mesh(new THREE.LatheGeometry(barrelPts, 16), darkSteel);
      barrel.rotation.x = -Math.PI / 2;
      barrel.position.set(0, 0.024, -0.41);
      group.add(barrel);

      // 4. Vertical Tactical Foregrip & Side Rail Covers
      const vGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.12, 12), polymer);
      vGrip.position.set(0, -0.08, -0.26);
      group.add(vGrip);

      // 5. Heavy 20-Round 7.62 NATO Magazine
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.20, 0.10), skinMat ?? fdeTan);
      mag.position.set(0, -0.145, -0.05);
      mag.rotation.x = 0.06;
      group.add(mag);

      const grip = new THREE.Mesh(
        createProfileExtrude([[-0.08, -0.05], [-0.145, -0.05], [-0.20, -0.17], [-0.135, -0.18]], 0.044, 0.005),
        rubberGrip,
      );
      group.add(grip);

      // 6. Trijicon ACOG 4x32 Scope with Lathe Objective Bell & Red Tritium Fiber Bar
      const acogPts = [
        new THREE.Vector2(0.022, 0),
        new THREE.Vector2(0.025, 0.03),
        new THREE.Vector2(0.020, 0.10),
        new THREE.Vector2(0.034, 0.17),
        new THREE.Vector2(0.034, 0.24),
        new THREE.Vector2(0.028, 0.24),
      ];
      const acogBody = new THREE.Mesh(new THREE.LatheGeometry(acogPts, 18), darkSteel);
      acogBody.rotation.x = -Math.PI / 2;
      acogBody.position.set(0, 0.12, 0.08);
      group.add(acogBody);

      const acogLens = new THREE.Mesh(new THREE.CircleGeometry(0.03, 16), lensGlass);
      acogLens.position.set(0, 0.12, -0.161);
      acogLens.rotation.y = Math.PI;
      group.add(acogLens);

      const fiberOptic = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.15, 8), redDotEmissive);
      fiberOptic.rotation.x = Math.PI / 2;
      fiberOptic.position.set(0, 0.152, -0.03);
      group.add(fiberOptic);
      break;
    }

    case 'awp': {
      // 1. Accuracy International Thumbhole Sniper Chassis
      const chassisGeo = createProfileExtrude([
        [-0.56, -0.07], [-0.42, -0.07], [-0.37, -0.015], [-0.24, -0.015],
        [-0.22, -0.07], [0.42, -0.05], [0.44, 0.042], [-0.56, 0.055],
      ], 0.068, 0.006);
      const chassis = new THREE.Mesh(chassisGeo, skinMat ?? oliveSniperMat);
      chassis.castShadow = true;
      group.add(chassis);

      // Cheek Riser & Rubber Buttpad
      const cheekPad = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.036, 0.16), polymer);
      cheekPad.position.set(0, 0.072, 0.42);
      group.add(cheekPad);

      // 2. Heavy Fluted Steel Action & Stainless Bolt Handle
      const action = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.28, 14), darkSteel);
      action.rotation.x = Math.PI / 2;
      action.position.set(0, 0.05, 0.02);
      group.add(action);

      const boltShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.075, 10), brushedSilver);
      boltShaft.rotation.z = -Math.PI / 2.6;
      boltShaft.position.set(0.052, 0.045, 0.12);
      group.add(boltShaft);
      const boltBall = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), brushedSilver);
      boltBall.position.set(0.082, 0.024, 0.12);
      group.add(boltBall);

      // 3. Free-Floated Heavy Bull Barrel + Dual-Chamber Muzzle Brake
      const barrelPts = [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.022, 0),
        new THREE.Vector2(0.019, 0.72),
        new THREE.Vector2(0.019, 0.76),
      ];
      const barrel = new THREE.Mesh(new THREE.LatheGeometry(barrelPts, 18), darkSteel);
      barrel.rotation.x = -Math.PI / 2;
      barrel.position.set(0, 0.048, -0.40);
      group.add(barrel);

      const brake = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.044, 0.11), gunmetalAnodized);
      brake.position.set(0, 0.048, -1.19);
      group.add(brake);

      // 4. Folding Tactical Bipod Legs
      [-0.085, 0.085].forEach((bx, idx) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.007, 0.22, 8), darkSteel);
        leg.position.set(bx, -0.09, -0.44);
        leg.rotation.z = idx === 0 ? -0.45 : 0.45;
        leg.rotation.x = -0.3;
        group.add(leg);
      });

      // 5. High-Power 8-32x Telescopic Sniper Scope + Turrets + Sapphire Glass
      const scopePts = [
        new THREE.Vector2(0.026, 0),
        new THREE.Vector2(0.026, 0.07),
        new THREE.Vector2(0.018, 0.11),
        new THREE.Vector2(0.018, 0.26),
        new THREE.Vector2(0.036, 0.34),
        new THREE.Vector2(0.036, 0.44),
        new THREE.Vector2(0.030, 0.44),
      ];
      const scope = new THREE.Mesh(new THREE.LatheGeometry(scopePts, 20), darkSteel);
      scope.rotation.x = -Math.PI / 2;
      scope.position.set(0, 0.135, 0.14);
      group.add(scope);

      // Elevation & Windage Turrets
      const topTurret = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.028, 12), gunmetalAnodized);
      topTurret.position.set(0, 0.16, -0.04);
      group.add(topTurret);

      // Dual Scope Rings
      [-0.10, 0.03].forEach((rz) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.007, 8, 16), gunmetalAnodized);
        ring.position.set(0, 0.135, rz);
        group.add(ring);
      });

      const objLens = new THREE.Mesh(new THREE.CircleGeometry(0.032, 18), lensGlass);
      objLens.position.set(0, 0.135, -0.301);
      objLens.rotation.y = Math.PI;
      group.add(objLens);

      // 6. Heavy Box Magazine
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.14, 0.12), darkSteel);
      mag.position.set(0, -0.095, 0.02);
      group.add(mag);
      break;
    }

    case 'shotgun': {
      // 1. Machined Receiver + Ejection Port
      const rec = new THREE.Mesh(
        createProfileExtrude([[-0.18, -0.05], [0.18, -0.05], [0.18, 0.055], [-0.18, 0.055]], 0.068, 0.005),
        skinMat ?? gunmetalAnodized,
      );
      group.add(rec);

      // Side Saddle with 4 Red/Brass 12G Shotgun Shells
      const redShellMat = getMaterial('shotgunShellRed', () => new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        roughness: 0.45,
        metalness: 0.1,
      }));
      for (let s = 0; s < 4; s++) {
        const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.055, 10), redShellMat);
        shell.position.set(-0.04, 0.005, -0.07 + s * 0.036);
        group.add(shell);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.015, 10), brassMat);
        rim.position.set(-0.04, -0.02, -0.07 + s * 0.036);
        group.add(rim);
      }

      // 2. Ergonomic Synthetic Buttstock
      const stock = new THREE.Mesh(
        createProfileExtrude([[-0.17, 0.035], [-0.52, -0.035], [-0.52, -0.145], [-0.17, -0.045]], 0.054, 0.006),
        skinMat ?? polymer,
      );
      group.add(stock);

      // 3. Heavy Bore Barrel + Under-Barrel Tube Magazine + Fiber Front Sight
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.023, 0.64, 16), darkSteel);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.032, -0.49);
      group.add(barrel);

      const magTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.56, 14), gunmetalAnodized);
      magTube.rotation.x = Math.PI / 2;
      magTube.position.set(0, -0.016, -0.45);
      group.add(magTube);

      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 8), redDotEmissive);
      bead.position.set(0, 0.056, -0.79);
      group.add(bead);

      // 4. Ribbed Lathe Pump Forend
      const pumpPts = [
        new THREE.Vector2(0.025, 0),
        new THREE.Vector2(0.036, 0.02),
        new THREE.Vector2(0.036, 0.20),
        new THREE.Vector2(0.025, 0.22),
      ];
      const pump = new THREE.Mesh(new THREE.LatheGeometry(pumpPts, 14), rubberGrip);
      pump.rotation.x = -Math.PI / 2;
      pump.position.set(0, -0.016, -0.25);
      group.add(pump);
      break;
    }

    case 'mp5': {
      // 1. Stamped Receiver & Upper Cocking Tube
      const rec = new THREE.Mesh(
        createProfileExtrude([[-0.16, -0.04], [0.16, -0.04], [0.16, 0.052], [-0.16, 0.052]], 0.056, 0.004),
        skinMat ?? darkSteel,
      );
      group.add(rec);

      const cockingTube = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 12), skinMat ?? gunmetalAnodized);
      cockingTube.rotation.x = Math.PI / 2;
      cockingTube.position.set(0, 0.055, -0.18);
      group.add(cockingTube);

      // 2. Ported Ribbed Integral SD Suppressor
      const sdPts = [
        new THREE.Vector2(0.0, 0),
        new THREE.Vector2(0.032, 0),
        new THREE.Vector2(0.034, 0.14),
        new THREE.Vector2(0.031, 0.36),
        new THREE.Vector2(0.010, 0.36),
      ];
      const silencer = new THREE.Mesh(new THREE.LatheGeometry(sdPts, 18), rubberGrip);
      silencer.rotation.x = -Math.PI / 2;
      silencer.position.set(0, 0.015, -0.16);
      group.add(silencer);

      // 3. Curved 9mm Magazine
      const magGeo = createProfileExtrude([
        [0.04, -0.035], [0.10, -0.035], [0.135, -0.23], [0.075, -0.24],
      ], 0.032, 0.003);
      const mag = new THREE.Mesh(magGeo, gunmetalAnodized);
      group.add(mag);

      // 4. Retractable A3 Wire Stock + Buttpad
      [-0.025, 0.025].forEach((rx) => {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.26, 8), darkSteel);
        rod.rotation.x = Math.PI / 2;
        rod.position.set(rx, 0.015, 0.28);
        group.add(rod);
      });
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.11, 0.022), rubberGrip);
      pad.position.set(0, -0.01, 0.41);
      group.add(pad);

      // 5. Pistol Grip + Drum Rear Sight
      const grip = new THREE.Mesh(
        createProfileExtrude([[-0.06, -0.035], [-0.125, -0.035], [-0.17, -0.155], [-0.105, -0.165]], 0.04, 0.004),
        polymer,
      );
      group.add(grip);

      const drumSight = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.026, 12), darkSteel);
      drumSight.position.set(0, 0.068, 0.08);
      group.add(drumSight);
      break;
    }

    case 'p90': {
      // 1. Ergonomic Thumbhole Bullpup Frame (ExtrudeGeometry)
      const bodyGeo = createProfileExtrude([
        [-0.25, -0.06], [-0.15, -0.06], [-0.11, -0.015], [-0.02, -0.015],
        [-0.01, -0.06], [0.05, -0.06], [0.10, -0.11], [0.21, -0.05],
        [0.24, 0.055], [-0.25, 0.055],
      ], 0.066, 0.006);
      const body = new THREE.Mesh(bodyGeo, skinMat ?? polymer);
      group.add(body);

      // 2. Translucent Top 50-Round Horizontal Magazine with Visible 5.7mm Brass Rounds
      const smokePoly = getMaterial('p90SmokePoly', () => new THREE.MeshPhysicalMaterial({
        color: 0x334155,
        roughness: 0.2,
        transparent: true,
        opacity: 0.72,
      }));
      const topMag = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.028, 0.34), smokePoly);
      topMag.position.set(0, 0.072, -0.05);
      group.add(topMag);

      for (let b = 0; b < 8; b++) {
        const round = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.044, 6), brassMat);
        round.rotation.z = Math.PI / 2;
        round.position.set(0, 0.072, -0.18 + b * 0.036);
        group.add(round);
      }

      // 3. Integrated Reflex Sight Bridge + Slanted Compensator
      const opticBridge = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.042, 0.075), darkSteel);
      opticBridge.position.set(0, 0.095, -0.19);
      group.add(opticBridge);
      const reflexGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.032, 0.028), lensGlass);
      reflexGlass.position.set(0, 0.095, -0.228);
      reflexGlass.rotation.y = Math.PI;
      group.add(reflexGlass);

      const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.08, 12), darkSteel);
      muzzle.rotation.x = Math.PI / 2;
      muzzle.position.set(0, 0.02, -0.28);
      group.add(muzzle);
      break;
    }

    case 'deagle': {
      // 1. Heavy Brushed-Chrome Machined Slide & Polygonal Barrel
      const slideGeo = createProfileExtrude([
        [-0.08, 0.01], [0.22, 0.01], [0.20, 0.075], [-0.08, 0.075],
      ], 0.054, 0.004);
      const slide = new THREE.Mesh(slideGeo, skinMat ?? brushedSilver);
      group.add(slide);

      // Top Ventilated Picatinny Rib
      addPicatinnyRail(group, 0, 0.08, -0.04, -0.20, 0.032, darkSteel);

      // 2. Lower Steel Frame & Wrap-Around Hogue Rubber Grip
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.24), skinMat ?? brushedSilver);
      frame.position.set(0, -0.015, -0.04);
      group.add(frame);

      const gripGeo = createProfileExtrude([
        [-0.01, -0.02], [-0.08, -0.02], [-0.14, -0.175], [-0.06, -0.185],
      ], 0.048, 0.006);
      const grip = new THREE.Mesh(gripGeo, rubberGrip);
      group.add(grip);

      // 3. Trigger Guard + Trijicon HD Orange Night Sight
      const tGuard = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.035, 0.05), darkSteel);
      tGuard.position.set(0, -0.045, 0.0);
      group.add(tGuard);

      const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 12), darkSteel);
      bore.rotation.x = Math.PI / 2;
      bore.position.set(0, 0.045, -0.225);
      group.add(bore);

      const frontDot = new THREE.Mesh(new THREE.SphereGeometry(0.005, 8, 8), redDotEmissive);
      frontDot.position.set(0, 0.088, -0.195);
      group.add(frontDot);
      break;
    }

    case 'knife': {
      const knifeMat = skinMat ?? brushedSilver;
      const accentSteel = getMaterial('knifeAccentSteel', () => new THREE.MeshStandardMaterial({
        color: 0x3b4252,
        metalness: 0.9,
        roughness: 0.22,
      }));

      if (knifeType === 'butterfly') {
        // === 1. KELEBEK (BALISONG) WITH ARTICULATED SAFE & BITE HANDLES ===
        const bladeGroup = new THREE.Group();
        bladeGroup.name = 'bladeGroup';

        // Clip-point Bowie Balisong Blade rising upward (+Y)
        const bladeGeo = createProfileExtrude([
          [-0.014, 0.0],
          [0.015, 0.0],
          [0.022, 0.095],
          [0.012, 0.148],
          [0.002, 0.178],
          [-0.014, 0.128],
          [-0.014, 0.0],
        ], 0.007, 0.0028);
        const blade = new THREE.Mesh(bladeGeo, knifeMat);
        blade.castShadow = true;
        bladeGroup.add(blade);

        // Central Blood Fuller Groove & Tang Kick
        const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.085, 0.006), gunmetalAnodized);
        fuller.position.set(0, 0.068, 0.002);
        bladeGroup.add(fuller);

        // Tang Pivot Pins (Silver Torx screws)
        [-0.011, 0.011].forEach((pz) => {
          const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.028, 10), brushedSilver);
          pin.rotation.z = Math.PI / 2;
          pin.position.set(0, 0.002, pz);
          bladeGroup.add(pin);
        });
        group.add(bladeGroup);

        // Helper to build a skeletonized CNC Balisong handle channel
        const buildBalisongHandle = (zOffset: number, isBite: boolean) => {
          const hGeo = createProfileExtrude([
            [-0.011, 0.006],
            [0.011, 0.006],
            [0.012, -0.145],
            [-0.012, -0.145],
          ], 0.016, 0.0025);
          const hMesh = new THREE.Mesh(hGeo, darkSteel);
          hMesh.position.set(0, 0, zOffset);
          hMesh.castShadow = true;

          const pivot = new THREE.Group();
          pivot.position.set(0, 0.002, zOffset);
          hMesh.position.set(0, -0.002, 0);
          pivot.add(hMesh);

          // Colored / Skinned Channel Inlay + Milled Weight-Reduction Holes
          const inlay = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.105, 0.009), knifeMat);
          inlay.position.set(0, -0.072, 0);
          pivot.add(inlay);

          for (let i = 0; i < 4; i++) {
            const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.022, 10), accentSteel);
            hole.rotation.z = Math.PI / 2;
            hole.position.set(0, -0.032 - i * 0.026, 0);
            pivot.add(hole);
          }

          if (isBite) {
            // Iconic Balisong T-Latch at end of bite handle
            const latch = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.024, 0.012), brushedSilver);
            latch.position.set(0, -0.154, -0.004);
            latch.rotation.x = 0.25;
            pivot.add(latch);
          }

          return pivot;
        };

        const safeHandlePivot = buildBalisongHandle(-0.012, false);
        safeHandlePivot.name = 'safeHandlePivot';
        group.add(safeHandlePivot);

        const biteHandlePivot = buildBalisongHandle(0.012, true);
        biteHandlePivot.name = 'biteHandlePivot';
        group.add(biteHandlePivot);
      } else if (knifeType === 'axe') {
        // === 2. TAKTİK BALTA (FORGED TOMAHAWK TACTICAL AXE) ===
        const axeGroup = new THREE.Group();
        axeGroup.name = 'axeGroup';

        // Contoured Composite / Hickory Tactical Shaft
        const shaftGeo = createProfileExtrude([
          [-0.018, -0.14],
          [0.018, -0.14],
          [0.021, 0.02],
          [0.018, 0.18],
          [-0.015, 0.18],
          [-0.015, 0.02],
        ], 0.022, 0.005);
        const shaft = new THREE.Mesh(shaftGeo, polymer);
        shaft.castShadow = true;
        axeGroup.add(shaft);

        // Textured Grip Bands on Lower Handle
        for (let g = 0; g < 5; g++) {
          const band = new THREE.Mesh(new THREE.BoxGeometry(0.027, 0.014, 0.04), rubberGrip);
          band.position.set(0, -0.11 + g * 0.024, 0);
          axeGroup.add(band);
        }

        // Steel Pommel Cap & Lanyard Ring
        const pommelRing = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.004, 8, 16), brushedSilver);
        pommelRing.rotation.y = Math.PI / 2;
        pommelRing.position.set(0, -0.152, 0);
        axeGroup.add(pommelRing);

        // Forged Bearded Tomahawk Head (Skinned Steel Face + Curved Edge + Rear Piercing Spike)
        const headGeo = createProfileExtrude([
          [-0.09, 0.125],  // rear spike tip
          [-0.02, 0.145],
          [0.022, 0.168],  // top crown
          [0.125, 0.195],  // top horn of axe blade
          [0.142, 0.14],   // swept cutting edge mid
          [0.122, 0.072],  // lower beard tip
          [0.055, 0.088],  // inner beard cutout
          [0.025, 0.11],   // collar bottom
          [-0.022, 0.115],
        ], 0.024, 0.004);
        const head = new THREE.Mesh(headGeo, knifeMat);
        head.castShadow = true;
        axeGroup.add(head);

        // Razor Bevel Edge Highlight & Cheek Bolts
        const collar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.068, 0.046), darkSteel);
        collar.position.set(0, 0.14, 0);
        axeGroup.add(collar);

        [-0.016, 0.016].forEach((bx) => {
          const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.006, 8), brushedSilver);
          bolt.rotation.z = Math.PI / 2;
          bolt.position.set(bx, 0.14, 0);
          axeGroup.add(bolt);
        });

        group.add(axeGroup);
      } else if (knifeType === 'bayonet') {
        // === 3. M9 KOMANDO SÜNGÜ (SAWBACK COMBAT BAYONET) ===
        const bayonetGroup = new THREE.Group();
        bayonetGroup.name = 'bayonetGroup';

        // Wide Bowie Clip-Point Combat Blade (with Skin Finish)
        const bladeGeo = createProfileExtrude([
          [-0.017, 0.0],
          [0.018, 0.0],
          [0.021, 0.145],
          [0.006, 0.21],
          [-0.016, 0.165],
          [-0.017, 0.0],
        ], 0.008, 0.003);
        const blade = new THREE.Mesh(bladeGeo, knifeMat);
        blade.castShadow = true;
        bayonetGroup.add(blade);

        // Deep Blood Fuller Slot
        const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.105, 0.008), gunmetalAnodized);
        fuller.position.set(0, 0.078, 0.004);
        bayonetGroup.add(fuller);

        // Aggressive Sawback Spine Teeth
        for (let t = 0; t < 6; t++) {
          const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.01, 0.008), accentSteel);
          tooth.position.set(0, 0.032 + t * 0.019, 0.019);
          tooth.rotation.x = 0.45;
          bayonetGroup.add(tooth);
        }

        // Heavy Crossguard with Muzzle Mounting Ring
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.014, 0.068), darkSteel);
        guard.position.set(0, 0.0, -0.006);
        bayonetGroup.add(guard);

        const muzzleRing = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0035, 8, 16), darkSteel);
        muzzleRing.rotation.x = Math.PI / 2;
        muzzleRing.position.set(0, 0.0, -0.038);
        bayonetGroup.add(muzzleRing);

        // Ribbed Olive/Black Ergonomic Handle + Pommel
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.125, 12), rubberGrip);
        handle.position.set(0, -0.068, 0);
        bayonetGroup.add(handle);

        for (let r = 0; r < 4; r++) {
          const rib = new THREE.Mesh(new THREE.TorusGeometry(0.0175, 0.0025, 6, 12), accentSteel);
          rib.rotation.x = Math.PI / 2;
          rib.position.set(0, -0.025 - r * 0.024, 0);
          bayonetGroup.add(rib);
        }

        const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.018, 0.018, 12), darkSteel);
        pommel.position.set(0, -0.135, 0);
        bayonetGroup.add(pommel);

        group.add(bayonetGroup);
      } else {
        // === 4. KARAMBİT PENÇE (CURVED TALON + RING-CENTERED PIVOT FOR CS2 SPIN) ===
        const karambitGroup = new THREE.Group();
        karambitGroup.name = 'karambitGroup';

        // Ring sits right at origin (0, 0, 0) so spinning around X rotates cleanly around the index finger!
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0068, 10, 22), knifeMat);
        ring.rotation.y = Math.PI / 2;
        ring.position.set(0, 0, 0);
        karambitGroup.add(ring);

        // Curved Ergonomic G10 Handle rising forward-up from the finger ring
        const handleGeo = createProfileExtrude([
          [-0.012, 0.015],
          [-0.036, 0.068],
          [-0.012, 0.108],
          [0.016, 0.092],
          [0.014, 0.042],
          [-0.002, 0.012],
        ], 0.02, 0.005);
        const handle = new THREE.Mesh(handleGeo, rubberGrip);
        handle.castShadow = true;
        karambitGroup.add(handle);

        // Spine Ridge & Choil Bolster
        const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.034, 0.026), darkSteel);
        bolster.position.set(0, 0.102, 0.004);
        bolster.rotation.x = -0.55;
        karambitGroup.add(bolster);

        // Swept Crescent Talon Blade curving forward & downward-claw
        const bladeGeo = createProfileExtrude([
          [-0.002, 0.108],
          [0.046, 0.155],
          [0.102, 0.175],
          [0.154, 0.162],
          [0.186, 0.112],
          [0.142, 0.128],
          [0.092, 0.132],
          [0.044, 0.114],
          [0.008, 0.084],
        ], 0.009, 0.003);
        const blade = new THREE.Mesh(bladeGeo, knifeMat);
        blade.castShadow = true;
        karambitGroup.add(blade);

        group.add(karambitGroup);
      }
      break;
    }

    case 'he':
    case 'grenade': {
      // Sculpted M67 / Pineapple Frag Grenade with Fuse Assembly & Spoon Lever
      const fragPts = [
        new THREE.Vector2(0.0, -0.055),
        new THREE.Vector2(0.032, -0.048),
        new THREE.Vector2(0.052, -0.015),
        new THREE.Vector2(0.052, 0.02),
        new THREE.Vector2(0.034, 0.048),
        new THREE.Vector2(0.016, 0.058),
      ];
      const body = new THREE.Mesh(new THREE.LatheGeometry(fragPts, 16), oliveSniperMat);
      body.position.set(0, -0.01, -0.08);
      group.add(body);

      const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.038, 12), darkSteel);
      fuse.position.set(0, 0.06, -0.08);
      group.add(fuse);

      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.072, 0.008), brushedSilver);
      lever.position.set(0.024, 0.028, -0.08);
      lever.rotation.z = -0.22;
      group.add(lever);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0025, 6, 16), brushedSilver);
      ring.position.set(-0.02, 0.065, -0.08);
      group.add(ring);
      break;
    }

    case 'molotov': {
      // Lathe Glass Bottle with Amber Fuel, Cloth Wick & Flame
      const bottleMat = getMaterial('molotovGlassPBR', () => new THREE.MeshPhysicalMaterial({
        color: 0xd97706,
        transparent: true,
        opacity: 0.78,
        roughness: 0.12,
        clearcoat: 1.0,
      }));
      const bottlePts = [
        new THREE.Vector2(0.0, -0.09),
        new THREE.Vector2(0.042, -0.09),
        new THREE.Vector2(0.042, 0.02),
        new THREE.Vector2(0.020, 0.07),
        new THREE.Vector2(0.018, 0.13),
        new THREE.Vector2(0.022, 0.14),
      ];
      const bottle = new THREE.Mesh(new THREE.LatheGeometry(bottlePts, 18), bottleMat);
      bottle.position.set(0, 0.0, -0.08);
      group.add(bottle);

      const rag = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.016, 0.07, 10),
        getMaterial('molotovRagMat', () => new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.95 })),
      );
      rag.position.set(0, 0.16, -0.08);
      rag.rotation.z = 0.2;
      group.add(rag);

      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.022, 0.045, 10),
        getMaterial('molotovFlameMat', () => new THREE.MeshBasicMaterial({ color: 0xf59e0b })),
      );
      flame.position.set(-0.008, 0.20, -0.08);
      group.add(flame);
      break;
    }

    case 'smoke': {
      // M18 Tactical Smoke Canister
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.15, 18), gunmetalAnodized);
      can.position.set(0, -0.01, -0.08);
      group.add(can);

      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.037, 0.037, 0.028, 18),
        getMaterial('smokeStripePBR', () => new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.4 })),
      );
      stripe.position.set(0, 0.015, -0.08);
      group.add(stripe);

      const pin = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.0025, 6, 14), brushedSilver);
      pin.position.set(0.022, 0.078, -0.08);
      group.add(pin);
      break;
    }

    case 'glock':
    default: {
      // 1. Nitride Machined Slide with Serrations & Trijicon RMR Mini Reflex
      const slideGeo = createProfileExtrude([
        [-0.08, 0.01], [0.16, 0.01], [0.16, 0.062], [-0.08, 0.062],
      ], 0.046, 0.003);
      const slide = new THREE.Mesh(slideGeo, skinMat ?? darkSteel);
      group.add(slide);

      // Slide Serrations
      for (let s = 0; s < 5; s++) {
        const ser = new THREE.Mesh(new THREE.BoxGeometry(0.049, 0.036, 0.005), gunmetalAnodized);
        ser.position.set(0, 0.036, 0.02 + s * 0.011);
        group.add(ser);
      }

      // Trijicon RMR Optic Mounted on Slide
      const rmrHood = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.034, 0.052), darkSteel);
      rmrHood.position.set(0, 0.078, 0.01);
      group.add(rmrHood);
      const rmrLens = new THREE.Mesh(new THREE.PlaneGeometry(0.032, 0.022), lensGlass);
      rmrLens.position.set(0, 0.082, -0.016);
      rmrLens.rotation.y = Math.PI;
      group.add(rmrLens);
      const rmrDot = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 6, 6), greenDotEmissive);
      rmrDot.position.set(0, 0.082, 0.008);
      group.add(rmrDot);

      // 2. Polymer Frame & Ergonomic Textured Grip + Under-Barrel Flashlight
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.04, 0.21), polymer);
      frame.position.set(0, -0.012, -0.04);
      group.add(frame);

      const gripGeo = createProfileExtrude([
        [-0.01, -0.02], [-0.075, -0.02], [-0.125, -0.15], [-0.055, -0.16],
      ], 0.042, 0.005);
      const grip = new THREE.Mesh(gripGeo, rubberGrip);
      group.add(grip);

      const tacLight = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.085, 12), gunmetalAnodized);
      tacLight.rotation.x = Math.PI / 2;
      tacLight.position.set(0, -0.042, -0.11);
      group.add(tacLight);
      break;
    }
  }

  return group;
}

// --- Subtle First-Person Tactical Operator Hands (Knives & Firearms) ---
export function createFirstPersonHands(team: TeamId): {
  rightHand: THREE.Group;
  leftHand: THREE.Group;
} {
  const sleeveMat = getMaterial(`camo_uniform_${team}`, () => new THREE.MeshStandardMaterial({
    map: createCamoTexture(team),
    roughness: 0.82,
    metalness: 0.05,
  }));

  const gloveMat = getMaterial('fpsTacticalGloveMat', () => new THREE.MeshStandardMaterial({
    color: 0x181c22,
    roughness: 0.72,
    metalness: 0.14,
  }));

  const knuckleArmorMat = getMaterial('fpsKnuckleArmorMat', () => new THREE.MeshStandardMaterial({
    color: 0x0b0e12,
    roughness: 0.42,
    metalness: 0.35,
  }));

  const skinMat = getMaterial('skinMatRealistic', () => new THREE.MeshStandardMaterial({
    color: 0xd9a07a,
    roughness: 0.68,
    metalness: 0.04,
  }));

  const buildOperatorHand = (isLeft: boolean): THREE.Group => {
    const handRoot = new THREE.Group();
    handRoot.name = isLeft ? 'fpsLeftHand' : 'fpsRightHand';
    const sideSign = isLeft ? -1 : 1;

    // 1. Proportional Tactical Camo Forearm Sleeve (extends cleanly off viewport bottom without stubbing)
    const sleeveGeo = new THREE.CylinderGeometry(0.041, 0.056, 0.36, 14);
    const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
    sleeve.position.set(sideSign * 0.095, -0.142, 0.168);
    sleeve.rotation.set(0.92, 0, -sideSign * 0.42);
    handRoot.add(sleeve);

    // Wrist Velcro Cuff Strap & Subtle Watch on Left Wrist
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.028, 14), knuckleArmorMat);
    cuff.position.set(sideSign * 0.036, -0.058, 0.056);
    cuff.rotation.set(0.92, 0, -sideSign * 0.42);
    handRoot.add(cuff);

    if (isLeft) {
      const watchCase = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.012, 0.028), knuckleArmorMat);
      watchCase.position.set(-0.048, -0.036, 0.046);
      watchCase.rotation.set(0.92, 0, 0.42);
      handRoot.add(watchCase);
    }

    // 2. Anatomically Proportional Gloved Palm & Back of Hand (matches 1.45x firearm grip scale)
    const palmPivot = new THREE.Group();
    palmPivot.name = 'palmPivot';

    const palmGeo = new THREE.SphereGeometry(0.043, 14, 12);
    palmGeo.scale(0.62, 0.98, 1.15);
    const palm = new THREE.Mesh(palmGeo, gloveMat);
    palm.position.set(sideSign * 0.021, -0.008, 0.014);
    palmPivot.add(palm);

    // Hardened Knuckle Guard Strip
    const knuckleBar = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.072, 0.032), knuckleArmorMat);
    knuckleBar.position.set(sideSign * 0.038, -0.004, -0.008);
    palmPivot.add(knuckleBar);

    // 3. Articulated Fingers Group (proportional thickness & length wrapping weapon grip/forend)
    const fingersPivot = new THREE.Group();
    fingersPivot.name = 'fingersPivot';
    fingersPivot.position.set(sideSign * 0.017, -0.002, -0.024);

    const fingerOffsetsY = [0.028, 0.008, -0.012, -0.031];
    const fingerLengths = [0.044, 0.048, 0.044, 0.036];
    for (let i = 0; i < 4; i++) {
      const fGroup = new THREE.Group();
      fGroup.position.set(0, fingerOffsetsY[i], 0);

      // Proximal gloved segment
      const seg1 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0085, 0.0078, fingerLengths[i], 8),
        gloveMat,
      );
      seg1.rotation.z = sideSign * (Math.PI / 2 - 0.14);
      seg1.position.set(-sideSign * (fingerLengths[i] * 0.48), 0, -0.004);
      fGroup.add(seg1);

      // Distal curled fingertip (natural skin tone for half-finger tactical glove)
      const tip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0072, 0.0064, 0.026, 8),
        skinMat,
      );
      tip.rotation.y = sideSign * 0.65;
      tip.rotation.z = sideSign * 0.35;
      tip.position.set(-sideSign * (fingerLengths[i] * 0.94), -0.002, 0.012);
      fGroup.add(tip);

      fingersPivot.add(fGroup);
    }
    palmPivot.add(fingersPivot);

    // 4. Opposable Thumb resting along upper receiver / grip tang
    const thumbPivot = new THREE.Group();
    thumbPivot.name = 'thumbPivot';
    thumbPivot.position.set(-sideSign * 0.002, 0.028, 0.018);

    const thumbBase = new THREE.Mesh(new THREE.CylinderGeometry(0.0096, 0.0108, 0.034, 8), gloveMat);
    thumbBase.rotation.set(-0.7, 0, sideSign * 0.45);
    thumbBase.position.set(-sideSign * 0.010, 0.012, -0.016);
    thumbPivot.add(thumbBase);

    const thumbTip = new THREE.Mesh(new THREE.CylinderGeometry(0.0080, 0.0092, 0.026, 8), skinMat);
    thumbTip.rotation.set(-0.95, 0, sideSign * 0.25);
    thumbTip.position.set(-sideSign * 0.015, 0.022, -0.036);
    thumbPivot.add(thumbTip);

    palmPivot.add(thumbPivot);
    handRoot.add(palmPivot);
    return handRoot;
  };

  return {
    rightHand: buildOperatorHand(false),
    leftHand: buildOperatorHand(true),
  };
}

// --- Procedural 3D Tactical Combatant Model (4v4 Players & Bots) ---
export function createCombatantCharacter(team: TeamId, name: string): THREE.Group {
  const root = new THREE.Group();
  root.name = `combatant_${team}_${name}`;

  const isBlue = team === 'blue';

  // Uniform & Gear Materials
  const uniformMat = getMaterial(`camo_uniform_${team}`, () => new THREE.MeshStandardMaterial({
    map: createCamoTexture(team),
    roughness: 0.8,
    metalness: 0.05,
  }));

  const vestMat = getMaterial(`tactical_vest_${team}`, () => new THREE.MeshStandardMaterial({
    color: isBlue ? 0x0f172a : 0x27272a, // dark navy ballistic plate carrier vs tactical charcoal
    roughness: 0.65,
    metalness: 0.2,
  }));

  const skinMat = getMaterial('skinMatRealistic', () => new THREE.MeshStandardMaterial({
    color: 0xd9a07a,
    roughness: 0.7,
    metalness: 0.05,
  }));

  const gearMat = getMaterial('gearBlackMat', () => new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.45,
    metalness: 0.35,
  }));

  const gloveMat = getMaterial('tacticalGloveMat', () => new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.5,
    metalness: 0.3,
  }));

  const bootMat = getMaterial('bootMat', () => new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.6,
    metalness: 0.15,
  }));

  const visorMat = getMaterial(`visor_${team}`, () => new THREE.MeshPhysicalMaterial({
    color: isBlue ? 0x0284c7 : 0xe11d48,
    metalness: 0.9,
    roughness: 0.12,
    transmission: 0.35,
    reflectivity: 0.85,
    clearcoat: 1.0,
  }));

  const shemaghMat = getMaterial('shemaghScarfMat', () => new THREE.MeshStandardMaterial({
    color: 0xd4a373,
    roughness: 0.9,
  }));

  // === 1. TORSO & SPINE GROUP ===
  const torsoGroup = new THREE.Group();
  torsoGroup.name = 'torso';

  // Upper Chest (athletic V-taper)
  const chestGeo = new THREE.CylinderGeometry(0.23, 0.20, 0.34, 14);
  chestGeo.scale(1.15, 1.0, 0.72);
  const chest = new THREE.Mesh(chestGeo, uniformMat);
  chest.position.y = 1.20;
  chest.castShadow = true;
  torsoGroup.add(chest);

  // Mid-Abdomen / Waist
  const waistGeo = new THREE.CylinderGeometry(0.19, 0.18, 0.22, 12);
  waistGeo.scale(1.1, 1.0, 0.75);
  const waist = new THREE.Mesh(waistGeo, uniformMat);
  waist.position.y = 0.94;
  waist.castShadow = true;
  torsoGroup.add(waist);

  // Pelvis / Hips (connects legs)
  const pelvisGeo = new THREE.CylinderGeometry(0.18, 0.20, 0.16, 12);
  pelvisGeo.scale(1.15, 1.0, 0.8);
  const pelvis = new THREE.Mesh(pelvisGeo, uniformMat);
  pelvis.position.y = 0.76;
  pelvis.castShadow = true;
  root.add(pelvis);

  // Tactical Duty Belt with Cobra Buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.07, 14), gearMat);
  belt.scale.set(1.16, 1.0, 0.82);
  belt.position.y = 0.82;
  root.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.02), gearMat);
  buckle.position.set(0, 0.82, 0.17);
  root.add(buckle);

  // === REALISTIC BALLISTIC PLATE CARRIER VEST (ZIRH) ===
  // 1. Front SAPI Armor Plate Pocket (Crye Precision JPC 2.0 / LBT-6094 Cut)
  const vestFront = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.09), vestMat);
  vestFront.position.set(0, 1.18, 0.11);
  vestFront.castShadow = true;
  torsoGroup.add(vestFront);

  // Upper Chest Admin Panel & Morale Patch
  const patchGeo = new THREE.BoxGeometry(0.18, 0.08, 0.015);
  const patchMat = getMaterial(isBlue ? 'swatPatchMat' : 'rebelPatchMat', () => new THREE.MeshStandardMaterial({
    color: isBlue ? 0x1d4ed8 : 0xb91c1c,
    roughness: 0.6,
  }));
  const patch = new THREE.Mesh(patchGeo, patchMat);
  patch.position.set(0, 1.30, 0.16);
  torsoGroup.add(patch);

  // 4 Horizontal Laser-Cut MOLLE/PALS Webbing Channels across abdomen
  for (let m = 0; m < 4; m++) {
    const molle = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.018, 0.01), gearMat);
    molle.position.set(0, 1.05 + m * 0.06, 0.16);
    torsoGroup.add(molle);
  }

  // Kangaroo Triple Rifle Magazine Pouch (3 STANAG 5.56 / 7.62 mags with pull tabs)
  const steelMagMat = getMaterial('steelMagMat', () => new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.8,
    roughness: 0.3,
  }));
  const magTabMat = getMaterial('magTabMat', () => new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.4,
  }));

  for (let i = -1; i <= 1; i++) {
    // Pouch pocket
    const magPouch = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.16, 0.05), gearMat);
    magPouch.position.set(i * 0.105, 1.12, 0.17);
    torsoGroup.add(magPouch);

    // Magazine sticking out of top
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.12, 0.035), steelMagMat);
    mag.position.set(i * 0.105, 1.22, 0.17);
    torsoGroup.add(mag);

    // Magpul Ranger loop / bungee pull tab
    const pullTab = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.02), magTabMat);
    pullTab.position.set(i * 0.105, 1.29, 0.17);
    torsoGroup.add(pullTab);
  }

  // Combat Application Tourniquet (CAT TQ) mounted horizontally on front
  const tqStrap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.025), gearMat);
  tqStrap.position.set(0, 0.98, 0.165);
  torsoGroup.add(tqStrap);
  const tqWindlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.015, 0.015), steelMagMat);
  tqWindlass.position.set(0, 0.98, 0.18);
  torsoGroup.add(tqWindlass);

  // Rear Ballistic Plate & Emergency Drag Handle
  const vestBack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.09), vestMat);
  vestBack.position.set(0, 1.18, -0.11);
  vestBack.castShadow = true;
  torsoGroup.add(vestBack);

  // Reinforced Heavy Webbing Drag Handle on Upper Collar
  const dragHandle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.03), gearMat);
  dragHandle.position.set(0, 1.34, -0.16);
  torsoGroup.add(dragHandle);

  // Hydration Pack / Rear Utility Pouch
  const hydroPack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.30, 0.06), gearMat);
  hydroPack.position.set(0, 1.16, -0.16);
  torsoGroup.add(hydroPack);

  // Ergonomic Padded Shoulder Straps with Cable Guides
  [-0.14, 0.14].forEach((x) => {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.28), gearMat);
    strap.position.set(x, 1.34, 0);
    torsoGroup.add(strap);
  });

  // PTT (Push-To-Talk) Radio Switch on Left Shoulder
  const ptt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.025, 10), steelMagMat);
  ptt.rotation.x = Math.PI / 2;
  ptt.position.set(-0.13, 1.28, 0.17);
  torsoGroup.add(ptt);

  // Skeletal Cummerbund Side Ribs & IFAK Blowout Medical Pouch on Left Hip
  [-0.18, 0.18].forEach((x) => {
    const cband = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.22), gearMat);
    cband.position.set(x, 1.12, 0);
    torsoGroup.add(cband);
  });

  // IFAK Medical Pouch (Left side) with Red Medical Cross
  const ifak = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.12), gearMat);
  ifak.position.set(-0.21, 1.08, 0.04);
  torsoGroup.add(ifak);
  const redCross = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.04, 0.04), patchMat);
  redCross.position.set(-0.25, 1.08, 0.04);
  torsoGroup.add(redCross);

  // Tactical Harris PRC-152 Radio with Whip Antenna (Right waist/back)
  const radio = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.15, 0.07), gearMat);
  radio.position.set(0.19, 1.15, -0.06);
  torsoGroup.add(radio);

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.003, 0.38, 6), steelMagMat);
  antenna.position.set(0.20, 1.38, -0.06);
  antenna.rotation.z = -0.12;
  antenna.rotation.x = -0.08;
  torsoGroup.add(antenna);

  // === 2. HEAD & NECK GROUP ===
  const headGroup = new THREE.Group();
  headGroup.name = 'head';
  headGroup.position.y = 1.48;

  // Sculpted Anatomical Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.12, 10), skinMat);
  neck.position.y = -0.06;
  headGroup.add(neck);

  // Sculpted Humanoid Head (Cranial shape)
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 12), skinMat);
  headMesh.scale.set(0.95, 1.15, 1.05);
  headMesh.position.y = 0.05;
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Nose & Chin Contour
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.04, 0.03), skinMat);
  nose.position.set(0, 0.05, 0.13);
  headGroup.add(nose);

  const chin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.04), skinMat);
  chin.position.set(0, -0.03, 0.11);
  headGroup.add(chin);

  if (isBlue) {
    // --- BLUE TEAM: OPS-CORE FAST SF HIGH-CUT BALLISTIC HELMET ---
    // 1. High-Cut Aerodynamic Ballistic Shell
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), vestMat);
    helmet.scale.set(1.02, 0.94, 1.14);
    helmet.position.set(0, 0.09, -0.01);
    headGroup.add(helmet);

    // Helmet Edge Rim Beading
    const rimBead = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.012, 6, 20), gearMat);
    rimBead.rotation.x = Math.PI / 2;
    rimBead.position.set(0, 0.02, -0.01);
    headGroup.add(rimBead);

    // 2. Wilcox L4 G24 CNC Aluminum NVG Shroud Mount (Forehead)
    const nvgMount = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.025), gearMat);
    nvgMount.position.set(0, 0.10, 0.155);
    headGroup.add(nvgMount);

    // NVG Dual Bungee Retention Hooks
    [-0.04, 0.04].forEach((bx) => {
      const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.08, 6), gearMat);
      hook.position.set(bx, 0.07, 0.14);
      hook.rotation.z = bx > 0 ? -0.4 : 0.4;
      headGroup.add(hook);
    });

    // 3. Left & Right ARC Accessory Side Rails
    [-0.145, 0.145].forEach((rx) => {
      const arcRail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.035, 0.14), gearMat);
      arcRail.position.set(rx, 0.07, 0.01);
      headGroup.add(arcRail);
    });

    // 4. SureFire M300 Weapon/Helmet Light on Right ARC Rail
    const torchBody = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.09, 8), gearMat);
    torchBody.rotation.x = Math.PI / 2;
    torchBody.position.set(0.165, 0.09, 0.04);
    headGroup.add(torchBody);
    const torchLens = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.01, 8), visorMat);
    torchLens.rotation.x = Math.PI / 2;
    torchLens.position.set(0.165, 0.09, 0.09);
    headGroup.add(torchLens);

    // 5. Crown & Rear Velcro Loop Panels + Manta IR Strobe
    const velcroPatch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.01, 0.12), gearMat);
    velcroPatch.position.set(0, 0.22, 0);
    headGroup.add(velcroPatch);

    const irStrobe = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.02, 0.05), getMaterial('irStrobeMat', () => new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.8,
    })));
    irStrobe.position.set(0, 0.23, -0.04);
    headGroup.add(irStrobe);

    // 6. Occ-Dial / Boa Tensioning Knob on Rear Nape
    const occDial = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 10), gearMat);
    occDial.rotation.x = Math.PI / 2;
    occDial.position.set(0, 0.02, -0.155);
    headGroup.add(occDial);

    // 7. 4-Point Chin Harness with Buckle
    const chinStrap1 = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 6), gearMat);
    chinStrap1.position.set(-0.06, -0.02, 0.06);
    chinStrap1.rotation.z = -0.4;
    headGroup.add(chinStrap1);
    const chinStrap2 = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 6), gearMat);
    chinStrap2.position.set(0.06, -0.02, 0.06);
    chinStrap2.rotation.z = 0.4;
    headGroup.add(chinStrap2);

    const chinCup = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.03), gearMat);
    chinCup.position.set(0, -0.06, 0.10);
    headGroup.add(chinCup);

    // 8. Integrated Peltor ComTac V Comms Headset
    [-0.14, 0.14].forEach((hx) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.042, 0.035, 12), gearMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(hx, 0.02, 0);
      headGroup.add(cup);

      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.06, 6), gearMat);
      arm.position.set(hx, 0.06, 0);
      headGroup.add(arm);
    });

    // Flexible Gooseneck Boom Mic with Foam Muff
    const boomArm = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.13, 6), gearMat);
    boomArm.rotation.x = Math.PI / 2.3;
    boomArm.rotation.z = -0.32;
    boomArm.position.set(-0.11, 0.01, 0.07);
    headGroup.add(boomArm);

    const foamMuff = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), gearMat);
    foamMuff.position.set(-0.04, 0.01, 0.14);
    headGroup.add(foamMuff);

    // 9. Ballistic Polarized Eyewear (Oakley SI M-Frame 3.0)
    const glassesLens = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.04), visorMat);
    glassesLens.position.set(0, 0.055, 0.135);
    headGroup.add(glassesLens);

    const glassesFrame = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.015, 0.05), gearMat);
    glassesFrame.position.set(0, 0.075, 0.13);
    headGroup.add(glassesFrame);
  } else {
    // --- RED TEAM: TITANIUM ALTYN / SPETSNAZ HEAVY ASSAULT HELMET ---
    // 1. Heavy Titanium Ballistic Shell
    const altynShell = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 12), vestMat);
    altynShell.scale.set(1.05, 0.98, 1.15);
    altynShell.position.set(0, 0.09, -0.01);
    headGroup.add(altynShell);

    // Titanium Shell Edge Trim
    const shellRim = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.014, 6, 20), gearMat);
    shellRim.rotation.x = Math.PI / 2;
    shellRim.position.set(0, 0.01, -0.01);
    headGroup.add(shellRim);

    // 2. Heavy Armored Visor Face Shield Frame
    const visorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.14, 0.04), gearMat);
    visorFrame.position.set(0, 0.05, 0.155);
    headGroup.add(visorFrame);

    // Slotted Bulletproof Glass Viewport
    const viewSlit = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.045, 0.025), visorMat);
    viewSlit.position.set(0, 0.065, 0.168);
    headGroup.add(viewSlit);

    // Visor Heavy Side Pivot Hinges & Locking Bolts
    [-0.125, 0.125].forEach((vx) => {
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.03, 10), gearMat);
      hinge.rotation.z = Math.PI / 2;
      hinge.position.set(vx, 0.06, 0.03);
      headGroup.add(hinge);
    });

    // Rear Luminous Cat-Eye Squares
    [-0.04, 0.04].forEach((cx) => {
      const catEye = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.02, 0.01), getMaterial('catEyeMat', () => new THREE.MeshStandardMaterial({
        color: 0xbef264,
        emissive: 0x84cc16,
        emissiveIntensity: 0.6,
      })));
      catEye.position.set(cx, 0.06, -0.16);
      headGroup.add(catEye);
    });

    // 3. Breathable Tactical Balaclava Mask
    const balaclava = new THREE.Mesh(new THREE.SphereGeometry(0.138, 14, 12), gearMat);
    balaclava.scale.set(0.98, 1.15, 1.08);
    balaclava.position.y = 0.04;
    headGroup.add(balaclava);

    // 4. Heavy Shemagh Scarf draped in folds around collar
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.06, 8, 18), shemaghMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.set(0, -0.06, 0.02);
    headGroup.add(scarf);

    const scarfKnot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.06), shemaghMat);
    scarfKnot.position.set(0, -0.12, 0.12);
    headGroup.add(scarfKnot);
  }
  torsoGroup.add(headGroup);

  // === 3. ARTICULATED ARMS & SCULPTED GLOVED HANDS (Proportional 1.75m Tactical Stance) ===
  const upAxis = new THREE.Vector3(0, 1, 0);
  const placeLimbSegment = (
    parent: THREE.Group,
    start: THREE.Vector3,
    end: THREE.Vector3,
    rTop: number,
    rBottom: number,
    mat: THREE.Material,
  ) => {
    const delta = end.clone().sub(start);
    const len = delta.length();
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, len, 12), mat);
    seg.position.copy(start).addScaledVector(delta, 0.5);
    seg.quaternion.setFromUnitVectors(upAxis, delta.normalize());
    seg.castShadow = true;
    parent.add(seg);
  };

  const buildThirdPersonGlove = (isLeft: boolean): THREE.Group => {
    const g = new THREE.Group();
    const s = isLeft ? -1 : 1;

    // Wrist tactical cuff
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.026, 10), gearMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 0, -0.032);
    g.add(cuff);

    // Sculpted proportional gloved palm (4.2cm thick x 7.0cm high x 7.6cm long)
    const palmGeo = new THREE.SphereGeometry(0.034, 10, 8);
    palmGeo.scale(0.62, 1.02, 1.12);
    const palm = new THREE.Mesh(palmGeo, gloveMat);
    palm.castShadow = true;
    g.add(palm);

    // Knuckle guard bar
    const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.056, 0.028), gearMat);
    knuckle.position.set(s * 0.022, 0.002, 0.006);
    g.add(knuckle);

    // Curled fingers wrapping cleanly around weapon grip / handguard
    const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.054, 0.032), gloveMat);
    fingers.position.set(-s * 0.018, -0.004, 0.024);
    fingers.rotation.y = s * 0.45;
    g.add(fingers);

    return g;
  };

  // Left Arm Group (supporting forward handguard / foregrip)
  const leftArmGroup = new THREE.Group();
  leftArmGroup.name = 'leftArmGroup';
  leftArmGroup.position.set(-0.22, 1.31, 0.02);

  const leftShoulderPos = new THREE.Vector3(0, 0, 0);
  const leftElbowPos = new THREE.Vector3(0.05, -0.21, 0.18);
  const leftHandPos = new THREE.Vector3(0.270, -0.172, 0.402);

  const leftShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), uniformMat);
  leftArmGroup.add(leftShoulder);
  placeLimbSegment(leftArmGroup, leftShoulderPos, leftElbowPos, 0.054, 0.045, uniformMat);

  const leftElbow = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), gearMat);
  leftElbow.position.copy(leftElbowPos);
  leftArmGroup.add(leftElbow);
  placeLimbSegment(leftArmGroup, leftElbowPos, leftHandPos, 0.044, 0.033, uniformMat);

  const leftHand = buildThirdPersonGlove(true);
  leftHand.position.copy(leftHandPos);
  leftHand.rotation.set(-0.18, 0.42, 0.95);
  leftArmGroup.add(leftHand);

  torsoGroup.add(leftArmGroup);

  // Right Arm Group (holding pistol grip & trigger)
  const rightArmGroup = new THREE.Group();
  rightArmGroup.name = 'rightArmGroup';
  rightArmGroup.position.set(0.22, 1.31, 0.02);

  const rightShoulderPos = new THREE.Vector3(0, 0, 0);
  const rightElbowPos = new THREE.Vector3(0.07, -0.24, -0.05);
  const rightHandPos = new THREE.Vector3(-0.082, -0.228, 0.149);

  const rightShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), uniformMat);
  rightArmGroup.add(rightShoulder);
  placeLimbSegment(rightArmGroup, rightShoulderPos, rightElbowPos, 0.054, 0.045, uniformMat);

  const rightElbow = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), gearMat);
  rightElbow.position.copy(rightElbowPos);
  rightArmGroup.add(rightElbow);
  placeLimbSegment(rightArmGroup, rightElbowPos, rightHandPos, 0.044, 0.033, uniformMat);

  const rightHand = buildThirdPersonGlove(false);
  rightHand.position.copy(rightHandPos);
  rightHand.rotation.set(0.18, -0.28, 0.08);
  rightArmGroup.add(rightHand);

  // 3rd Person Weapon held proportionally in both hands (barrel faces +Z forward matching character heading)
  const gunProp = createProceduralWeaponModel('ak47');
  gunProp.name = 'character_gun';
  gunProp.scale.set(0.68, 0.68, 0.68);
  gunProp.position.set(-0.11, -0.16, 0.23);
  gunProp.rotation.set(0, Math.PI - 0.34, 0);
  rightArmGroup.add(gunProp);

  torsoGroup.add(rightArmGroup);

  // === 4. ARTICULATED LEGS & COMBAT BOOTS ===
  // Left Leg Group (Hip joint)
  const leftLegGroup = new THREE.Group();
  leftLegGroup.name = 'leftLeg';
  leftLegGroup.position.set(-0.13, 0.76, 0);

  // Left Thigh
  const leftThigh = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.075, 0.38, 12), uniformMat);
  leftThigh.position.y = -0.19;
  leftThigh.castShadow = true;
  leftLegGroup.add(leftThigh);

  // Left Knee Joint Group (Rotates backward naturally during walk/run)
  const leftKneeGroup = new THREE.Group();
  leftKneeGroup.name = 'leftKneeGroup';
  leftKneeGroup.position.set(0, -0.38, 0);

  // Left Knee & Tactical Pad
  const leftKnee = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), gearMat);
  leftKnee.position.set(0, 0, 0.04);
  leftKneeGroup.add(leftKnee);

  // Left Shin / Calf
  const leftCalf = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.34, 12), uniformMat);
  leftCalf.position.y = -0.17;
  leftCalf.castShadow = true;
  leftKneeGroup.add(leftCalf);

  // Left Combat Assault Boot
  const leftBoot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.26), bootMat);
  leftBoot.position.set(0, -0.34, 0.03);
  leftBoot.castShadow = true;
  leftKneeGroup.add(leftBoot);

  const leftSole = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.03, 0.27), gearMat);
  leftSole.position.set(0, -0.41, 0.03);
  leftKneeGroup.add(leftSole);

  leftLegGroup.add(leftKneeGroup);
  root.add(leftLegGroup);

  // Right Leg Group (Hip joint)
  const rightLegGroup = new THREE.Group();
  rightLegGroup.name = 'rightLeg';
  rightLegGroup.position.set(0.13, 0.76, 0);

  // Right Thigh
  const rightThigh = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.075, 0.38, 12), uniformMat);
  rightThigh.position.y = -0.19;
  rightThigh.castShadow = true;
  rightLegGroup.add(rightThigh);

  // Drop-leg Holster on right thigh with molded sidearm
  const holster = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.10), gearMat);
  holster.position.set(0.10, -0.16, 0.01);
  rightLegGroup.add(holster);

  const sidearm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.05), gearMat);
  sidearm.position.set(0.11, -0.10, 0.04);
  sidearm.rotation.x = -0.3;
  rightLegGroup.add(sidearm);

  // Right Knee Joint Group (Rotates backward naturally during walk/run)
  const rightKneeGroup = new THREE.Group();
  rightKneeGroup.name = 'rightKneeGroup';
  rightKneeGroup.position.set(0, -0.38, 0);

  // Right Knee & Tactical Pad
  const rightKnee = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), gearMat);
  rightKnee.position.set(0, 0, 0.04);
  rightKneeGroup.add(rightKnee);

  // Right Shin / Calf
  const rightCalf = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.34, 12), uniformMat);
  rightCalf.position.y = -0.17;
  rightCalf.castShadow = true;
  rightKneeGroup.add(rightCalf);

  // Right Combat Assault Boot
  const rightBoot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.26), bootMat);
  rightBoot.position.set(0, -0.34, 0.03);
  rightBoot.castShadow = true;
  rightKneeGroup.add(rightBoot);

  const rightSole = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.03, 0.27), gearMat);
  rightSole.position.set(0, -0.41, 0.03);
  rightKneeGroup.add(rightSole);

  rightLegGroup.add(rightKneeGroup);
  root.add(rightLegGroup);

  root.add(torsoGroup);

  return root;
}

// --- Ultra-Realistic Map Environment Props (Composite Crates, 55-Gal Steel Drums, Hessian Sandbags, K-Rail Barriers) ---
const propTexturesCache = new Map<string, THREE.CanvasTexture>();

function createMilitaryCrateTexture(): THREE.CanvasTexture {
  const key = 'tex_military_crate_composite';
  if (propTexturesCache.has(key)) return propTexturesCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // 1. Heavy composite Pelican-Hardigg style olive drab base
  ctx.fillStyle = '#37412d';
  ctx.fillRect(0, 0, 512, 512);

  // 2. Molded structural rib pattern & bevel highlights
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, 472, 472);

  // Diagonal structural cross-reinforcement
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.strokeRect(40, 40, 432, 432);

  // Stamped structural channels
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  for (let y = 60; y < 460; y += 48) {
    ctx.fillRect(50, y, 412, 18);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(50, y - 2, 412, 3);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  }

  // 3. Stenciled Military Ordnance Text (Crisp yellow military stencil)
  ctx.save();
  ctx.fillStyle = '#facc15';
  ctx.font = '900 24px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('5.56x45mm NATO BALL M855', 256, 120);

  ctx.font = 'bold 16px monospace';
  ctx.fillText('1,000 RDS IN 10-RD CLIPS / 1 WIRE CLIP', 256, 150);
  ctx.fillText('LOT LC-92A301-018 · COMP B FUZED', 256, 175);

  // 4. Hazard Placard: Explosive Class 1.4S Diamond
  ctx.translate(256, 260);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(-34, -34, 68, 68);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 3;
  ctx.strokeRect(-32, -32, 64, 64);
  ctx.rotate(-Math.PI / 4);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px monospace';
  ctx.fillText('1.4', 0, -2);
  ctx.font = 'bold 16px monospace';
  ctx.fillText('S', 0, 18);
  ctx.restore();

  // 5. Mil-Spec Specification Markings on lower section
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('NATO STOCK NO: 1305-01-155-5459', 60, 370);
  ctx.fillText('MIL-SPEC MIL-C-4150J · TYPE II CL 1', 60, 390);
  ctx.fillText('GROSS WT: 15.4 KG · VOL: 0.038 CU M', 60, 410);

  // Handling warning arrows
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'right';
  ctx.fillText('▲ THIS WAY UP ▲', 450, 410);

  // Surface scuffs and chipped edge wear
  for (let i = 0; i < 90; i++) {
    const sx = Math.random() * 512;
    const sy = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(20, 26, 16, 0.6)' : 'rgba(200, 215, 190, 0.25)';
    ctx.fillRect(sx, sy, 3 + Math.random() * 8, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  propTexturesCache.set(key, tex);
  return tex;
}

function createOilBarrelTexture(colorHex: string = '#b91c1c'): THREE.CanvasTexture {
  const key = `tex_barrel_${colorHex}`;
  if (propTexturesCache.has(key)) return propTexturesCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // 1. Industrial painted drum steel
  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, 512, 256);

  // 2. Rolling hoop metallic friction wear lines (steel showing through scraped paint)
  [65, 175].forEach((hy) => {
    ctx.fillStyle = 'rgba(215, 225, 235, 0.45)';
    ctx.fillRect(0, hy - 4, 512, 8);
    ctx.fillStyle = 'rgba(20, 20, 20, 0.35)';
    ctx.fillRect(0, hy + 4, 512, 4);
  });

  // 3. Vertical grime & oil drip streaks running downwards
  for (let i = 0; i < 40; i++) {
    const dx = Math.random() * 512;
    const len = 40 + Math.random() * 120;
    const grad = ctx.createLinearGradient(dx, 0, dx, len);
    grad.addColorStop(0, 'rgba(15, 12, 8, 0.8)');
    grad.addColorStop(1, 'rgba(15, 12, 8, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(dx, 30 + Math.random() * 40, 3 + Math.random() * 6, len);
  }

  // 4. GHS Flammable Liquid Diamond Placard (center-left)
  ctx.save();
  ctx.translate(160, 120);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(-32, -32, 64, 64);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.strokeRect(-30, -30, 60, 60);
  ctx.rotate(-Math.PI / 4);

  // Flame pictogram silhouette
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, -6, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '900 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('FLAMMABLE', 0, 12);
  ctx.font = '900 13px monospace';
  ctx.fillText('3', 0, 25);
  ctx.restore();

  // 5. UN Packaging Stencil Standard Code (center-right)
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('UN 1A1/Y1.8/200/23', 240, 105);
  ctx.font = 'bold 10px monospace';
  ctx.fillText('TOTAL CAP: 216.5 L (57.2 US GAL)', 240, 122);
  ctx.fillText('MAX GROSS: 250 KG · TARE: 17.5 KG', 240, 137);
  ctx.fillText('PETROLEUM DISTILLATES N.O.S.', 240, 152);

  // 6. Yellow/Black Safety Rim Bands
  for (let x = 0; x < 512; x += 18) {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(x, 246, 10, 10);
    ctx.fillStyle = '#000000';
    ctx.fillRect(x + 10, 246, 8, 10);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  propTexturesCache.set(key, tex);
  return tex;
}

function createBurlapTexture(): THREE.CanvasTexture {
  const key = 'tex_sandbag_burlap';
  if (propTexturesCache.has(key)) return propTexturesCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Warm sandy khaki ground
  ctx.fillStyle = '#bfa57a';
  ctx.fillRect(0, 0, 256, 256);

  // Interwoven coarse hessian / burlap fiber grid
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 256; i += 6) {
    // Horizontal yarns
    ctx.strokeStyle = (i % 12 === 0) ? '#a28860' : '#8d734e';
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();

    // Vertical yarns
    ctx.strokeStyle = (i % 12 === 0) ? '#cfb890' : '#7d6543';
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }

  // Stitched hem seam along one edge
  ctx.strokeStyle = '#523f27';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(12, 256);
  ctx.stroke();
  ctx.setLineDash([]);

  // Mud and dirt splatters
  for (let d = 0; d < 70; d++) {
    const rx = Math.random() * 256;
    const ry = Math.random() * 256;
    ctx.fillStyle = Math.random() > 0.4 ? 'rgba(75, 55, 30, 0.45)' : 'rgba(230, 215, 180, 0.3)';
    ctx.beginPath();
    ctx.arc(rx, ry, 1 + Math.random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  propTexturesCache.set(key, tex);
  return tex;
}

function createConcreteTexture(): THREE.CanvasTexture {
  const key = 'tex_concrete_barrier';
  if (propTexturesCache.has(key)) return propTexturesCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // 1. Weathered cast grey concrete
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(0, 0, 512, 256);

  // 2. Concrete aggregate speckling & micro-pores
  for (let i = 0; i < 4000; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 256;
    const isDark = Math.random() > 0.5;
    ctx.fillStyle = isDark ? 'rgba(30, 41, 59, 0.25)' : 'rgba(241, 245, 249, 0.22)';
    ctx.fillRect(px, py, 1.5, 1.5);
  }

  // 3. Formwork seams (horizontal lines from wooden cast forms)
  [64, 128, 192].forEach((ly) => {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.fillRect(0, ly, 512, 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(0, ly + 2, 512, 1);
  });

  // 4. Rain runoff weathering stains (vertical streaks)
  for (let s = 0; s < 25; s++) {
    const sx = Math.random() * 512;
    const grad = ctx.createLinearGradient(sx, 0, sx, 256);
    grad.addColorStop(0, 'rgba(51, 65, 85, 0.45)');
    grad.addColorStop(0.7, 'rgba(51, 65, 85, 0.15)');
    grad.addColorStop(1, 'rgba(51, 65, 85, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx, 0, 4 + Math.random() * 8, 256);
  }

  // 5. Retro-reflective Hazard Warning Chevrons on ends
  for (let c = 0; c < 48; c += 16) {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(c, 210, 10, 46);
    ctx.fillRect(512 - 48 + c, 210, 10, 46);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(c + 10, 210, 6, 46);
    ctx.fillRect(512 - 48 + c + 10, 210, 6, 46);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  propTexturesCache.set(key, tex);
  return tex;
}

// 1. Ultra-Realistic Mil-Spec Composite Ammo / Weapons Crate (1.4m x 1.4m x 1.25m)
export function createMilitaryCrate(): THREE.Group {
  const crate = new THREE.Group();

  const compositeMat = getMaterial('crateCompositePBR', () => new THREE.MeshStandardMaterial({
    map: createMilitaryCrateTexture(),
    roughness: 0.62,
    metalness: 0.22,
  }));

  const darkPolymerMat = getMaterial('crateDarkMolding', () => new THREE.MeshStandardMaterial({
    color: 0x222a1d,
    roughness: 0.55,
    metalness: 0.35,
  }));

  const galvanizedSteel = getMaterial('crateGalvHardware', () => new THREE.MeshStandardMaterial({
    color: 0xc8d1dc,
    roughness: 0.28,
    metalness: 0.88,
  }));

  const rubberGrip = getMaterial('crateRubberHandle', () => new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.85,
  }));

  // A. Core Container Box (1.36m x 1.15m x 1.36m)
  const core = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.15, 1.36), compositeMat);
  core.position.y = 0.575;
  core.castShadow = true;
  core.receiveShadow = true;
  crate.add(core);

  // B. Watertight Perimeter Gasket Lid Overhang Rim (y = 1.05m)
  const lidRim = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.12, 1.42), darkPolymerMat);
  lidRim.position.y = 1.08;
  lidRim.castShadow = true;
  crate.add(lidRim);

  // C. 4 Heavy Molded Corner Interlocking Columns
  const postGeo = new THREE.BoxGeometry(0.14, 1.22, 0.14);
  [
    [-0.64, -0.64],
    [-0.64, 0.64],
    [0.64, -0.64],
    [0.64, 0.64],
  ].forEach(([cx, cz]) => {
    const post = new THREE.Mesh(postGeo, darkPolymerMat);
    post.position.set(cx, 0.61, cz);
    post.castShadow = true;
    crate.add(post);

    // Stacking feet at bottom
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.16), darkPolymerMat);
    foot.position.set(cx, 0.025, cz);
    crate.add(foot);

    // Stacking socket ridges at top
    const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.16), darkPolymerMat);
    topCap.position.set(cx, 1.22, cz);
    crate.add(topCap);
  });

  // D. Stiffening Horizontal Ribs along sides
  [-0.68, 0.68].forEach((px) => {
    [0.4, 0.75].forEach((ry) => {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 1.15), darkPolymerMat);
      rib.position.set(px, ry, 0);
      crate.add(rib);
    });
  });
  [-0.68, 0.68].forEach((pz) => {
    [0.4, 0.75].forEach((ry) => {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.04), darkPolymerMat);
      rib.position.set(0, ry, pz);
      crate.add(rib);
    });
  });

  // E. Steel Butterfly Draw-Latches (6 total: 2 front, 2 rear, 1 left, 1 right)
  const latchGeo = new THREE.BoxGeometry(0.06, 0.14, 0.03);
  const wireLoopGeo = new THREE.BoxGeometry(0.08, 0.06, 0.02);

  const latchPositions: Array<{ x: number; y: number; z: number; rotY: number }> = [
    { x: -0.32, y: 1.05, z: 0.69, rotY: 0 },
    { x: 0.32, y: 1.05, z: 0.69, rotY: 0 },
    { x: -0.32, y: 1.05, z: -0.69, rotY: Math.PI },
    { x: 0.32, y: 1.05, z: -0.69, rotY: Math.PI },
    { x: -0.69, y: 1.05, z: 0, rotY: -Math.PI / 2 },
    { x: 0.69, y: 1.05, z: 0, rotY: Math.PI / 2 },
  ];

  latchPositions.forEach(({ x, y, z, rotY }) => {
    const latch = new THREE.Mesh(latchGeo, galvanizedSteel);
    latch.position.set(x, y, z);
    latch.rotation.y = rotY;
    crate.add(latch);

    const wire = new THREE.Mesh(wireLoopGeo, galvanizedSteel);
    wire.position.set(x, y + 0.04, z + (rotY === 0 ? 0.015 : rotY === Math.PI ? -0.015 : 0));
    wire.rotation.y = rotY;
    crate.add(wire);
  });

  // F. Spring-Loaded Recessed Drop Handles (Left & Right faces)
  [-0.70, 0.70].forEach((hx) => {
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.32), darkPolymerMat);
    tray.position.set(hx, 0.65, 0);
    crate.add(tray);

    const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 10), rubberGrip);
    handleBar.position.set(hx + (hx > 0 ? 0.03 : -0.03), 0.65, 0);
    crate.add(handleBar);
  });

  // G. Automatic Pressure Equalization Relief Valve (front face)
  const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 12), darkPolymerMat);
  valve.rotation.x = Math.PI / 2;
  valve.position.set(0, 0.95, 0.69);
  crate.add(valve);

  return crate;
}

// 2. Ultra-Realistic 55-Gallon (208L) Industrial Steel Drum with Rolling Hoops & Bungs
export function createOilBarrel(colorTheme?: 'red' | 'blue' | 'yellow'): THREE.Group {
  const barrel = new THREE.Group();

  const colorHex = colorTheme === 'blue' ? '#1e40af' : colorTheme === 'yellow' ? '#b45309' : '#b91c1c';

  const drumBodyMat = getMaterial(`barrelPBR_${colorHex}`, () => new THREE.MeshStandardMaterial({
    map: createOilBarrelTexture(colorHex),
    roughness: 0.42,
    metalness: 0.68,
  }));

  const darkChimeSteel = getMaterial('barrelChimeSteel', () => new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    roughness: 0.35,
    metalness: 0.85,
  }));

  const galvanizedBoxMat = getMaterial('barrelGalvBung', () => new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    roughness: 0.25,
    metalness: 0.9,
  }));

  // A. Main Cylindrical Steel Body (radius 0.38m, height 1.15m)
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.15, 24), drumBodyMat);
  cyl.position.y = 0.59;
  cyl.castShadow = true;
  cyl.receiveShadow = true;
  barrel.add(cyl);

  // B. Top & Bottom Rolled Chimes (Crimp Flange Rims)
  const chimeGeo = new THREE.CylinderGeometry(0.395, 0.395, 0.035, 24);
  const topChime = new THREE.Mesh(chimeGeo, darkChimeSteel);
  topChime.position.y = 1.16;
  topChime.castShadow = true;
  barrel.add(topChime);

  const botChime = new THREE.Mesh(chimeGeo, darkChimeSteel);
  botChime.position.y = 0.02;
  botChime.castShadow = true;
  barrel.add(botChime);

  // C. Dual Rolled Rolling Hoops (Circumferential expanded structural ribs)
  [0.40, 0.78].forEach((hoopY) => {
    const hoop = new THREE.Mesh(new THREE.CylinderGeometry(0.394, 0.394, 0.038, 24), darkChimeSteel);
    hoop.position.y = hoopY;
    barrel.add(hoop);
  });

  // D. Sunken Top Drum Head (Recessed inside the top chime by ~2.5cm)
  const lidHead = new THREE.Mesh(
    new THREE.CylinderGeometry(0.375, 0.375, 0.02, 24),
    getMaterial('barrelLidPBR', () => new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.65,
    })),
  );
  lidHead.position.y = 1.14;
  barrel.add(lidHead);

  // E. 2-Inch Hex Threaded Drum Bung Closure Plug
  const bung2Inch = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.022, 6), galvanizedBoxMat);
  bung2Inch.position.set(0.16, 1.155, 0.08);
  barrel.add(bung2Inch);

  // F. 3/4-Inch Vent Bung Plug
  const bungSmall = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 6), galvanizedBoxMat);
  bungSmall.position.set(-0.16, 1.155, -0.08);
  barrel.add(bungSmall);

  // G. Ground Contact Shadow
  const shadowGeo = new THREE.CircleGeometry(0.42, 16);
  const shadowMat = getMaterial('barrelGroundShadow', () => new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.5,
  }));
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.005;
  barrel.add(shadow);

  return barrel;
}

// 3. Ultra-Realistic Hessian / Burlap Staggered Sandbag Barricade
export function createSandbagBarrier(): THREE.Group {
  const group = new THREE.Group();

  const burlapMat = getMaterial('sandbagBurlapPBR', () => new THREE.MeshStandardMaterial({
    map: createBurlapTexture(),
    roughness: 0.92,
    metalness: 0.04,
  }));

  const tieRopeMat = getMaterial('sandbagTwine', () => new THREE.MeshStandardMaterial({
    color: 0x473822,
    roughness: 0.95,
  }));

  // Reusable sandbag generator with bulging profile and gathered neck tie
  function createSingleSandbag(w: number, h: number, d: number): THREE.Group {
    const bagGroup = new THREE.Group();

    // Bulging sandbag core
    const core = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), burlapMat);
    core.castShadow = true;
    core.receiveShadow = true;
    bagGroup.add(core);

    // Rounded bulging side cushions
    const sideA = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.45, h * 0.45, d * 0.88, 10), burlapMat);
    sideA.rotation.x = Math.PI / 2;
    sideA.position.x = -w * 0.45;
    bagGroup.add(sideA);

    const sideB = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.45, h * 0.45, d * 0.88, 10), burlapMat);
    sideB.rotation.x = Math.PI / 2;
    sideB.position.x = w * 0.45;
    bagGroup.add(sideB);

    // Gathered neck tie at one end
    const neckTie = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.018, 6, 12), tieRopeMat);
    neckTie.position.set(w * 0.50, 0, 0);
    neckTie.rotation.y = Math.PI / 2;
    bagGroup.add(neckTie);

    return bagGroup;
  }

  // 3 Staggered tiers with authentic defensive overlap & subtle settling jitter
  const tiers = [
    // Bottom row (4 bags)
    { count: 4, startX: -0.76, spacing: 0.51, y: 0.14, z: 0, scaleY: 1.0 },
    // Middle row (3 interlocking bags)
    { count: 3, startX: -0.51, spacing: 0.51, y: 0.38, z: 0.03, scaleY: 0.95 },
    // Top parapet row (3 bags)
    { count: 3, startX: -0.51, spacing: 0.51, y: 0.62, z: -0.02, scaleY: 0.92 },
  ];

  tiers.forEach((tier) => {
    for (let i = 0; i < tier.count; i++) {
      const bag = createSingleSandbag(0.52, 0.24 * tier.scaleY, 0.38);
      const jitterX = (Math.random() - 0.5) * 0.02;
      const jitterY = (Math.random() - 0.5) * 0.01;
      const jitterRotY = (Math.random() - 0.5) * 0.08;
      const jitterRotZ = (Math.random() - 0.5) * 0.04;

      bag.position.set(tier.startX + i * tier.spacing + jitterX, tier.y + jitterY, tier.z);
      bag.rotation.set(0, jitterRotY, jitterRotZ);
      group.add(bag);
    }
  });

  return group;
}

// 4. Ultra-Realistic Reinforced Concrete K-Rail / Jersey Barrier (3.5m length)
export function createConcreteJerseyBarrier(): THREE.Group {
  const barrier = new THREE.Group();

  const concreteMat = getMaterial('jerseyConcretePBR', () => new THREE.MeshStandardMaterial({
    map: createConcreteTexture(),
    roughness: 0.88,
    metalness: 0.06,
  }));

  const rebarMat = getMaterial('barrierRebarSteel', () => new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.85,
  }));

  const length = 3.5;

  // A. Sloped Anti-Climb Lower Base (width: 0.76m, height: 0.32m)
  const base = new THREE.Mesh(new THREE.BoxGeometry(length, 0.32, 0.76), concreteMat);
  base.position.y = 0.16;
  base.castShadow = true;
  base.receiveShadow = true;
  barrier.add(base);

  // B. Mid Chamfer Transition (tapering from 0.76m to 0.48m)
  const midSlope = new THREE.Mesh(new THREE.BoxGeometry(length, 0.24, 0.50), concreteMat);
  midSlope.position.y = 0.42;
  midSlope.castShadow = true;
  barrier.add(midSlope);

  // C. Upper Vertical Stem (width: 0.32m, height: 0.55m)
  const upperStem = new THREE.Mesh(new THREE.BoxGeometry(length, 0.55, 0.32), concreteMat);
  upperStem.position.y = 0.80;
  upperStem.castShadow = true;
  barrier.add(upperStem);

  // D. Rounded Top Cap (width: 0.24m, height: 0.08m)
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(length, 0.08, 0.24), concreteMat);
  topCap.position.y = 1.10;
  topCap.castShadow = true;
  barrier.add(topCap);

  // E. 2 Heavy Rebar Lifting Loop Hoops (embedded in top edge)
  [-0.95, 0.95].forEach((lx) => {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 8, 16, Math.PI), rebarMat);
    loop.position.set(lx, 1.14, 0);
    loop.rotation.z = Math.PI;
    barrier.add(loop);
  });

  // F. 2 Forklift Transport Scupper Slots at Base
  const scupperMat = getMaterial('barrierScupperShadow', () => new THREE.MeshBasicMaterial({ color: 0x090d16 }));
  [-0.8, 0.8].forEach((sx) => {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.78), scupperMat);
    slot.position.set(sx, 0.08, 0);
    barrier.add(slot);
  });

  return barrier;
}

export function createPalmTree(): THREE.Group {
  const tree = new THREE.Group();
  const trunkMat = getMaterial('palmTrunk', () => new THREE.MeshStandardMaterial({
    color: 0x785338,
    roughness: 0.85,
  }));
  const leafMat = getMaterial('palmLeaf', () => new THREE.MeshStandardMaterial({
    color: 0x2e7d32,
    roughness: 0.6,
    side: THREE.DoubleSide,
  }));

  // Segmented textured curved trunk
  const trunkSegments = 5;
  for (let i = 0; i < trunkSegments; i++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24 - i * 0.03, 0.27 - i * 0.03, 1.2, 10),
      trunkMat,
    );
    seg.position.set(Math.sin(i * 0.3) * 0.2, 0.6 + i * 1.1, 0);
    seg.rotation.z = -0.06 * i;
    seg.castShadow = true;
    tree.add(seg);
  }

  // Canopy with 8 leafy fronds arching out
  const topY = 5.8;
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 2.6), leafMat);
    leaf.position.set(Math.cos(angle) * 1.2, topY - 0.3, Math.sin(angle) * 1.2);
    leaf.rotation.y = angle;
    leaf.rotation.x = 0.35;
    leaf.castShadow = true;
    tree.add(leaf);
  }

  return tree;
}

// --- ULTRA-REALISTIC INTERMODAL SHIPPING CONTAINERS ---
const containerTexturesCache = new Map<string, THREE.CanvasTexture>();

function createCorrugatedContainerTexture(
  colorHex: string,
  shippingLine: string,
  serial: string,
): THREE.CanvasTexture {
  const key = `corrugated_${colorHex}_${shippingLine}_${serial}`;
  if (containerTexturesCache.has(key)) return containerTexturesCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // 1. Base painted sheet metal
  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, 512, 256);

  // 2. High-precision Corrugated Fluting (24 vertical ribs)
  const numRibs = 24;
  const ribW = 512 / numRibs;
  for (let i = 0; i < numRibs; i++) {
    const rx = i * ribW;
    // Left highlight bevel
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(rx, 0, ribW * 0.25, 256);
    // Center face
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(rx + ribW * 0.25, 0, ribW * 0.25, 256);
    // Right shadow valley
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.fillRect(rx + ribW * 0.5, 0, ribW * 0.5, 256);
    // Sharp valley crease
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(rx + ribW * 0.95, 0, 1.5, 256);
  }

  // 3. Grime & Rust Weathering along bottom edge and seams
  const rustGrad = ctx.createLinearGradient(0, 205, 0, 256);
  rustGrad.addColorStop(0, 'rgba(50, 25, 10, 0)');
  rustGrad.addColorStop(1, 'rgba(50, 25, 10, 0.65)');
  ctx.fillStyle = rustGrad;
  ctx.fillRect(0, 205, 512, 51);

  // Surface paint chipping
  for (let s = 0; s < 80; s++) {
    const sx = Math.random() * 512;
    const sy = 195 + Math.random() * 60;
    ctx.fillStyle = Math.random() > 0.4 ? 'rgba(30, 15, 8, 0.7)' : 'rgba(220, 220, 220, 0.3)';
    ctx.fillRect(sx, sy, 2 + Math.random() * 5, 1.5);
  }

  // 4. Stenciled Shipping Line Name in center
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 36px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
  ctx.shadowBlur = 4;
  ctx.fillText(shippingLine, 256, 120);

  ctx.font = 'bold 11px monospace';
  ctx.fillText('GLOBAL INTERMODAL FREIGHT', 256, 152);

  // 5. Container Identification Code (top right)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 16px monospace';
  ctx.fillText(serial, 345, 34);
  ctx.font = '10px monospace';
  ctx.fillText('45G1 · MAX GROSS 32,500 KG', 345, 50);

  // 6. Hazmat Diamond Placard (left side)
  ctx.translate(75, 50);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-15, -15, 30, 30);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  ctx.strokeRect(-14, -14, 28, 28);
  ctx.rotate(-Math.PI / 4);
  ctx.fillStyle = '#111827';
  ctx.font = '900 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('3', 0, 4);
  ctx.restore();

  // 7. Corner Safety Caution Stripes
  for (let c = 0; c < 28; c += 7) {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(c, 246, 5, 10);
    ctx.fillRect(512 - 28 + c, 246, 5, 10);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  containerTexturesCache.set(key, tex);
  return tex;
}

function createContainerDoorTexture(colorHex: string, serial: string): THREE.CanvasTexture {
  const key = `doors_${colorHex}_${serial}`;
  if (containerTexturesCache.has(key)) return containerTexturesCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Base metal
  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, 256, 256);

  // Fluted door ribs
  for (let i = 0; i < 12; i++) {
    const rx = i * 21.3;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(rx, 0, 5, 256);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.fillRect(rx + 10, 0, 11, 256);
  }

  // Black Rubber Compression Gasket in center dividing left and right doors
  ctx.fillStyle = '#09090b';
  ctx.fillRect(124, 0, 8, 256);

  // Outer door gasket seal perimeter
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#0f172a';
  ctx.strokeRect(3, 3, 250, 250);

  // Right door specification data table
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 9px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(serial, 138, 36);
  ctx.fillText('MAX.WT  30,480 KG', 138, 54);
  ctx.fillText('TARE     2,230 KG', 138, 68);
  ctx.fillText('PAYLOAD 28,250 KG', 138, 82);
  ctx.fillText('CU.CAP.  33.2 CUM', 138, 96);

  // Yellow Customs/Safety Seal plate
  ctx.fillStyle = '#facc15';
  ctx.fillRect(138, 110, 52, 16);
  ctx.fillStyle = '#000000';
  ctx.font = 'bold 8px monospace';
  ctx.fillText('CSC APPROVED', 142, 122);

  // Left door inspection markings
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 8px monospace';
  ctx.fillText('SAFETY TESTED', 22, 40);
  ctx.fillText('CARGO SEAL 177', 22, 54);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  containerTexturesCache.set(key, tex);
  return tex;
}

export function createRealisticShippingContainer(options?: {
  length?: number;
  height?: number;
  width?: number;
  colorTheme?: 'blue' | 'red' | 'green' | 'orange' | 'sand' | 'grey';
  shippingLine?: string;
  serial?: string;
}): THREE.Group {
  const group = new THREE.Group();

  const length = options?.length ?? 8.0;
  const height = options?.height ?? 3.2;
  const width = options?.width ?? 3.2;
  const colorTheme = options?.colorTheme ?? 'blue';

  const themeColors: Record<string, { hex: string; defaultLine: string }> = {
    blue: { hex: '#1e40af', defaultLine: 'MAERSK' },
    red: { hex: '#991b1b', defaultLine: 'HAPAG-LLOYD' },
    green: { hex: '#065f46', defaultLine: 'EVERGREEN' },
    orange: { hex: '#c2410c', defaultLine: 'CMA CGM' },
    sand: { hex: '#854d0e', defaultLine: 'NATO FORCES' },
    grey: { hex: '#334155', defaultLine: 'PACIFIC CARGO' },
  };

  const selectedTheme = themeColors[colorTheme] || themeColors.blue;
  const shippingLine = options?.shippingLine ?? selectedTheme.defaultLine;
  const serial = options?.serial ?? `${shippingLine.slice(0, 4)}U ${Math.floor(100000 + Math.random() * 900000)}-${Math.floor(Math.random() * 9)}`;

  // Procedural PBR materials
  const corrugatedTex = createCorrugatedContainerTexture(selectedTheme.hex, shippingLine, serial);
  const doorsTex = createContainerDoorTexture(selectedTheme.hex, serial);

  const sideMat = new THREE.MeshStandardMaterial({
    map: corrugatedTex,
    roughness: 0.55,
    metalness: 0.35,
  });

  const doorMat = new THREE.MeshStandardMaterial({
    map: doorsTex,
    roughness: 0.55,
    metalness: 0.35,
  });

  const roofMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(selectedTheme.hex).multiplyScalar(0.75),
    roughness: 0.7,
    metalness: 0.3,
  });

  const darkPostMat = getMaterial('containerDarkFrame', () => new THREE.MeshStandardMaterial({
    color: 0x181e26,
    roughness: 0.45,
    metalness: 0.75,
  }));

  const galvanizedSteel = getMaterial('containerGalvanized', () => new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    roughness: 0.25,
    metalness: 0.85,
  }));

  const handleGripMat = getMaterial('containerHandleGrip', () => new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.4,
  }));

  // 1. Core Corrugated Box Body
  // In Three.js BoxGeometry materials order: [+X, -X, +Y, -Y, +Z, -Z]
  // With length along X, height Y, width Z:
  const bodyGeo = new THREE.BoxGeometry(length - 0.14, height - 0.14, width - 0.14);
  const bodyMaterials = [
    doorMat,     // +X front cargo doors
    sideMat,     // -X back wall
    roofMat,     // +Y roof
    darkPostMat, // -Y bottom
    sideMat,     // +Z right long side
    sideMat,     // -Z left long side
  ];
  const body = new THREE.Mesh(bodyGeo, bodyMaterials);
  body.position.y = height / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // 2. 4 Heavy Structural Corner Posts (Vertical Columns)
  const postW = 0.18;
  const halfL = length / 2 - postW / 2;
  const halfW = width / 2 - postW / 2;
  const postGeo = new THREE.BoxGeometry(postW, height, postW);

  [
    [-halfL, -halfW],
    [-halfL, halfW],
    [halfL, -halfW],
    [halfL, halfW],
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(postGeo, darkPostMat);
    post.position.set(px, height / 2, pz);
    post.castShadow = true;
    post.receiveShadow = true;
    group.add(post);
  });

  // 3. Top & Bottom Longitudinal Rails
  const railGeoX = new THREE.BoxGeometry(length, 0.14, 0.14);
  const railGeoZ = new THREE.BoxGeometry(0.14, 0.14, width);

  // Top rails
  const topRailZ1 = new THREE.Mesh(railGeoX, darkPostMat);
  topRailZ1.position.set(0, height - 0.07, halfW);
  group.add(topRailZ1);
  const topRailZ2 = new THREE.Mesh(railGeoX, darkPostMat);
  topRailZ2.position.set(0, height - 0.07, -halfW);
  group.add(topRailZ2);

  // Bottom rails
  const botRailZ1 = new THREE.Mesh(railGeoX, darkPostMat);
  botRailZ1.position.set(0, 0.07, halfW);
  group.add(botRailZ1);
  const botRailZ2 = new THREE.Mesh(railGeoX, darkPostMat);
  botRailZ2.position.set(0, 0.07, -halfW);
  group.add(botRailZ2);

  // End header rails
  const topEndRail1 = new THREE.Mesh(railGeoZ, darkPostMat);
  topEndRail1.position.set(halfL, height - 0.07, 0);
  group.add(topEndRail1);
  const topEndRail2 = new THREE.Mesh(railGeoZ, darkPostMat);
  topEndRail2.position.set(-halfL, height - 0.07, 0);
  group.add(topEndRail2);

  // 4. 8 Authentic ISO Corner Castings with Oval Twist-Lock Sockets
  const castingGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
  const socketGeo = new THREE.BoxGeometry(0.08, 0.12, 0.02);
  const socketMat = getMaterial('castingHole', () => new THREE.MeshBasicMaterial({ color: 0x030712 }));

  for (const signX of [-1, 1]) {
    for (const signY of [0, 1]) {
      for (const signZ of [-1, 1]) {
        const casting = new THREE.Mesh(castingGeo, darkPostMat);
        const cy = signY === 0 ? 0.11 : height - 0.11;
        casting.position.set(signX * halfL, cy, signZ * halfW);
        casting.castShadow = true;
        group.add(casting);

        // Twistlock aperture on outer face
        const socket = new THREE.Mesh(socketGeo, socketMat);
        socket.position.set(signX * (halfL + 0.115), cy, signZ * halfW);
        socket.rotation.y = Math.PI / 2;
        group.add(socket);
      }
    }
  }

  // 5. Forklift Pockets along bottom side rails
  [-1.0, 1.0].forEach((ox) => {
    [halfW, -halfW].forEach((oz) => {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.16), darkPostMat);
      pocket.position.set(ox, 0.07, oz);
      group.add(pocket);
    });
  });

  // 6. Double Cargo Door Locking Bars & Handles (at +X end)
  const doorX = length / 2 + 0.02;
  const barGeo = new THREE.CylinderGeometry(0.025, 0.025, height - 0.32, 10);
  const keeperGeo = new THREE.BoxGeometry(0.06, 0.08, 0.06);

  // 4 Vertical Locking Bars across door width
  const barPositionsZ = [-width * 0.32, -width * 0.12, width * 0.12, width * 0.32];
  barPositionsZ.forEach((bz) => {
    const bar = new THREE.Mesh(barGeo, galvanizedSteel);
    bar.position.set(doorX, height / 2, bz);
    bar.castShadow = true;
    group.add(bar);

    // Top & bottom cam keepers
    const topKeeper = new THREE.Mesh(keeperGeo, darkPostMat);
    topKeeper.position.set(doorX, height - 0.18, bz);
    group.add(topKeeper);

    const botKeeper = new THREE.Mesh(keeperGeo, darkPostMat);
    botKeeper.position.set(doorX, 0.18, bz);
    group.add(botKeeper);

    // Rotating Door Handle at waist level
    const handleArm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.22), galvanizedSteel);
    handleArm.position.set(doorX + 0.04, height * 0.42, bz + (bz < 0 ? -0.10 : 0.10));
    group.add(handleArm);

    const handleGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 8), handleGripMat);
    handleGrip.rotation.x = Math.PI / 2;
    handleGrip.position.set(doorX + 0.06, height * 0.42, bz + (bz < 0 ? -0.16 : 0.16));
    group.add(handleGrip);
  });

  // 8 Heavy Industrial Door Hinges
  [0.18, height * 0.38, height * 0.62, height - 0.18].forEach((hy) => {
    [-width / 2 + 0.04, width / 2 - 0.04].forEach((hz) => {
      const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.10, 0.08), darkPostMat);
      hinge.position.set(doorX - 0.02, hy, hz);
      group.add(hinge);
    });
  });

  return group;
}

export interface WalkInContainerResult {
  group: THREE.Group;
  colliders: BoxCollider[];
}

// Rotates an axis-aligned local bounding box around the Y axis by rotY, then translates by (worldX, worldY, worldZ)
function rotateAndOffsetBox(
  lx: number,
  lz: number,
  lw: number,
  ld: number,
  minY: number,
  maxY: number,
  worldX: number,
  worldY: number,
  worldZ: number,
  rotY: number,
  isLadder = false,
): BoxCollider {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);

  // Compute rotated center offset from (worldX, worldZ)
  const rx = lx * cos + lz * sin;
  const rz = -lx * sin + lz * cos;

  // Compute rotated bounding box extent
  const halfW = (Math.abs(lw * cos) + Math.abs(ld * sin)) / 2;
  const halfD = (Math.abs(lw * sin) + Math.abs(ld * cos)) / 2;

  return {
    minX: worldX + rx - halfW,
    maxX: worldX + rx + halfW,
    minZ: worldZ + rz - halfD,
    maxZ: worldZ + rz + halfD,
    minY: worldY + minY,
    maxY: worldY + maxY,
    isLadder,
  };
}

// Ultra-Realistic Walk-In & Climbable Shipping Container (Enter inside + Climb on roof via ladder/crates)
export function createWalkInShippingContainer(
  x: number,
  y: number,
  z: number,
  rotY: number,
  options?: {
    length?: number;
    height?: number;
    width?: number;
    colorTheme?: 'blue' | 'red' | 'green' | 'orange' | 'sand' | 'grey';
    shippingLine?: string;
    serial?: string;
    isTunnel?: boolean;
    hasLadder?: boolean;
    hasSteppingCrates?: boolean;
  },
): WalkInContainerResult {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotY;

  const length = options?.length ?? 8.0;
  const height = options?.height ?? 3.0;
  const width = options?.width ?? 3.0;
  const colorTheme = options?.colorTheme ?? 'blue';
  const isTunnel = options?.isTunnel ?? false;
  const hasLadder = options?.hasLadder ?? true;
  const hasSteppingCrates = options?.hasSteppingCrates ?? true;

  const themeColors: Record<string, { hex: string; defaultLine: string }> = {
    blue: { hex: '#1e40af', defaultLine: 'MAERSK' },
    red: { hex: '#991b1b', defaultLine: 'HAPAG-LLOYD' },
    green: { hex: '#065f46', defaultLine: 'EVERGREEN' },
    orange: { hex: '#c2410c', defaultLine: 'CMA CGM' },
    sand: { hex: '#854d0e', defaultLine: 'NATO FORCES' },
    grey: { hex: '#334155', defaultLine: 'PACIFIC CARGO' },
  };

  const selectedTheme = themeColors[colorTheme] || themeColors.blue;
  const shippingLine = options?.shippingLine ?? selectedTheme.defaultLine;
  const serial = options?.serial ?? `${shippingLine.slice(0, 4)}U ${Math.floor(100000 + Math.random() * 900000)}-${Math.floor(Math.random() * 9)}`;

  // Procedural Materials
  const corrugatedTex = createCorrugatedContainerTexture(selectedTheme.hex, shippingLine, serial);
  const doorsTex = createContainerDoorTexture(selectedTheme.hex, serial);

  const wallMat = new THREE.MeshStandardMaterial({
    map: corrugatedTex,
    roughness: 0.55,
    metalness: 0.35,
  });

  const doorMat = new THREE.MeshStandardMaterial({
    map: doorsTex,
    roughness: 0.55,
    metalness: 0.35,
  });

  const roofMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(selectedTheme.hex).multiplyScalar(0.72),
    roughness: 0.75,
    metalness: 0.3,
  });

  const floorMat = getMaterial('containerWoodFloor', () => new THREE.MeshStandardMaterial({
    color: 0x5a4128,
    roughness: 0.88,
    metalness: 0.05,
  }));

  const darkPostMat = getMaterial('containerDarkFrame', () => new THREE.MeshStandardMaterial({
    color: 0x181e26,
    roughness: 0.45,
    metalness: 0.75,
  }));

  const galvanizedSteel = getMaterial('containerGalvanized', () => new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    roughness: 0.25,
    metalness: 0.85,
  }));

  const halfL = length / 2;
  const halfW = width / 2;
  const wallThick = 0.14;

  // 1. Plywood Cargo Floor (elevated ~6cm off ground)
  const floor = new THREE.Mesh(new THREE.BoxGeometry(length - 0.2, 0.12, width - 0.28), floorMat);
  floor.position.set(0, 0.06, 0);
  floor.receiveShadow = true;
  group.add(floor);

  // 2. Left Wall (along -Z face)
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(length, height, wallThick), wallMat);
  leftWall.position.set(0, height / 2, -halfW + wallThick / 2);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  group.add(leftWall);

  // 3. Right Wall (along +Z face)
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(length, height, wallThick), wallMat);
  rightWall.position.set(0, height / 2, halfW - wallThick / 2);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  group.add(rightWall);

  // 4. Back Wall (along -X face, if not a pass-through tunnel)
  if (!isTunnel) {
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, height, width - wallThick * 2), wallMat);
    backWall.position.set(-halfL + wallThick / 2, height / 2, 0);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    group.add(backWall);
  } else {
    // If tunnel, add open doors at -X end as well
    const backDoorL = new THREE.Mesh(new THREE.BoxGeometry(0.06, height - 0.24, (width - 0.3) / 2), doorMat);
    backDoorL.position.set(-halfL, height / 2, -halfW * 0.7);
    backDoorL.rotation.y = -1.95;
    group.add(backDoorL);

    const backDoorR = new THREE.Mesh(new THREE.BoxGeometry(0.06, height - 0.24, (width - 0.3) / 2), doorMat);
    backDoorR.position.set(-halfL, height / 2, halfW * 0.7);
    backDoorR.rotation.y = 1.95;
    group.add(backDoorR);
  }

  // 5. Heavy Corrugated Roof (accessible and climbable on top!)
  const roof = new THREE.Mesh(new THREE.BoxGeometry(length, 0.16, width), roofMat);
  roof.position.set(0, height - 0.08, 0);
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  // Roof non-slip perimeter frame
  const roofRimX1 = new THREE.Mesh(new THREE.BoxGeometry(length, 0.08, 0.10), darkPostMat);
  roofRimX1.position.set(0, height + 0.04, -halfW + 0.05);
  group.add(roofRimX1);
  const roofRimX2 = new THREE.Mesh(new THREE.BoxGeometry(length, 0.08, 0.10), darkPostMat);
  roofRimX2.position.set(0, height + 0.04, halfW - 0.05);
  group.add(roofRimX2);

  // 6. 4 Heavy Structural Corner Posts & ISO Corner Castings
  const postW = 0.18;
  const postGeo = new THREE.BoxGeometry(postW, height, postW);
  [
    [-halfL + postW / 2, -halfW + postW / 2],
    [-halfL + postW / 2, halfW - postW / 2],
    [halfL - postW / 2, -halfW + postW / 2],
    [halfL - postW / 2, halfW - postW / 2],
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(postGeo, darkPostMat);
    post.position.set(px, height / 2, pz);
    post.castShadow = true;
    group.add(post);
  });

  // 8 Corner Castings with twistlock sockets
  const castingGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
  for (const signX of [-1, 1]) {
    for (const signY of [0, 1]) {
      for (const signZ of [-1, 1]) {
        const casting = new THREE.Mesh(castingGeo, darkPostMat);
        const cy = signY === 0 ? 0.11 : height - 0.11;
        casting.position.set(signX * (halfL - 0.11), cy, signZ * (halfW - 0.11));
        casting.castShadow = true;
        group.add(casting);
      }
    }
  }

  // 7. Open Front Cargo Doors at +X (swung wide open at ~115 degrees)
  const doorWidth = (width - 0.3) / 2;
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(0.06, height - 0.24, doorWidth), doorMat);
  doorL.position.set(halfL, height / 2, -halfW * 0.7);
  doorL.rotation.y = -1.95;
  doorL.castShadow = true;
  group.add(doorL);

  const doorR = new THREE.Mesh(new THREE.BoxGeometry(0.06, height - 0.24, doorWidth), doorMat);
  doorR.position.set(halfL, height / 2, halfW * 0.7);
  doorR.rotation.y = 1.95;
  doorR.castShadow = true;
  group.add(doorR);

  // Locking bars on open doors
  [-1.95, 1.95].forEach((rot, idx) => {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, height - 0.4, 8), galvanizedSteel);
    bar.rotation.y = rot;
    bar.position.set(halfL + 0.35, height / 2, (idx === 0 ? -halfW * 0.75 : halfW * 0.75));
    group.add(bar);
  });

  // 8. Interior Tactical LED Emergency Light Strip & PointLight
  const lightBar = new THREE.Mesh(
    new THREE.BoxGeometry(length * 0.6, 0.04, 0.08),
    getMaterial('containerInteriorLamp', () => new THREE.MeshBasicMaterial({ color: 0xfde047 })),
  );
  lightBar.position.set(0, height - 0.14, 0);
  group.add(lightBar);

  const interiorLight = new THREE.PointLight(0xf59e0b, 1.6, 7.5);
  interiorLight.position.set(0, height - 0.3, 0);
  group.add(interiorLight);

  // 9. Interior Ammo Crate for ducking/crouching cover
  const innerCrate = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.75, 0.8),
    getMaterial('crateWoodPBR', () => new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6, metalness: 0.3 })),
  );
  innerCrate.position.set(0.6, 0.375, halfW - 0.55);
  innerCrate.castShadow = true;
  innerCrate.receiveShadow = true;
  group.add(innerCrate);

  // 10. Exterior Climbable Steel Service Ladder
  if (hasLadder) {
    const ladderX = halfL - 0.8;
    const ladderZ = -halfW - 0.08;
    const ladderH = height + 0.35;

    // 2 Vertical side rails
    const railGeo = new THREE.CylinderGeometry(0.022, 0.022, ladderH, 8);
    const rail1 = new THREE.Mesh(railGeo, galvanizedSteel);
    rail1.position.set(ladderX - 0.25, ladderH / 2, ladderZ);
    rail1.castShadow = true;
    group.add(rail1);

    const rail2 = new THREE.Mesh(railGeo, galvanizedSteel);
    rail2.position.set(ladderX + 0.25, ladderH / 2, ladderZ);
    rail2.castShadow = true;
    group.add(rail2);

    // 8 Horizontal rungs
    const rungGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.5, 8);
    for (let r = 0; r < 8; r++) {
      const rung = new THREE.Mesh(rungGeo, galvanizedSteel);
      rung.rotation.z = Math.PI / 2;
      rung.position.set(ladderX, 0.35 + r * 0.38, ladderZ);
      rung.castShadow = true;
      group.add(rung);
    }

    // Top safety handrail hoop extending onto roof
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.02, 6, 12, Math.PI), galvanizedSteel);
    hoop.position.set(ladderX, ladderH, ladderZ + 0.15);
    hoop.rotation.x = -Math.PI / 2;
    group.add(hoop);
  }

  // 11. Stepped Crates / Sandbags on side (Alternative natural stepping stairs to roof)
  if (hasSteppingCrates) {
    const stepSideZ = halfW + 0.65;

    // Step 1: Sandbag tier (y = 0.45)
    const sandbagStep = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 0.45, 0.85),
      getMaterial('sandbagBurlapPBR', () => new THREE.MeshStandardMaterial({ color: 0xbfa57a, roughness: 0.9 })),
    );
    sandbagStep.position.set(-1.0, 0.225, stepSideZ);
    sandbagStep.castShadow = true;
    sandbagStep.receiveShadow = true;
    group.add(sandbagStep);

    // Step 2: Ammo Crate (y = 1.25)
    const crateStep1 = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.80, 0.85),
      getMaterial('crateDarkMolding', () => new THREE.MeshStandardMaterial({ color: 0x222a1d, roughness: 0.6 })),
    );
    crateStep1.position.set(0.2, 0.625, stepSideZ);
    crateStep1.castShadow = true;
    crateStep1.receiveShadow = true;
    group.add(crateStep1);

    // Step 3: Upper Stacking Crate (y = 2.05)
    const crateStep2 = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.80, 0.85),
      getMaterial('crateGalvHardware', () => new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 })),
    );
    crateStep2.position.set(1.5, 1.425, stepSideZ);
    crateStep2.castShadow = true;
    crateStep2.receiveShadow = true;
    group.add(crateStep2);
  }

  // Colliders Generation
  const colliders: BoxCollider[] = [];

  // Left wall
  colliders.push(rotateAndOffsetBox(0, -halfW + wallThick / 2, length, wallThick, 0, height, x, y, z, rotY));
  // Right wall
  colliders.push(rotateAndOffsetBox(0, halfW - wallThick / 2, length, wallThick, 0, height, x, y, z, rotY));

  // Back wall (if not tunnel)
  if (!isTunnel) {
    colliders.push(rotateAndOffsetBox(-halfL + wallThick / 2, 0, wallThick, width - wallThick * 2, 0, height, x, y, z, rotY));
  }

  // Heavy Roof (walkable platform at top!)
  colliders.push(rotateAndOffsetBox(0, 0, length, width, height - 0.20, height, x, y, z, rotY));

  // Interior cover crate
  colliders.push(rotateAndOffsetBox(0.6, halfW - 0.55, 0.9, 0.8, 0, 0.75, x, y, z, rotY));

  // Ladder (with isLadder: true so player can climb up!)
  if (hasLadder) {
    colliders.push(rotateAndOffsetBox(halfL - 0.8, -halfW - 0.12, 0.7, 0.45, 0, height + 0.45, x, y, z, rotY, true));
  }

  // Stepped crates beside container
  if (hasSteppingCrates) {
    const stepSideZ = halfW + 0.65;
    colliders.push(rotateAndOffsetBox(-1.0, stepSideZ, 1.0, 0.85, 0, 0.45, x, y, z, rotY));
    colliders.push(rotateAndOffsetBox(0.2, stepSideZ, 1.1, 0.85, 0, 1.25, x, y, z, rotY));
    colliders.push(rotateAndOffsetBox(1.5, stepSideZ, 1.1, 0.85, 0, 2.05, x, y, z, rotY));
  }

  return { group, colliders };
}

export interface ProceduralModelResult {
  group: THREE.Group;
  colliders: BoxCollider[];
}

// --- CLIMBABLE MILITARY WATCHTOWER / SNIPER PERCH ---
export function createMilitaryWatchtower(
  x: number,
  y: number,
  z: number,
  rotY: number = 0,
  options?: {
    platformHeight?: number;
    platformSize?: number;
    colorTheme?: 'desert' | 'camo' | 'industrial';
  },
): ProceduralModelResult {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotY;

  const platH = options?.platformHeight ?? 5.4;
  const platSize = options?.platformSize ?? 3.8;
  const totalH = platH + 2.5; // canopy roof height ~ 7.9m
  const halfSize = platSize / 2;

  // Materials
  const timberMat = getMaterial('watchtowerTimber', () => new THREE.MeshStandardMaterial({
    color: 0x4a3728,
    roughness: 0.85,
    metalness: 0.1,
  }));

  const darkSteel = getMaterial('watchtowerSteel', () => new THREE.MeshStandardMaterial({
    color: 0x242b35,
    roughness: 0.45,
    metalness: 0.8,
  }));

  const camoCanopyMat = getMaterial('watchtowerCanopy', () => new THREE.MeshStandardMaterial({
    color: 0x556b2f,
    roughness: 0.9,
    metalness: 0.05,
  }));

  const sandbagMat = getMaterial('watchtowerSandbag', () => new THREE.MeshStandardMaterial({
    color: 0xc4a47c,
    roughness: 0.92,
  }));

  const galvSteel = getMaterial('watchtowerLadder', () => new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    roughness: 0.35,
    metalness: 0.85,
  }));

  // 1. Four Heavy Lattice Corner Support Legs
  const legW = 0.22;
  const legGeo = new THREE.BoxGeometry(legW, totalH, legW);
  const legOffsets: [number, number][] = [
    [-halfSize + 0.18, -halfSize + 0.18],
    [-halfSize + 0.18, halfSize - 0.18],
    [halfSize - 0.18, -halfSize + 0.18],
    [halfSize - 0.18, halfSize - 0.18],
  ];

  legOffsets.forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, timberMat);
    leg.position.set(lx, totalH / 2, lz);
    leg.castShadow = true;
    group.add(leg);

    // Concrete footings
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.5), darkSteel);
    foot.position.set(lx, 0.2, lz);
    foot.castShadow = true;
    group.add(foot);
  });

  // 2. Structural Cross-Bracing Beams at 2 tiers (1.8m and 3.6m)
  [1.8, 3.6].forEach((tierY) => {
    const braceGeoX = new THREE.BoxGeometry(platSize - 0.3, 0.14, 0.14);
    const brace1 = new THREE.Mesh(braceGeoX, timberMat);
    brace1.position.set(0, tierY, -halfSize + 0.18);
    brace1.castShadow = true;
    group.add(brace1);

    const brace2 = new THREE.Mesh(braceGeoX, timberMat);
    brace2.position.set(0, tierY, halfSize - 0.18);
    brace2.castShadow = true;
    group.add(brace2);

    const braceGeoZ = new THREE.BoxGeometry(0.14, 0.14, platSize - 0.3);
    const brace3 = new THREE.Mesh(braceGeoZ, timberMat);
    brace3.position.set(-halfSize + 0.18, tierY, 0);
    brace3.castShadow = true;
    group.add(brace3);

    const brace4 = new THREE.Mesh(braceGeoZ, timberMat);
    brace4.position.set(halfSize - 0.18, tierY, 0);
    brace4.castShadow = true;
    group.add(brace4);
  });

  // 3. Elevated Main Deck / Sniper Floor (with opening for ladder)
  const deckThick = 0.18;
  const deckL = new THREE.Mesh(new THREE.BoxGeometry(platSize * 0.65, deckThick, platSize), timberMat);
  deckL.position.set(platSize * 0.175, platH - deckThick / 2, 0);
  deckL.castShadow = true;
  deckL.receiveShadow = true;
  group.add(deckL);

  const deckR = new THREE.Mesh(new THREE.BoxGeometry(platSize * 0.35, deckThick, platSize * 0.6), timberMat);
  deckR.position.set(-platSize * 0.325, platH - deckThick / 2, platSize * 0.2);
  deckR.castShadow = true;
  deckR.receiveShadow = true;
  group.add(deckR);

  // 4. Perimeter Sandbag Balustrades / Chest-High Sniper Cover (1.05m high with shooting slits)
  const railH = 1.05;
  const bagGeoFront = new THREE.BoxGeometry(platSize - 0.4, railH, 0.32);
  // Front sandbags (South face)
  const bagSouth = new THREE.Mesh(bagGeoFront, sandbagMat);
  bagSouth.position.set(0, platH + railH / 2, halfSize - 0.16);
  bagSouth.castShadow = true;
  bagSouth.receiveShadow = true;
  group.add(bagSouth);

  // Back sandbags (North face)
  const bagNorth = new THREE.Mesh(bagGeoFront, sandbagMat);
  bagNorth.position.set(0, platH + railH / 2, -halfSize + 0.16);
  bagNorth.castShadow = true;
  bagNorth.receiveShadow = true;
  group.add(bagNorth);

  // Right sandbags (East face)
  const bagEast = new THREE.Mesh(new THREE.BoxGeometry(0.32, railH, platSize - 0.4), sandbagMat);
  bagEast.position.set(halfSize - 0.16, platH + railH / 2, 0);
  bagEast.castShadow = true;
  bagEast.receiveShadow = true;
  group.add(bagEast);

  // West side has half-barrier for ladder entry
  const bagWest = new THREE.Mesh(new THREE.BoxGeometry(0.32, railH, platSize * 0.55), sandbagMat);
  bagWest.position.set(-halfSize + 0.16, platH + railH / 2, platSize * 0.22);
  bagWest.castShadow = true;
  bagWest.receiveShadow = true;
  group.add(bagWest);

  // Steel safety top rail tube
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(platSize, 0.06, 0.06), darkSteel);
  topRail.position.set(0, platH + railH + 0.03, halfSize - 0.16);
  group.add(topRail);

  // 5. Sloped Canopy Weather Roof
  const roofGeo = new THREE.BoxGeometry(platSize + 0.6, 0.12, platSize + 0.6);
  const canopy = new THREE.Mesh(roofGeo, camoCanopyMat);
  canopy.position.set(0, totalH, 0);
  canopy.rotation.x = 0.05; // slight drainage pitch
  canopy.castShadow = true;
  group.add(canopy);

  // 6. Tactical Spotter Lantern / Point Light on Watchtower
  const lamp = new THREE.PointLight(0xfef08a, 1.8, 12);
  lamp.position.set(0, totalH - 0.4, 0);
  group.add(lamp);

  // 7. Full-Height Climbable Steel Ladder (From y=0 to y=platH + 0.8m)
  const ladderZ = -halfSize * 0.35;
  const ladderX = -halfSize + 0.05;
  const ladderTotalH = platH + 1.1;

  // 2 Side rails
  const lRail1 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, ladderTotalH, 8), galvSteel);
  lRail1.position.set(ladderX, ladderTotalH / 2, ladderZ - 0.22);
  group.add(lRail1);

  const lRail2 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, ladderTotalH, 8), galvSteel);
  lRail2.position.set(ladderX, ladderTotalH / 2, ladderZ + 0.22);
  group.add(lRail2);

  // 14 Ladder Rungs
  const rungCount = Math.floor(ladderTotalH / 0.38);
  const rungGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.44, 8);
  for (let r = 0; r < rungCount; r++) {
    const rung = new THREE.Mesh(rungGeo, galvSteel);
    rung.rotation.x = Math.PI / 2;
    rung.position.set(ladderX, 0.35 + r * 0.38, ladderZ);
    rung.castShadow = true;
    group.add(rung);
  }

  // Colliders for watchtower
  const colliders: BoxCollider[] = [];

  // Corner legs
  legOffsets.forEach(([lx, lz]) => {
    colliders.push(rotateAndOffsetBox(lx, lz, legW + 0.1, legW + 0.1, 0, totalH, x, y, z, rotY));
  });

  // Elevated floor platform (walkable platform at top!)
  colliders.push(rotateAndOffsetBox(0, 0, platSize, platSize, platH - deckThick, platH, x, y, z, rotY));

  // Balustrades (waist-high cover)
  colliders.push(rotateAndOffsetBox(0, halfSize - 0.16, platSize - 0.4, 0.35, platH, platH + railH, x, y, z, rotY));
  colliders.push(rotateAndOffsetBox(0, -halfSize + 0.16, platSize - 0.4, 0.35, platH, platH + railH, x, y, z, rotY));
  colliders.push(rotateAndOffsetBox(halfSize - 0.16, 0, 0.35, platSize - 0.4, platH, platH + railH, x, y, z, rotY));
  colliders.push(rotateAndOffsetBox(-halfSize + 0.16, platSize * 0.22, 0.35, platSize * 0.55, platH, platH + railH, x, y, z, rotY));

  // Climbable Ladder (with isLadder: true)
  colliders.push(rotateAndOffsetBox(ladderX, ladderZ, 0.55, 0.55, 0, platH + 1.0, x, y, z, rotY, true));

  return { group, colliders };
}

// --- REALISTIC VEHICLE 1: TACTICAL MILITARY HUMVEE / ARMORED OFF-ROADER ---
export function createTacticalHumvee(
  x: number,
  y: number,
  z: number,
  rotY: number = 0,
  options?: {
    camoColor?: number;
    hasTurret?: boolean;
    hasRoofRack?: boolean;
  },
): ProceduralModelResult {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotY;

  const bodyColor = options?.camoColor ?? 0x475543; // olive drab tactical green
  const darkMetal = getMaterial('humveeDarkMetal', () => new THREE.MeshStandardMaterial({
    color: 0x1e242b,
    roughness: 0.5,
    metalness: 0.8,
  }));

  const armorMat = getMaterial(`humveeArmor_${bodyColor}`, () => new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: 0.65,
    metalness: 0.3,
  }));

  const tireRubber = getMaterial('humveeTireRubber', () => new THREE.MeshStandardMaterial({
    color: 0x111315,
    roughness: 0.95,
    metalness: 0.05,
  }));

  const wheelRim = getMaterial('humveeWheelRim', () => new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.4,
    metalness: 0.7,
  }));

  const glassMat = getMaterial('humveeGlass', () => new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    roughness: 0.1,
    metalness: 0.1,
    transmission: 0.85,
    transparent: true,
    opacity: 0.8,
    ior: 1.5,
  }));

  const lightGlowMat = getMaterial('headlightGlow', () => new THREE.MeshBasicMaterial({
    color: 0xfffbeb,
  }));

  const tailLightMat = getMaterial('taillightGlow', () => new THREE.MeshBasicMaterial({
    color: 0xef4444,
  }));

  const length = 4.8;
  const width = 2.2;
  const height = 1.95;

  // 1. Heavy Undercarriage Frame & Skid Plate
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, 0.3, length - 0.4), darkMetal);
  chassis.position.set(0, 0.45, 0);
  chassis.castShadow = true;
  group.add(chassis);

  // 2. Front Heavy Steel Bullbar / Brush Guard & Winch
  const bullbar = new THREE.Mesh(new THREE.BoxGeometry(width - 0.1, 0.55, 0.12), darkMetal);
  bullbar.position.set(0, 0.65, length / 2 + 0.12);
  bullbar.castShadow = true;
  group.add(bullbar);

  // Bullbar vertical loops
  [-0.6, 0.6].forEach((bx) => {
    const loop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.7, 0.08), darkMetal);
    loop.position.set(bx, 0.8, length / 2 + 0.12);
    group.add(loop);
  });

  // Front Winch
  const winch = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.45, 12), darkMetal);
  winch.rotation.z = Math.PI / 2;
  winch.position.set(0, 0.5, length / 2 + 0.18);
  group.add(winch);

  // 3. Lower Armored Body Shell
  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(width, 0.55, length), armorMat);
  lowerBody.position.set(0, 0.8, 0);
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  group.add(lowerBody);

  // 4. Sloped Engine Hood (Front)
  const hood = new THREE.Mesh(new THREE.BoxGeometry(width - 0.16, 0.28, 1.6), armorMat);
  hood.position.set(0, 1.15, length / 2 - 0.85);
  hood.rotation.x = -0.06; // slight forward slope
  hood.castShadow = true;
  hood.receiveShadow = true;
  group.add(hood);

  // Hood Grille cooling slats
  const grille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.65, 0.32, 0.06), darkMetal);
  grille.position.set(0, 0.95, length / 2 + 0.02);
  group.add(grille);

  // 5. Armored Cabin & Sloped Roof
  const cabinL = 2.6;
  const cabinW = width - 0.12;
  const cabinH = 0.8;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(cabinW, cabinH, cabinL), armorMat);
  cabin.position.set(0, 1.48, -0.4);
  cabin.castShadow = true;
  cabin.receiveShadow = true;
  group.add(cabin);

  // 6. Angled Windshield (Tinted Ballistic Glass)
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(cabinW - 0.15, 0.48, 0.06), glassMat);
  windshield.position.set(0, 1.45, length / 2 - 1.7);
  windshield.rotation.x = -0.32; // aggressive military rake
  group.add(windshield);

  // 4 Side Windows
  [-cabinW / 2 - 0.01, cabinW / 2 + 0.01].forEach((sideX) => {
    [-0.1, -0.8].forEach((winZ) => {
      const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.32, 0.55), glassMat);
      sideWin.position.set(sideX, 1.5, winZ);
      group.add(sideWin);
    });
  });

  // 7. Four Heavy All-Terrain Tires with Rims & Lug Nuts
  const wheelR = 0.44;
  const wheelThick = 0.32;
  const tireGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelThick, 16);
  tireGeo.rotateZ(Math.PI / 2);

  const rimGeo = new THREE.CylinderGeometry(wheelR * 0.6, wheelR * 0.6, wheelThick + 0.02, 12);
  rimGeo.rotateZ(Math.PI / 2);

  const wheelPositions: [number, number, number][] = [
    [-width / 2 - 0.06, wheelR, 1.45],  // front left
    [width / 2 + 0.06, wheelR, 1.45],   // front right
    [-width / 2 - 0.06, wheelR, -1.45], // rear left
    [width / 2 + 0.06, wheelR, -1.45],  // rear right
  ];

  wheelPositions.forEach(([wx, wy, wz]) => {
    const tire = new THREE.Mesh(tireGeo, tireRubber);
    tire.position.set(wx, wy, wz);
    tire.castShadow = true;
    group.add(tire);

    const rim = new THREE.Mesh(rimGeo, wheelRim);
    rim.position.set(wx, wy, wz);
    group.add(rim);

    // Flared Wheel Arches / Fenders
    const fender = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, wheelR * 2.2), armorMat);
    fender.position.set(wx * 0.95, wy + wheelR + 0.08, wz);
    fender.castShadow = true;
    group.add(fender);
  });

  // 8. Headlights & Taillights
  // Dual Xenon Headlights
  [-0.65, 0.65].forEach((lx) => {
    const lightMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.04), lightGlowMat);
    lightMesh.position.set(lx, 0.95, length / 2 + 0.02);
    group.add(lightMesh);

    // Amber indicator
    const ind = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.04), getMaterial('amberTurnSignal', () => new THREE.MeshBasicMaterial({ color: 0xf59e0b })));
    ind.position.set(lx > 0 ? lx + 0.16 : lx - 0.16, 0.95, length / 2 + 0.02);
    group.add(ind);
  });

  // Red Taillights
  [-0.75, 0.75].forEach((lx) => {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.04), tailLightMat);
    tail.position.set(lx, 0.95, -length / 2 - 0.02);
    group.add(tail);
  });

  // 9. Side Mirrors & Snorkel / Exhaust Stack
  [-width / 2 - 0.18, width / 2 + 0.18].forEach((mx) => {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.14), darkMetal);
    mirror.position.set(mx, 1.45, length / 2 - 1.7);
    group.add(mirror);
  });

  // Air Snorkel along right A-pillar
  const snorkel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.1, 8), darkMetal);
  snorkel.position.set(width / 2 + 0.12, 1.45, length / 2 - 1.55);
  group.add(snorkel);

  // 10. Roof Cargo Rack & Spare Wheel
  const rackMat = darkMetal;
  const rack = new THREE.Mesh(new THREE.BoxGeometry(cabinW - 0.2, 0.14, cabinL - 0.4), rackMat);
  rack.position.set(0, 1.95, -0.4);
  rack.castShadow = true;
  group.add(rack);

  // Roof Spare Tire mounted in rack
  const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.9, wheelR * 0.9, 0.28, 14), tireRubber);
  spareTire.position.set(0, 2.12, -0.6);
  spareTire.castShadow = true;
  group.add(spareTire);

  // Whip Antenna
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.005, 1.4, 6), darkMetal);
  antenna.position.set(-cabinW / 2 + 0.15, 2.5, -cabinL / 2 - 0.2);
  antenna.rotation.z = 0.08;
  group.add(antenna);

  // Colliders for Tactical Humvee (jumpable on hood, then on roof)
  const colliders: BoxCollider[] = [];

  // Lower chassis & fenders
  colliders.push(rotateAndOffsetBox(0, 0, width + 0.25, length + 0.25, 0, 0.9, x, y, z, rotY));

  // Front Hood (step-up surface at ~1.15m)
  colliders.push(rotateAndOffsetBox(0, length / 2 - 0.85, width - 0.1, 1.6, 0.9, 1.25, x, y, z, rotY));

  // Main Cabin & Roof (walkable platform at top ~1.95m)
  colliders.push(rotateAndOffsetBox(0, -0.4, cabinW, cabinL, 1.25, 2.05, x, y, z, rotY));

  return { group, colliders };
}

// --- REALISTIC VEHICLE 2: URBAN PATROL SEDAN / POLICE CRUISER ---
export function createPatrolSedan(
  x: number,
  y: number,
  z: number,
  rotY: number = 0,
  options?: {
    isPolice?: boolean;
    colorHex?: number;
  },
): ProceduralModelResult {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotY;

  const isPolice = options?.isPolice ?? true;
  const paintColor = options?.colorHex ?? (isPolice ? 0x0f172a : 0x1e3a8a);

  const bodyMat = getMaterial(`sedanPaint_${paintColor}`, () => new THREE.MeshStandardMaterial({
    color: paintColor,
    roughness: 0.35,
    metalness: 0.65,
  }));

  const policeWhite = getMaterial('policeWhite', () => new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.3,
    metalness: 0.2,
  }));

  const darkTrim = getMaterial('sedanTrim', () => new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.5,
    metalness: 0.5,
  }));

  const chromeMat = getMaterial('sedanChrome', () => new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.15,
    metalness: 0.9,
  }));

  const tireRubber = getMaterial('sedanTire', () => new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.92,
  }));

  const glassMat = getMaterial('sedanGlass', () => new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.2,
    transmission: 0.8,
    transparent: true,
    opacity: 0.75,
  }));

  const length = 4.6;
  const width = 1.95;
  const height = 1.45;

  // 1. Lower Chassis & Bumpers
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(width, 0.35, length), darkTrim);
  chassis.position.set(0, 0.35, 0);
  chassis.castShadow = true;
  group.add(chassis);

  // Front Molded Bumper
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.05, 0.32, 0.22), darkTrim);
  frontBumper.position.set(0, 0.38, length / 2 + 0.08);
  frontBumper.castShadow = true;
  group.add(frontBumper);

  // 2. Main Body Shell (Doors & Fenders)
  const mainBody = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.45, length * 0.92),
    isPolice ? policeWhite : bodyMat,
  );
  mainBody.position.set(0, 0.65, 0);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  group.add(mainBody);

  // 3. Engine Hood (Front)
  const hoodL = 1.45;
  const hood = new THREE.Mesh(new THREE.BoxGeometry(width - 0.15, 0.16, hoodL), bodyMat);
  hood.position.set(0, 0.82, length / 2 - hoodL / 2 - 0.1);
  hood.rotation.x = -0.04;
  hood.castShadow = true;
  hood.receiveShadow = true;
  group.add(hood);

  // Chrome Grille
  const grille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.5, 0.22, 0.05), chromeMat);
  grille.position.set(0, 0.65, length / 2 + 0.02);
  group.add(grille);

  // 4. Rear Trunk Deck
  const trunkL = 1.05;
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(width - 0.15, 0.16, trunkL), bodyMat);
  trunk.position.set(0, 0.82, -length / 2 + trunkL / 2 + 0.1);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // 5. Aerodynamic Passenger Cabin & Roof
  const cabinL = 2.1;
  const cabinW = width - 0.18;
  const cabinH = 0.58;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(cabinW, cabinH, cabinL), bodyMat);
  cabin.position.set(0, 1.15, 0.05);
  cabin.castShadow = true;
  cabin.receiveShadow = true;
  group.add(cabin);

  // Windshield & Rear Window
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(cabinW - 0.08, 0.48, 0.05), glassMat);
  windshield.position.set(0, 1.12, 1.05);
  windshield.rotation.x = -0.42;
  group.add(windshield);

  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(cabinW - 0.08, 0.44, 0.05), glassMat);
  rearGlass.position.set(0, 1.12, -0.95);
  rearGlass.rotation.x = 0.38;
  group.add(rearGlass);

  // 6. Four Wheels with Chrome Alloys
  const wheelR = 0.34;
  const wheelThick = 0.24;
  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelThick, 16);
  wheelGeo.rotateZ(Math.PI / 2);

  const hubGeo = new THREE.CylinderGeometry(wheelR * 0.65, wheelR * 0.65, wheelThick + 0.02, 12);
  hubGeo.rotateZ(Math.PI / 2);

  const wheelPositions: [number, number, number][] = [
    [-width / 2 - 0.04, wheelR, 1.35],
    [width / 2 + 0.04, wheelR, 1.35],
    [-width / 2 - 0.04, wheelR, -1.35],
    [width / 2 + 0.04, wheelR, -1.35],
  ];

  wheelPositions.forEach(([wx, wy, wz]) => {
    const tire = new THREE.Mesh(wheelGeo, tireRubber);
    tire.position.set(wx, wy, wz);
    tire.castShadow = true;
    group.add(tire);

    const rim = new THREE.Mesh(hubGeo, chromeMat);
    rim.position.set(wx, wy, wz);
    group.add(rim);
  });

  // 7. Headlights & Taillights
  [-0.68, 0.68].forEach((hx) => {
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.12, 0.04),
      getMaterial('sedanHeadlight', () => new THREE.MeshBasicMaterial({ color: 0xffffff })),
    );
    head.position.set(hx, 0.68, length / 2 + 0.02);
    group.add(head);

    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.12, 0.04),
      getMaterial('sedanTaillight', () => new THREE.MeshBasicMaterial({ color: 0xdc2626 })),
    );
    tail.position.set(hx, 0.72, -length / 2 - 0.02);
    group.add(tail);
  });

  // 8. Emergency Police Lightbar on Roof (if police)
  if (isPolice) {
    const barFrame = new THREE.Mesh(new THREE.BoxGeometry(width * 0.65, 0.08, 0.18), darkTrim);
    barFrame.position.set(0, 1.48, 0.1);
    group.add(barFrame);

    // Blue strobe (left)
    const blueStrobe = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.28, 0.08, 0.16),
      getMaterial('policeBlue', () => new THREE.MeshBasicMaterial({ color: 0x2563eb })),
    );
    blueStrobe.position.set(-width * 0.16, 1.52, 0.1);
    group.add(blueStrobe);

    // Red strobe (right)
    const redStrobe = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.28, 0.08, 0.16),
      getMaterial('policeRed', () => new THREE.MeshBasicMaterial({ color: 0xef4444 })),
    );
    redStrobe.position.set(width * 0.16, 1.52, 0.1);
    group.add(redStrobe);
  }

  // Colliders for Sedan
  const colliders: BoxCollider[] = [];
  // Main base
  colliders.push(rotateAndOffsetBox(0, 0, width + 0.15, length + 0.15, 0, 0.75, x, y, z, rotY));
  // Hood (jumpable cover at ~0.95m)
  colliders.push(rotateAndOffsetBox(0, length / 2 - hoodL / 2 - 0.1, width - 0.1, hoodL, 0.75, 0.95, x, y, z, rotY));
  // Trunk
  colliders.push(rotateAndOffsetBox(0, -length / 2 + trunkL / 2 + 0.1, width - 0.1, trunkL, 0.75, 0.95, x, y, z, rotY));
  // Cabin & Roof (walkable platform at top ~1.55m)
  colliders.push(rotateAndOffsetBox(0, 0.05, cabinW, cabinL, 0.95, 1.55, x, y, z, rotY));

  return { group, colliders };
}

// --- REALISTIC VEHICLE 3: HEAVY TACTICAL PICKUP TRUCK / TECHNICAL ---
export function createPickupTruck(
  x: number,
  y: number,
  z: number,
  rotY: number = 0,
  options?: {
    colorHex?: number;
    hasRollbar?: boolean;
    hasCargoCrates?: boolean;
  },
): ProceduralModelResult {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotY;

  const paintColor = options?.colorHex ?? 0x78350f; // rugged desert brown
  const bodyMat = getMaterial(`pickupPaint_${paintColor}`, () => new THREE.MeshStandardMaterial({
    color: paintColor,
    roughness: 0.6,
    metalness: 0.35,
  }));

  const darkSteel = getMaterial('pickupSteel', () => new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    roughness: 0.5,
    metalness: 0.75,
  }));

  const tireRubber = getMaterial('pickupTire', () => new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.95,
  }));

  const length = 5.2;
  const width = 2.15;
  const height = 1.85;

  // 1. Chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, 0.32, length - 0.3), darkSteel);
  chassis.position.set(0, 0.45, 0);
  chassis.castShadow = true;
  group.add(chassis);

  // Front Steel Bumper
  const fPushBumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.42, 0.2), darkSteel);
  fPushBumper.position.set(0, 0.55, length / 2 + 0.08);
  fPushBumper.castShadow = true;
  group.add(fPushBumper);

  // 2. Front Engine Bay & Hood
  const hoodL = 1.6;
  const hood = new THREE.Mesh(new THREE.BoxGeometry(width, 0.42, hoodL), bodyMat);
  hood.position.set(0, 0.95, length / 2 - hoodL / 2 - 0.1);
  hood.castShadow = true;
  hood.receiveShadow = true;
  group.add(hood);

  // 3. Crew Cab & Cabin Roof
  const cabL = 1.8;
  const cabW = width - 0.1;
  const cabH = 0.85;
  const cab = new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, cabL), bodyMat);
  cab.position.set(0, 1.4, 0.5);
  cab.castShadow = true;
  cab.receiveShadow = true;
  group.add(cab);

  // Windshield
  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(cabW - 0.12, 0.55, 0.06),
    getMaterial('pickupGlass', () => new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.1, transmission: 0.8, transparent: true })),
  );
  windshield.position.set(0, 1.42, 1.38);
  windshield.rotation.x = -0.35;
  group.add(windshield);

  // 4. Rear Open Flatbed (Player can jump inside!)
  const bedL = 2.1;
  const bedW = width;
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(bedW - 0.2, 0.14, bedL), darkSteel);
  bedFloor.position.set(0, 0.68, -1.35);
  bedFloor.castShadow = true;
  bedFloor.receiveShadow = true;
  group.add(bedFloor);

  // Bed Side Panels
  const sidePanelGeo = new THREE.BoxGeometry(0.12, 0.55, bedL);
  const leftPanel = new THREE.Mesh(sidePanelGeo, bodyMat);
  leftPanel.position.set(-bedW / 2 + 0.06, 0.95, -1.35);
  leftPanel.castShadow = true;
  group.add(leftPanel);

  const rightPanel = new THREE.Mesh(sidePanelGeo, bodyMat);
  rightPanel.position.set(bedW / 2 - 0.06, 0.95, -1.35);
  rightPanel.castShadow = true;
  group.add(rightPanel);

  // Tailgate
  const tailgate = new THREE.Mesh(new THREE.BoxGeometry(bedW - 0.12, 0.55, 0.12), bodyMat);
  tailgate.position.set(0, 0.95, -length / 2 + 0.06);
  tailgate.castShadow = true;
  group.add(tailgate);

  // 5. Tubular Rollbar Cage over Flatbed
  const rollbarGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.85, 8);
  [-bedW / 2 + 0.25, bedW / 2 - 0.25].forEach((rx) => {
    const post = new THREE.Mesh(rollbarGeo, darkSteel);
    post.position.set(rx, 1.45, -0.45);
    post.castShadow = true;
    group.add(post);
  });
  const topCrossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, bedW - 0.45, 8), darkSteel);
  topCrossbar.rotation.z = Math.PI / 2;
  topCrossbar.position.set(0, 1.85, -0.45);
  group.add(topCrossbar);

  // 6. Inside Bed Cargo: Ammo Crate & Barrel
  const crateInBed = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.55, 0.65),
    getMaterial('crateWoodPBR', () => new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 })),
  );
  crateInBed.position.set(-0.35, 0.98, -1.2);
  crateInBed.castShadow = true;
  group.add(crateInBed);

  const barrelInBed = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.3, 0.75, 12),
    getMaterial('barrelOlive', () => new THREE.MeshStandardMaterial({ color: 0x4d5b43, roughness: 0.5 })),
  );
  barrelInBed.position.set(0.45, 1.08, -1.5);
  barrelInBed.castShadow = true;
  group.add(barrelInBed);

  // 7. Four Chunky Off-road Wheels
  const wheelR = 0.42;
  const wheelThick = 0.3;
  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelThick, 16);
  wheelGeo.rotateZ(Math.PI / 2);

  const wheelPositions: [number, number, number][] = [
    [-width / 2 - 0.05, wheelR, 1.55],
    [width / 2 + 0.05, wheelR, 1.55],
    [-width / 2 - 0.05, wheelR, -1.55],
    [width / 2 + 0.05, wheelR, -1.55],
  ];

  wheelPositions.forEach(([wx, wy, wz]) => {
    const tire = new THREE.Mesh(wheelGeo, tireRubber);
    tire.position.set(wx, wy, wz);
    tire.castShadow = true;
    group.add(tire);
  });

  // Colliders for Pickup Truck
  const colliders: BoxCollider[] = [];
  // Base
  colliders.push(rotateAndOffsetBox(0, 0, width + 0.2, length + 0.2, 0, 0.7, x, y, z, rotY));
  // Hood
  colliders.push(rotateAndOffsetBox(0, length / 2 - hoodL / 2 - 0.1, width, hoodL, 0.7, 1.15, x, y, z, rotY));
  // Cabin & Roof (platform at 1.85m)
  colliders.push(rotateAndOffsetBox(0, 0.5, cabW, cabL, 1.15, 1.85, x, y, z, rotY));
  // Flatbed floor (walkable at ~0.75m)
  colliders.push(rotateAndOffsetBox(0, -1.35, bedW - 0.25, bedL, 0.7, 0.75, x, y, z, rotY));
  // Flatbed sides (cover)
  colliders.push(rotateAndOffsetBox(-bedW / 2 + 0.06, -1.35, 0.2, bedL, 0.75, 1.25, x, y, z, rotY));
  colliders.push(rotateAndOffsetBox(bedW / 2 - 0.06, -1.35, 0.2, bedL, 0.75, 1.25, x, y, z, rotY));
  colliders.push(rotateAndOffsetBox(0, -length / 2 + 0.06, bedW - 0.15, 0.2, 0.75, 1.25, x, y, z, rotY));

  return { group, colliders };
}
