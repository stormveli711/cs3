import * as THREE from 'three';
import { CombatantState, TeamId } from '../types/game';
import { BoxCollider } from './maps';
import { WEAPONS } from './weapons';

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecChestA = new THREE.Vector3();
const _vecChestB = new THREE.Vector3();
const _ray = new THREE.Ray();
const _testBox = new THREE.Box3();
const _hitPoint = new THREE.Vector3();
const _probePt = new THREE.Vector3();

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

export interface BotController {
  id: string;
  state: CombatantState;
  mesh: THREE.Group;
  targetId: string | null;
  targetPos: THREE.Vector3 | null;
  waypointIndex: number;
  laneIndex?: number;
  laneStep?: number;
  laneDir?: 1 | -1;
  role?: 'escort' | 'assault';
  escortSide?: number;
  strafeDir: number;
  strafeTimer: number;
  burstTimer: number;
  burstShotsRemaining: number;
  burstCooldown: number;
  reactionTimer: number;
  seenEnemy: boolean;
  velocity: THREE.Vector3;
  walkPhase: number;
  idleTime: number;
  pauseTimer?: number;
  nextPauseIn?: number;
  alertTimer?: number;
  alertPos?: THREE.Vector3;
  burstShotIndex?: number;
  stuckTimer?: number;
  lastCheckPos?: THREE.Vector3;
  lastCheckTime?: number;
}

export function createBotState(
  id: string,
  name: string,
  team: TeamId,
  spawnPos: [number, number, number],
): CombatantState {
  const defaultPistol = WEAPONS.glock;
  return {
    id,
    name,
    team,
    isBot: true,
    isLocalPlayer: false,
    health: 100,
    maxHealth: 100,
    armor: 100,
    money: 800,
    kills: 0,
    deaths: 0,
    assists: 0,
    score: 0,
    ping: Math.floor(15 + Math.random() * 25),
    isAlive: true,
    position: [spawnPos[0], spawnPos[1], spawnPos[2]],
    rotationY: team === 'blue' ? Math.PI : 0,
    pitch: 0,
    activeSlot: 'secondary',
    inventory: {
      primary: null,
      secondary: defaultPistol,
      knife: true,
      grenades: { he: 0, smoke: 0, flash: 0, molotov: 0 },
      armor: 100,
      hasHelmet: false,
    },
    currentAmmo: {
      primary: 0,
      primaryReserve: 0,
      secondary: defaultPistol.magazineSize,
      secondaryReserve: defaultPistol.maxAmmo,
    },
    isReloading: false,
    reloadTimer: 0,
    isShooting: false,
    isAiming: false,
  };
}

export function botBuyDecision(bot: CombatantState) {
  // Buy logic at start of round - realistic varied loadouts
  if (bot.money >= 2800) {
    const buyScar = Math.random() < 0.28;
    const rifle = buyScar ? WEAPONS.scar : (bot.team === 'blue' ? WEAPONS.m4a1 : WEAPONS.ak47);
    bot.inventory.primary = rifle;
    bot.currentAmmo.primary = rifle.magazineSize;
    bot.currentAmmo.primaryReserve = rifle.maxAmmo;
    bot.activeSlot = 'primary';
    bot.money -= rifle.price;
    bot.inventory.hasHelmet = true;
    bot.inventory.armor = 100;
  } else if (bot.money >= 1800) {
    const smg = WEAPONS.mp5;
    bot.inventory.primary = smg;
    bot.currentAmmo.primary = smg.magazineSize;
    bot.currentAmmo.primaryReserve = smg.maxAmmo;
    bot.activeSlot = 'primary';
    bot.money -= smg.price;
    bot.inventory.armor = 100;
  } else if (bot.money >= 700 && !bot.inventory.primary) {
    bot.inventory.secondary = WEAPONS.deagle;
    bot.currentAmmo.secondary = WEAPONS.deagle.magazineSize;
    bot.currentAmmo.secondaryReserve = WEAPONS.deagle.maxAmmo;
    bot.activeSlot = 'secondary';
    bot.money -= 700;
  }
}

// Strict Line-of-Sight check: blocks vision through walls, containers, and solid cover
export function hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3, colliders: BoxCollider[]): boolean {
  const dir = _hitPoint.copy(to).sub(from);
  const dist = dir.length();
  if (dist < 0.05) return true;
  dir.divideScalar(dist);
  _ray.set(from, dir);

  for (const c of colliders) {
    if (c.isLadder) continue;
    if (c.maxY <= 0.45) continue;

    _testBox.min.set(c.minX, c.minY, c.minZ);
    _testBox.max.set(c.maxX, c.maxY, c.maxZ);

    if (_testBox.containsPoint(from) || _testBox.containsPoint(to)) {
      return false;
    }

    if (_ray.intersectBox(_testBox, _probePt)) {
      const hitDist = _probePt.distanceTo(from);
      if (hitDist < dist - 0.15) {
        return false;
      }
    }
  }
  return true;
}

function isBotPointBlocked(x: number, z: number, footY: number, colliders: BoxCollider[]): boolean {
  const radius = 0.44;
  for (const c of colliders) {
    if (c.isLadder) continue;
    if (c.maxY <= footY + 0.45 || c.minY >= footY + 1.7) continue;
    if (
      x + radius > c.minX &&
      x - radius < c.maxX &&
      z + radius > c.minZ &&
      z - radius < c.maxZ
    ) {
      return true;
    }
  }
  return false;
}

// Prevent bots from walking inside walls, buildings, or vehicles
function moveBotWithCollision(
  bot: BotController,
  dx: number,
  dz: number,
  colliders: BoxCollider[],
): boolean {
  const radius = 0.44;
  const footY = bot.state.position[1];
  let blocked = false;

  // Resolve X axis
  let nextX = bot.state.position[0] + dx;
  const curZ = bot.state.position[2];
  for (const c of colliders) {
    if (c.isLadder) continue;
    if (c.maxY <= footY + 0.45 || c.minY >= footY + 1.7) continue;

    if (
      nextX + radius > c.minX &&
      nextX - radius < c.maxX &&
      curZ + radius > c.minZ &&
      curZ - radius < c.maxZ
    ) {
      if (dx > 0) nextX = c.minX - radius - 0.01;
      else if (dx < 0) nextX = c.maxX + radius + 0.01;
      blocked = true;
    }
  }
  bot.state.position[0] = nextX;

  // Resolve Z axis
  let nextZ = curZ + dz;
  for (const c of colliders) {
    if (c.isLadder) continue;
    if (c.maxY <= footY + 0.45 || c.minY >= footY + 1.7) continue;

    if (
      bot.state.position[0] + radius > c.minX &&
      bot.state.position[0] - radius < c.maxX &&
      nextZ + radius > c.minZ &&
      nextZ - radius < c.maxZ
    ) {
      if (dz > 0) nextZ = c.minZ - radius - 0.01;
      else if (dz < 0) nextZ = c.maxZ + radius + 0.01;
      blocked = true;
    }
  }
  bot.state.position[2] = nextZ;

  return blocked;
}

// Smoothly steer bot toward (targetX, targetZ) with whisker feelers around crates/vehicles
function steerBotToward(
  bot: BotController,
  targetX: number,
  targetZ: number,
  speed: number,
  delta: number,
  colliders: BoxCollider[],
  allCombatants: CombatantState[],
): boolean {
  const dx = targetX - bot.state.position[0];
  const dz = targetZ - bot.state.position[2];
  const desiredAngle = Math.atan2(dx, dz);

  // Subtle personal-space separation from nearby teammates so squadmates spread out naturally
  let sepX = 0;
  let sepZ = 0;
  for (const other of allCombatants) {
    if (!other.isAlive || other.id === bot.id) continue;
    const odx = bot.state.position[0] - other.position[0];
    const odz = bot.state.position[2] - other.position[2];
    const dSq = odx * odx + odz * odz;
    if (dSq > 0.001 && dSq < 2.25) {
      const d = Math.sqrt(dSq);
      const push = (1.5 - d) * 1.4;
      sepX += (odx / d) * push;
      sepZ += (odz / d) * push;
    }
  }

  let moveAngle = desiredAngle;
  const footY = bot.state.position[1];
  const lookAhead = 1.25;
  const probeX = bot.state.position[0] + Math.sin(moveAngle) * lookAhead;
  const probeZ = bot.state.position[2] + Math.cos(moveAngle) * lookAhead;

  if (isBotPointBlocked(probeX, probeZ, footY, colliders)) {
    // Test left & right angled feelers to glide cleanly around vehicles/corners
    const candidateOffsets = [0.65, -0.65, 1.15, -1.15, 1.65, -1.65];
    for (const off of candidateOffsets) {
      const testAng = desiredAngle + off;
      const tx = bot.state.position[0] + Math.sin(testAng) * lookAhead;
      const tz = bot.state.position[2] + Math.cos(testAng) * lookAhead;
      if (!isBotPointBlocked(tx, tz, footY, colliders)) {
        moveAngle = testAng;
        break;
      }
    }
  }

  bot.state.rotationY = dampAngle(bot.state.rotationY, moveAngle, 7.5, delta);

  const stepX = (Math.sin(moveAngle) * speed + sepX) * delta;
  const stepZ = (Math.cos(moveAngle) * speed + sepZ) * delta;
  return moveBotWithCollision(bot, stepX, stepZ, colliders);
}

export function updateBotAI(
  bot: BotController,
  delta: number,
  allCombatants: CombatantState[],
  waypoints: [number, number, number][],
  colliders: BoxCollider[],
  roundPhase: 'buy' | 'live' | 'round_end' | 'match_end',
  onBotShoot: (
    bot: BotController,
    targetState: CombatantState,
    isHeadshot: boolean,
    didHit: boolean,
  ) => void,
  lanes?: [number, number, number][][],
  localPlayer?: CombatantState,
) {
  if (!bot.state.isAlive) return;

  // During Buy / Round End phase: bots prep weapons & check angles at spawn
  if (roundPhase !== 'live') {
    bot.velocity.set(0, 0, 0);
    bot.state.isCrouching = false;
    bot.seenEnemy = false;
    bot.mesh.position.set(bot.state.position[0], bot.state.position[1], bot.state.position[2]);
    const lookSway = Math.sin(performance.now() * 0.0014 + bot.waypointIndex * 1.7) * 0.22;
    bot.mesh.rotation.y = bot.state.rotationY + lookSway;
    return;
  }

  if (bot.alertTimer && bot.alertTimer > 0) {
    bot.alertTimer = Math.max(0, bot.alertTimer - delta);
  }

  const botEyeY = bot.state.isCrouching ? 1.05 : 1.48;
  const currentPos = _vecA.set(bot.state.position[0], bot.state.position[1] + botEyeY, bot.state.position[2]);
  _vecChestA.set(bot.state.position[0], bot.state.position[1] + 0.95, bot.state.position[2]);

  const lookDirX = Math.sin(bot.state.rotationY);
  const lookDirZ = Math.cos(bot.state.rotationY);

  // 1. Human Perception: ~150-deg forward vision cone up to 68m, or 13.5m close footstep/audio awareness
  let closestEnemy: CombatantState | null = null;
  let closestDist = 68;
  let nearestLiveEnemyAnyVis: CombatantState | null = null;
  let nearestAnyDist = Infinity;
  let liveEnemyCount = 0;

  for (const enemy of allCombatants) {
    if (!enemy.isAlive || enemy.team === bot.state.team) continue;
    liveEnemyCount++;

    const enemyEyeY = enemy.isCrouching ? 1.05 : 1.48;
    _vecB.set(enemy.position[0], enemy.position[1] + enemyEyeY, enemy.position[2]);
    _vecChestB.set(enemy.position[0], enemy.position[1] + 0.95, enemy.position[2]);

    const dist = currentPos.distanceTo(_vecB);
    if (dist < nearestAnyDist) {
      nearestAnyDist = dist;
      nearestLiveEnemyAnyVis = enemy;
    }

    if (dist >= closestDist) continue;

    const toEx = (enemy.position[0] - bot.state.position[0]) / Math.max(0.01, dist);
    const toEz = (enemy.position[2] - bot.state.position[2]) / Math.max(0.01, dist);
    const fovDot = lookDirX * toEx + lookDirZ * toEz;
    const isAlerted = (bot.alertTimer ?? 0) > 0;
    const inVisionOrHearing = fovDot > 0.22 || dist < 13.5 || (isAlerted && dist < 44);
    if (!inVisionOrHearing) continue;

    const canSeeHead = hasLineOfSight(currentPos, _vecB, colliders);
    const canSeeChest = canSeeHead || hasLineOfSight(currentPos, _vecChestB, colliders);
    if (canSeeChest) {
      closestDist = dist;
      closestEnemy = enemy;
    }
  }

  // 2. State behavior: Engage Enemy vs Coordinated Lane Push / Escort
  if (closestEnemy) {
    if (!bot.seenEnemy || bot.targetId !== closestEnemy.id) {
      bot.seenEnemy = true;
      bot.targetId = closestEnemy.id;
      bot.reactionTimer = 0.28 + Math.random() * 0.34; // 280-620ms snappy tactical reaction
      bot.burstShotIndex = 0;
    }

    if (!bot.targetPos) bot.targetPos = new THREE.Vector3();
    bot.targetPos.set(closestEnemy.position[0], closestEnemy.position[1] + 1.2, closestEnemy.position[2]);

    const dx = closestEnemy.position[0] - bot.state.position[0];
    const dz = closestEnemy.position[2] - bot.state.position[2];
    const targetAngle = Math.atan2(dx, dz);

    // Smooth shortest-arc human turn rate
    bot.state.rotationY = dampAngle(bot.state.rotationY, targetAngle, 6.2, delta);

    // Natural combat strafing & cover peeking
    bot.strafeTimer -= delta;
    if (bot.strafeTimer <= 0) {
      const roll = Math.random();
      bot.strafeDir = roll < 0.18 ? 0 : (roll < 0.59 ? 1 : -1) * (0.65 + Math.random() * 0.45);
      bot.strafeTimer = 0.9 + Math.random() * 1.1;
    }

    const strafeSpeed = 1.65 * bot.strafeDir;
    const perpAngle = bot.state.rotationY + Math.PI / 2;
    const moveX = Math.sin(perpAngle) * strafeSpeed * delta;
    const moveZ = Math.cos(perpAngle) * strafeSpeed * delta;

    let forwardSpeed = 0;
    if (closestDist > 24) forwardSpeed = 2.0;
    else if (closestDist < 7.5) forwardSpeed = -1.4;

    const fwdX = Math.sin(bot.state.rotationY) * forwardSpeed * delta;
    const fwdZ = Math.cos(bot.state.rotationY) * forwardSpeed * delta;

    const hitWall = moveBotWithCollision(bot, moveX + fwdX, moveZ + fwdZ, colliders);
    if (hitWall) {
      bot.strafeDir *= -1;
    }

    bot.state.isCrouching = closestDist > 12 && closestDist < 36 && bot.burstShotsRemaining > 0 && (bot.waypointIndex % 3 === 0);

    if (bot.reactionTimer > 0) {
      bot.reactionTimer -= delta;
    } else {
      const activeWeapon = bot.state.activeSlot === 'primary' && bot.state.inventory.primary
        ? bot.state.inventory.primary
        : bot.state.inventory.secondary;

      const ammoSlot = bot.state.activeSlot === 'primary' ? 'primary' : 'secondary';
      const ammoCount = bot.state.currentAmmo[ammoSlot];

      if (ammoCount <= 0 && !bot.state.isReloading) {
        bot.state.isReloading = true;
        bot.state.reloadTimer = activeWeapon.reloadTime;
      }

      if (bot.state.isReloading) {
        bot.state.reloadTimer -= delta;
        if (bot.state.reloadTimer <= 0) {
          bot.state.isReloading = false;
          bot.state.currentAmmo[ammoSlot] = activeWeapon.magazineSize;
        }
      } else {
        bot.burstCooldown -= delta;
        if (bot.burstCooldown <= 0) {
          bot.burstTimer -= delta;
          if (bot.burstTimer <= 0) {
            bot.state.currentAmmo[ammoSlot] = Math.max(0, ammoCount - 1);
            bot.burstTimer = Math.max(0.14, (1 / activeWeapon.fireRate) * 1.55);
            bot.burstShotsRemaining--;
            const shotIdx = bot.burstShotIndex ?? 0;
            bot.burstShotIndex = shotIdx + 1;

            const baseAcc = activeWeapon.id === 'awp' ? 0.34 : 0.27;
            const distFactor = Math.max(0.35, 1 - Math.max(0, closestDist - 12) / 52);
            const sprayFactor = shotIdx === 0 ? 1.0 : 0.76;
            const crouchTargetFactor = closestEnemy.isCrouching ? 0.82 : 1.0;
            const hitChance = baseAcc * distFactor * sprayFactor * crouchTargetFactor;

            const didHit = Math.random() < hitChance;
            const isHeadshot = didHit && shotIdx === 0 && Math.random() < 0.08;
            onBotShoot(bot, closestEnemy, isHeadshot, didHit);

            if (bot.burstShotsRemaining <= 0) {
              bot.burstCooldown = activeWeapon.isAutomatic
                ? 0.65 + Math.random() * 0.55
                : 0.60 + Math.random() * 0.45;
              bot.burstShotsRemaining = activeWeapon.isAutomatic
                ? 2 + Math.floor(Math.random() * 4)
                : 1;
              bot.burstShotIndex = 0;
            }
          }
        }
      }
    }
  } else {
    bot.seenEnemy = false;
    bot.targetId = null;
    bot.state.isCrouching = false;

    // If alerted by nearby gunfire or taking damage, scan toward threat briefly
    if ((bot.alertTimer ?? 0) > 1.8 && bot.alertPos) {
      const adx = bot.alertPos.x - bot.state.position[0];
      const adz = bot.alertPos.z - bot.state.position[2];
      const alertAngle = Math.atan2(adx, adz);
      bot.state.rotationY = dampAngle(bot.state.rotationY, alertAngle, 5.5, delta);
    }

    // Track anti-stuck displacement check every 0.9s
    if (!bot.lastCheckPos) {
      bot.lastCheckPos = new THREE.Vector3(bot.state.position[0], 0, bot.state.position[2]);
      bot.stuckTimer = 0;
    }

    // Brief corner check pauses (less frequent so squads keep pressure on)
    if (bot.nextPauseIn === undefined) bot.nextPauseIn = 5.5 + Math.random() * 5.0;
    if (bot.pauseTimer && bot.pauseTimer > 0) {
      bot.pauseTimer -= delta;
      const scanSweep = Math.sin(performance.now() * 0.003 + bot.waypointIndex) * 0.45 * delta;
      bot.state.rotationY += scanSweep;
    } else {
      bot.nextPauseIn -= delta;
      if (bot.nextPauseIn <= 0) {
        bot.pauseTimer = 0.4 + Math.random() * 0.55;
        bot.nextPauseIn = 6.5 + Math.random() * 6.0;
      } else {
        let targetX: number | null = null;
        let targetZ: number | null = null;
        let moveSpeed = 4.2;

        // Priority A: Escort teammates follow & support the live player's flank
        const shouldEscortPlayer =
          bot.role === 'escort' &&
          localPlayer &&
          localPlayer.isAlive &&
          localPlayer.team === bot.state.team &&
          liveEnemyCount > 2;

        if (shouldEscortPlayer && localPlayer) {
          const pHeading = localPlayer.rotationY + Math.PI; // forward heading of player
          const sideSign = bot.escortSide ?? 1;
          const desiredX =
            localPlayer.position[0] +
            Math.sin(pHeading) * 4.5 +
            Math.cos(pHeading) * (sideSign * 4.2);
          const desiredZ =
            localPlayer.position[2] +
            Math.cos(pHeading) * 4.5 -
            Math.sin(pHeading) * (sideSign * 4.2);
          const distToEscortSpot = Math.hypot(desiredX - bot.state.position[0], desiredZ - bot.state.position[2]);
          if (distToEscortSpot > 2.2) {
            targetX = desiredX;
            targetZ = desiredZ;
            moveSpeed = distToEscortSpot > 10 ? 5.1 : 4.2;
          } else {
            // Mirror player watch direction while holding flank
            bot.state.rotationY = dampAngle(bot.state.rotationY, pHeading, 4.5, delta);
          }
        }

        // Priority B: Navigate connected, obstacle-free tactical lanes
        if (targetX === null && lanes && lanes.length > 0) {
          if (bot.laneIndex === undefined) {
            bot.laneIndex = bot.waypointIndex % lanes.length;
          }
          const lane = lanes[bot.laneIndex % lanes.length];
          if (lane && lane.length > 0) {
            if (bot.laneDir === undefined) {
              bot.laneDir = bot.state.team === 'blue' ? 1 : -1;
            }
            if (bot.laneStep === undefined) {
              bot.laneStep = bot.laneDir === 1 ? 0 : lane.length - 1;
            }

            const wp = lane[bot.laneStep];
            const distToWp = Math.hypot(wp[0] - bot.state.position[0], wp[2] - bot.state.position[2]);
            if (distToWp < 3.2) {
              const nextStep = bot.laneStep + bot.laneDir;
              if (nextStep >= 0 && nextStep < lane.length) {
                bot.laneStep = nextStep;
              } else {
                // Reached end of lane: pick a neighboring lane (or sweep toward last survivors!)
                if (nearestLiveEnemyAnyVis && liveEnemyCount <= 3) {
                  // Hunt remaining enemy's lane!
                  let bestLane = 0;
                  let bestStep = 0;
                  let bestDist = Infinity;
                  lanes.forEach((l, li) => {
                    l.forEach((pt, si) => {
                      const d = Math.hypot(
                        pt[0] - nearestLiveEnemyAnyVis!.position[0],
                        pt[2] - nearestLiveEnemyAnyVis!.position[2],
                      );
                      if (d < bestDist) {
                        bestDist = d;
                        bestLane = li;
                        bestStep = si;
                      }
                    });
                  });
                  bot.laneIndex = bestLane;
                  bot.laneDir = bestStep >= Math.floor(lanes[bestLane].length / 2) ? -1 : 1;
                  bot.laneStep = bot.laneDir === 1 ? 0 : lanes[bestLane].length - 1;
                } else {
                  bot.laneIndex = (bot.laneIndex + 1) % lanes.length;
                  bot.laneDir = bot.laneDir === 1 ? -1 : 1;
                  const nextLane = lanes[bot.laneIndex];
                  bot.laneStep = bot.laneDir === 1 ? 0 : nextLane.length - 1;
                }
              }
            }
            const activeWp = lanes[bot.laneIndex % lanes.length][bot.laneStep];
            targetX = activeWp[0];
            targetZ = activeWp[2];
          }
        } else if (targetX === null && waypoints.length > 0) {
          const wp = waypoints[bot.waypointIndex % waypoints.length];
          const distToWp = Math.hypot(wp[0] - bot.state.position[0], wp[2] - bot.state.position[2]);
          if (distToWp < 3.2) {
            bot.waypointIndex = (bot.waypointIndex + 1) % waypoints.length;
          }
          const nextWp = waypoints[bot.waypointIndex % waypoints.length];
          targetX = nextWp[0];
          targetZ = nextWp[2];
        }

        if (targetX !== null && targetZ !== null) {
          const hitObstacle = steerBotToward(bot, targetX, targetZ, moveSpeed, delta, colliders, allCombatants);

          // Anti-stuck safeguard: if obstructed for > 0.85s, switch to closest reachable lane step
          bot.stuckTimer = (bot.stuckTimer ?? 0) + delta;
          if (bot.stuckTimer >= 0.85) {
            const movedDist = Math.hypot(
              bot.state.position[0] - bot.lastCheckPos.x,
              bot.state.position[2] - bot.lastCheckPos.z,
            );
            bot.lastCheckPos.set(bot.state.position[0], 0, bot.state.position[2]);
            bot.stuckTimer = 0;

            if (movedDist < 0.45 || hitObstacle) {
              if (lanes && lanes.length > 0) {
                bot.laneIndex = ((bot.laneIndex ?? 0) + 1) % lanes.length;
                const altLane = lanes[bot.laneIndex];
                // Jump to closest node in the new lane
                let closestSi = 0;
                let minD = Infinity;
                altLane.forEach((pt, si) => {
                  const d = Math.hypot(pt[0] - bot.state.position[0], pt[2] - bot.state.position[2]);
                  if (d < minD) {
                    minD = d;
                    closestSi = si;
                  }
                });
                bot.laneStep = closestSi;
              } else if (waypoints.length > 0) {
                bot.waypointIndex = (bot.waypointIndex + 1) % waypoints.length;
              }
            }
          }
        }
      }
    }
  }

  // Sync mesh transform and compute velocity for biomechanics
  const prevX = bot.mesh.position.x;
  const prevZ = bot.mesh.position.z;
  bot.mesh.position.set(bot.state.position[0], bot.state.position[1], bot.state.position[2]);
  bot.mesh.rotation.y = bot.state.rotationY;

  if (delta > 0.0001) {
    bot.velocity.set(
      (bot.state.position[0] - prevX) / delta,
      0,
      (bot.state.position[2] - prevZ) / delta,
    );
  }
}
