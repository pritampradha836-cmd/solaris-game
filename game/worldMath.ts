import { SectorId } from './types';

/**
 * Deterministic 3D Winding Canyon & Megastructure SDF in TypeScript.
 * Mirrors the exact mathematical corridor & wall sculpting in WORLD_FRAGMENT_SHADER
 * so collision detection, near-miss skims, and 3D entity spawning match the rendered pixels.
 */

export const getCanyonCenterX = (z: number, sectorIndex: number): number => {
  if (sectorIndex === 1) {
    // Cryo Vaults: crisper S-curves
    return Math.sin(z * 0.036) * 13.5 + Math.cos(z * 0.019) * 6.5;
  }
  if (sectorIndex === 2) {
    // Ember Caldera: dramatic sweeping volcanic chasm
    return Math.sin(z * 0.030) * 16.0 + Math.sin(z * 0.014 + 1.2) * 7.5;
  }
  // Helios Monoliths: majestic broad sweeping canyon
  return Math.sin(z * 0.028) * 14.0 + Math.cos(z * 0.015) * 6.0;
};

export const getCanyonCenterY = (z: number, sectorIndex: number): number => {
  if (sectorIndex === 1) {
    return Math.sin(z * 0.022) * 3.8 + 1.0;
  }
  if (sectorIndex === 2) {
    return Math.cos(z * 0.024) * 3.2 + 0.8;
  }
  return Math.sin(z * 0.020) * 3.2 + 0.5;
};

/** Direction tangent along +Z for orienting Hyper Rings perpendicular to canyon flow */
export const getCanyonYawAtZ = (z: number, sectorIndex: number): number => {
  const dz = 1.0;
  const dx = getCanyonCenterX(z + dz, sectorIndex) - getCanyonCenterX(z - dz, sectorIndex);
  return Math.atan2(dx, 2.0 * dz);
};

export const sectorIdToIndex = (id: SectorId): number => {
  if (id === 'cryo') return 1;
  if (id === 'caldera') return 2;
  return 0;
};

const mod = (x: number, y: number): number => ((x % y) + y) % y;

const sdBox = (
  px: number,
  py: number,
  pz: number,
  bx: number,
  by: number,
  bz: number
): number => {
  const qx = Math.abs(px) - bx;
  const qy = Math.abs(py) - by;
  const qz = Math.abs(pz) - bz;
  const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0));
  const inside = Math.min(Math.max(qx, Math.max(qy, qz)), 0);
  return out + inside;
};

/**
 * Evaluates signed distance to the procedural 3D terrain/megastructures.
 * Positive = open navigable air. <= 0 = inside solid rock/monolith.
 */
export const evaluateWorldSdf = (
  x: number,
  y: number,
  z: number,
  sectorIndex: number
): number => {
  const cx = getCanyonCenterX(z, sectorIndex);
  const cy = getCanyonCenterY(z, sectorIndex);

  const rx = x - cx;
  const ry = y - cy;

  // 1. Canyon floor with terraced stepping
  const floorNoise =
    Math.sin(x * 0.18) * Math.cos(z * 0.14) * 1.15 +
    Math.sin(x * 0.42 + z * 0.31) * 0.35;
  const floorHeight = cy - 7.8 + floorNoise;
  const dFloor = y - floorHeight;

  // 2. Stepped canyon walls left & right
  const baseHalfWidth = sectorIndex === 1 ? 13.8 : sectorIndex === 2 ? 15.2 : 16.0;
  const wallMod =
    Math.sin(z * 0.11) * 2.2 +
    Math.cos(y * 0.35 + z * 0.08) * 1.35 +
    Math.floor(Math.sin(z * 0.22) * 2.0) * 0.55;
  // Slightly wider as you climb higher
  const altitudeFlare = Math.max(0, ry + 4.0) * 0.24;
  const dWalls = baseHalfWidth + wallMod + altitudeFlare - Math.abs(rx);

  let d = Math.min(dFloor, dWalls);

  // 3. Vaulted Ice Ceiling in Cryo Vaults (open sky in Helios & Caldera)
  if (sectorIndex === 1) {
    const ceilNoise = Math.sin(x * 0.16 + z * 0.11) * 1.4;
    const dCeil = cy + 16.5 + ceilNoise - y;
    d = Math.min(d, dCeil);
  }

  // 4. Periodic Monumental Overhead Arches spanning the canyon
  const archSpacing = sectorIndex === 2 ? 56.0 : 48.0;
  const az = mod(z + archSpacing * 0.5, archSpacing) - archSpacing * 0.5;
  const archSpanX = baseHalfWidth + 1.5;
  const archTopY = 12.2;
  // Two side buttresses + high top beam (keeps the middle flight corridor totally clear)
  const dBeam = sdBox(rx, ry - archTopY, az, archSpanX, 1.85, 2.3);
  const dPillar = sdBox(Math.abs(rx) - (baseHalfWidth - 1.2), ry - 2.0, az, 2.1, 11.5, 2.5);
  const dArch = Math.min(dBeam, dPillar);
  d = Math.min(d, dArch);

  // 5. Occasional sculpted central monolith spires in wide sections (always offset off-center)
  const spireSpacing = sectorIndex === 2 ? 42.0 : 54.0;
  const spireIdx = Math.floor((z + spireSpacing * 0.5) / spireSpacing);
  // Keep starting runway completely clear of central spires
  if (z > 35.0) {
    const sz = mod(z + spireSpacing * 0.5, spireSpacing) - spireSpacing * 0.5;
    const sideSign = Math.sin(spireIdx * 12.9898) >= 0 ? 1 : -1;
    const spireOffsetX = sideSign * (5.6 + Math.abs(Math.sin(spireIdx * 4.13)) * 2.8);
    const spireRadius = sectorIndex === 2 ? 2.2 : 1.9;
    const spireHeight = 13.0 + Math.abs(Math.cos(spireIdx * 3.7)) * 6.0;
    const dSpire = sdBox(rx - spireOffsetX, ry + 2.0, sz, spireRadius, spireHeight, spireRadius);
    d = Math.min(d, dSpire);
  }

  return d;
};

/** Approximate surface normal using finite differences for smooth wall bounce deflection */
export const evaluateWorldNormal = (
  x: number,
  y: number,
  z: number,
  sectorIndex: number
): [number, number, number] => {
  const e = 0.15;
  const nx =
    evaluateWorldSdf(x + e, y, z, sectorIndex) -
    evaluateWorldSdf(x - e, y, z, sectorIndex);
  const ny =
    evaluateWorldSdf(x, y + e, z, sectorIndex) -
    evaluateWorldSdf(x, y - e, z, sectorIndex);
  const nz =
    evaluateWorldSdf(x, y, z + e, sectorIndex) -
    evaluateWorldSdf(x, y, z - e, sectorIndex);
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
};
