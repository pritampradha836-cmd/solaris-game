export type SectorId = 'helios' | 'cryo' | 'caldera';

export type GameMode = 'arcade' | 'timetrial' | 'freeflight';

export type ViewMode = 'chase' | 'cockpit';

export type ScreenState = 'title' | 'playing' | 'paused' | 'hangar' | 'gameover';

export type GraphicsPreset = 'ultra' | 'high' | 'performance';

export type EntityKind =
  | 'core'
  | 'ring'
  | 'shield'
  | 'magnet'
  | 'chrono'
  | 'repair'
  | 'mine'
  | 'drone'
  | 'boss';

export const ENTITY_TYPE_ID: Record<EntityKind, number> = {
  core: 1,
  ring: 2,
  shield: 3,
  magnet: 4,
  chrono: 5,
  repair: 6,
  mine: 7,
  drone: 8,
  boss: 9,
};

export interface WorldEntity {
  id: number;
  kind: EntityKind;
  pos: [number, number, number];
  radius: number;
  phase: number;
  yaw: number;
  active: boolean;
  hp: number;
  maxHp: number;
  baseX: number;
  baseY: number;
  driftAmp: number;
  driftFreq: number;
  fireTimer?: number;
}

export interface Projectile {
  id: number;
  pos: [number, number, number];
  vel: [number, number, number];
  life: number;
  active: boolean;
  isMissile: boolean;
  targetEntityId?: number;
}

export interface Explosion3D {
  id: number;
  pos: [number, number, number];
  age: number;
  maxAge: number;
  maxRadius: number;
  /** 0 = fiery amber-orange, 1 = cyan plasma, 2 = crimson boss blast */
  style: number;
}

export interface CameraState {
  position: [number, number, number];
  /** [pitch, yaw] in radians */
  rotation: [number, number];
  roll: number;
  fov: number;
}

export type ShipChassisId = 'valkyrie' | 'bastion' | 'zephyr' | 'sovereign';

export type ShipLiveryId = 'titanium' | 'solar' | 'cobalt' | 'crimson';

export interface ShipChassisDef {
  id: ShipChassisId;
  name: string;
  role: string;
  description: string;
  cost: number;
  shaderStyle: number;
  stats: {
    speed: number;
    handling: number;
    shield: number;
    magnet: number;
  };
  modifiers: {
    speedMult: number;
    handlingMult: number;
    maxShieldBonus: number;
    maxHullBonus: number;
    magnetRadiusBonus: number;
    overdriveGainMult: number;
  };
}

export interface ShipLiveryDef {
  id: ShipLiveryId;
  name: string;
  primaryHex: string;
  accentHex: string;
  primaryRgb: [number, number, number];
  secondaryRgb: [number, number, number];
  accentRgb: [number, number, number];
}

export interface UpgradeState {
  thrusters: number;
  shields: number;
  cannon: number;
  magnet: number;
}

export type UpgradeKey = keyof UpgradeState;

export interface UpgradeDef {
  key: UpgradeKey;
  name: string;
  summary: string;
  effectPerLevel: string;
  costs: [number, number, number, number];
}

export interface SectorDef {
  id: SectorId;
  index: number;
  name: string;
  subtitle: string;
  difficulty: 'Standard' | 'Elevated' | 'Extreme';
  description: string;
  image: string;
  accentHex: string;
  defaultSunElevation: number;
  defaultFogDensity: number;
  mineDensity: number;
  speedScale: number;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  rewardCredits: number;
}

export interface PilotStats {
  totalRuns: number;
  totalDistance: number;
  totalCores: number;
  totalRings: number;
  totalMinesDestroyed: number;
  totalNearMisses: number;
  bestCombo: number;
}

export interface PilotSaveData {
  credits: number;
  unlockedChassis: ShipChassisId[];
  equippedChassis: ShipChassisId;
  equippedLivery: ShipLiveryId;
  upgrades: UpgradeState;
  highScores: Record<string, number>;
  stats: PilotStats;
  unlockedAchievements: string[];
}

export interface FloatingCallout {
  id: number;
  text: string;
  subtext?: string;
  tone: 'amber' | 'cyan' | 'emerald' | 'crimson' | 'violet';
  createdAt: number;
}

export interface RunTelemetry {
  score: number;
  combo: number;
  comboTimer: number;
  speedKmh: number;
  altitudeM: number;
  distanceM: number;
  hull: number;
  maxHull: number;
  shield: number;
  maxShield: number;
  boost: number;
  overdrive: number;
  missiles: number;
  maxMissiles: number;
  missileRecharge: number; // 0..1
  barrelRollCooldown: number; // 0..1 ready at 0
  timeLeft: number;
  elapsedTime: number;
  coresCollected: number;
  ringsPassed: number;
  minesDestroyed: number;
  dronesDestroyed: number;
  bossesDestroyed: number;
  nearMissCount: number;
  magnetTime: number;
  chronoTime: number;
  surgeTime: number;
  proximity: 'none' | 'near' | 'critical';
  isBoosting: boolean;
  lockedTargetId: number | null;
  lockedTargetKind: EntityKind | null;
  activeBoss: { name: string; hp: number; maxHp: number } | null;
}

export interface RunSummary {
  sectorId: SectorId;
  mode: GameMode;
  score: number;
  isNewBest: boolean;
  previousBest: number;
  distanceM: number;
  coresCollected: number;
  ringsPassed: number;
  minesDestroyed: number;
  dronesDestroyed: number;
  bossesDestroyed: number;
  nearMissCount: number;
  bestCombo: number;
  creditsEarned: number;
  newlyUnlockedAchievements: AchievementDef[];
  reason: 'destroyed' | 'timeup' | 'ended';
}

export interface RenderSettings {
  graphicsPreset: GraphicsPreset;
  resolutionScale: number;
  bloomIntensity: number; // 0..1.5
  volumetricRays: boolean;
  chromaticAberration: boolean;
  fov: number;
  sunElevation: number;
  fogDensity: number;
  showFps: boolean;
  autoCruise: boolean;
  invertPitch: boolean;
  mouseSteer: boolean;
  sensitivity: number;
  soundEnabled: boolean;
  masterVolume: number;
}

export interface LiveRenderState {
  camera: CameraState;
  velocity: [number, number, number];
  angularVelocity: [number, number];
  entities: WorldEntity[];
  projectiles: Projectile[];
  explosions: Explosion3D[];
  empOrigin: [number, number, number];
  empRadius: number;
  empStrength: number;
  thrustLevel: number;
  boostLevel: number;
  brakeLevel: number;
  barrelRollAngle: number; // 0..2PI during dodge roll
  cameraShake: number; // 0..1 trauma
  shieldFlash: number;
  damageFlash: number;
  muzzleFlash: number;
  chronoFactor: number;
  magnetActive: boolean;
  lockedTargetId: number | null;
  fps: number;
  frameTimeMs: number;
}
