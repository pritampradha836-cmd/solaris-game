import { useCallback, useEffect, useRef, useState } from 'react';
import { SolarisAudioEngine } from './audioEngine';
import {
  ACHIEVEMENTS,
  getChassisById,
  getSectorById,
  UPGRADES,
} from './data';
import {
  getHighScoreKey,
  getUpgradeLevel,
  loadPilotSave,
  loadRenderSettings,
  persistPilotSave,
  persistRenderSettings,
} from './storage';
import {
  AchievementDef,
  EntityKind,
  FloatingCallout,
  GameMode,
  GraphicsPreset,
  LiveRenderState,
  PilotSaveData,
  RenderSettings,
  RunSummary,
  RunTelemetry,
  ScreenState,
  SectorId,
  ShipChassisId,
  ShipLiveryId,
  UpgradeKey,
  ViewMode,
} from './types';
import {
  evaluateWorldNormal,
  evaluateWorldSdf,
  getCanyonCenterX,
  getCanyonCenterY,
  getCanyonYawAtZ,
  sectorIdToIndex,
} from './worldMath';

const TIME_TRIAL_START_SECONDS = 60;
const BASE_HULL = 100;
const BASE_SHIELD = 100;
const MAX_MISSILES = 4;

const BOSS_NAMES: Record<SectorId, string> = {
  helios: 'HELIOS ARCHON CORE',
  cryo: 'CRYO LEVIATHAN WARDEN',
  caldera: 'OBSIDIAN CALDERA DREADNOUGHT',
};

const createInitialTelemetry = (
  maxHull: number,
  maxShield: number,
  mode: GameMode
): RunTelemetry => ({
  score: 0,
  combo: 1,
  comboTimer: 0,
  speedKmh: 0,
  altitudeM: 0,
  distanceM: 0,
  hull: maxHull,
  maxHull,
  shield: maxShield,
  maxShield,
  boost: 100,
  overdrive: 45,
  missiles: MAX_MISSILES,
  maxMissiles: MAX_MISSILES,
  missileRecharge: 0,
  barrelRollCooldown: 0,
  timeLeft: mode === 'timetrial' ? TIME_TRIAL_START_SECONDS : 0,
  elapsedTime: 0,
  coresCollected: 0,
  ringsPassed: 0,
  minesDestroyed: 0,
  dronesDestroyed: 0,
  bossesDestroyed: 0,
  nearMissCount: 0,
  magnetTime: 0,
  chronoTime: 0,
  surgeTime: 0,
  proximity: 'none',
  isBoosting: false,
  lockedTargetId: null,
  lockedTargetKind: null,
  activeBoss: null,
});

export function useSolarisGame() {
  const [screen, setScreen] = useState<ScreenState>('title');
  const [sectorId, setSectorId] = useState<SectorId>('helios');
  const [mode, setMode] = useState<GameMode>('arcade');
  const [viewMode, setViewMode] = useState<ViewMode>('chase');
  const [photoMode, setPhotoMode] = useState(false);
  const [saveData, setSaveData] = useState<PilotSaveData>(() => loadPilotSave());
  const [settings, setSettings] = useState<RenderSettings>(() => loadRenderSettings());
  const [callouts, setCallouts] = useState<FloatingCallout[]>([]);
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);

  const initialChassis = getChassisById(saveData.equippedChassis);
  const initialMaxHull = BASE_HULL + initialChassis.modifiers.maxHullBonus;
  const initialMaxShield =
    BASE_SHIELD +
    initialChassis.modifiers.maxShieldBonus +
    getUpgradeLevel(saveData, 'shields') * 20;

  const [telemetry, setTelemetry] = useState<RunTelemetry>(() =>
    createInitialTelemetry(initialMaxHull, initialMaxShield, 'arcade')
  );

  const screenRef = useRef(screen);
  screenRef.current = screen;
  const sectorRef = useRef(sectorId);
  sectorRef.current = sectorId;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const photoModeRef = useRef(photoMode);
  photoModeRef.current = photoMode;
  const saveRef = useRef(saveData);
  saveRef.current = saveData;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const audioRef = useRef<SolarisAudioEngine | null>(null);
  if (!audioRef.current) {
    audioRef.current = new SolarisAudioEngine();
  }

  const keysRef = useRef<Set<string>>(new Set());
  const mouseSteerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const virtualInputRef = useRef<{
    pitch: number;
    yaw: number;
    boost: boolean;
    fire: boolean;
  }>({ pitch: 0, yaw: 0, boost: false, fire: false });

  const liveStateRef = useRef<LiveRenderState>({
    camera: {
      position: [getCanyonCenterX(0, 0), getCanyonCenterY(0, 0) + 1.5, 0],
      rotation: [0.02, getCanyonYawAtZ(0, 0)],
      roll: 0,
      fov: settings.fov,
    },
    velocity: [0, 0, 22],
    angularVelocity: [0, 0],
    entities: [],
    projectiles: [],
    explosions: [],
    empOrigin: [0, 0, 0],
    empRadius: 0,
    empStrength: 0,
    thrustLevel: 0.65,
    boostLevel: 0,
    brakeLevel: 0,
    barrelRollAngle: 0,
    cameraShake: 0,
    shieldFlash: 0,
    damageFlash: 0,
    muzzleFlash: 0,
    chronoFactor: 0,
    magnetActive: false,
    lockedTargetId: null,
    fps: 60,
    frameTimeMs: 16.6,
  });

  const simRef = useRef({
    telemetry: createInitialTelemetry(initialMaxHull, initialMaxShield, 'arcade'),
    nextEntityId: 1,
    nextProjId: 1,
    nextExplosionId: 1,
    nextCalloutId: 1,
    spawnCursorZ: 28,
    nextBossDistance: 680,
    waveCount: 0,
    fireCooldown: 0,
    missileCooldown: 0,
    collisionCooldown: 0,
    nearMissCooldown: 0,
    shieldRegenDelay: 0,
    barrelRollTime: 0, // >0 while spinning
    barrelRollDir: 1,
    barrelRollCd: 0,
    lastTapKey: '',
    lastTapAt: 0,
    bestComboThisRun: 1,
    startZ: 0,
    uiSyncAccum: 0,
    prevLockedId: null as number | null,
  });

  const pushCallout = useCallback(
    (text: string, tone: FloatingCallout['tone'], subtext?: string) => {
      const id = simRef.current.nextCalloutId++;
      const createdAt = performance.now();
      setCallouts((prev) => [...prev.slice(-3), { id, text, subtext, tone, createdAt }]);
      window.setTimeout(() => {
        setCallouts((prev) => prev.filter((c) => c.id !== id));
      }, 1450);
    },
    []
  );

  const spawnExplosion = useCallback(
    (pos: [number, number, number], maxRadius: number, style = 0, shake = 0.45) => {
      const live = liveStateRef.current;
      live.explosions.push({
        id: simRef.current.nextExplosionId++,
        pos: [pos[0], pos[1], pos[2]],
        age: 0,
        maxAge: style === 2 ? 1.25 : 0.72,
        maxRadius,
        style,
      });
      if (live.explosions.length > 6) {
        live.explosions.shift();
      }
      live.cameraShake = Math.min(1.0, Math.max(live.cameraShake, shake));
    },
    []
  );

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.setEnabled(settings.soundEnabled);
    audio.setVolume(settings.masterVolume);
    persistRenderSettings(settings);
  }, [settings]);

  useEffect(() => {
    audioRef.current?.setSector(sectorId);
  }, [sectorId]);

  useEffect(() => {
    return () => {
      audioRef.current?.dispose();
    };
  }, []);

  const updateSettings = useCallback((patch: Partial<RenderSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const applyGraphicsPreset = useCallback((preset: GraphicsPreset) => {
    audioRef.current?.init();
    audioRef.current?.playUiClick();
    if (preset === 'ultra') {
      setSettings((prev) => ({
        ...prev,
        graphicsPreset: 'ultra',
        resolutionScale: 0.9,
        bloomIntensity: 0.95,
        volumetricRays: true,
        chromaticAberration: true,
      }));
    } else if (preset === 'high') {
      setSettings((prev) => ({
        ...prev,
        graphicsPreset: 'high',
        resolutionScale: 0.75,
        bloomIntensity: 0.65,
        volumetricRays: true,
        chromaticAberration: false,
      }));
    } else {
      setSettings((prev) => ({
        ...prev,
        graphicsPreset: 'performance',
        resolutionScale: 0.55,
        bloomIntensity: 0.35,
        volumetricRays: false,
        chromaticAberration: false,
      }));
    }
  }, []);

  const selectSector = useCallback((id: SectorId) => {
    audioRef.current?.init();
    audioRef.current?.playUiClick();
    setSectorId(id);
    const sec = getSectorById(id);
    setSettings((prev) => ({
      ...prev,
      sunElevation: sec.defaultSunElevation,
      fogDensity: sec.defaultFogDensity,
    }));
  }, []);

  // --- Spawn procedural canyon wave ahead of the player ---
  const spawnNextWave = useCallback((sectorIdx: number, activeMode: GameMode) => {
    const sim = simRef.current;
    const live = liveStateRef.current;
    const secDef = getSectorById(sectorRef.current);

    const zStart = sim.spawnCursorZ;
    sim.waveCount++;

    const findSafePos = (z: number, offsetX: number, offsetY: number): [number, number, number] => {
      const cx = getCanyonCenterX(z, sectorIdx);
      const cy = getCanyonCenterY(z, sectorIdx);
      let x = cx + offsetX;
      let y = cy + offsetY;
      if (evaluateWorldSdf(x, y, z, sectorIdx) < 2.6) {
        x = cx;
        y = cy + 1.0;
      }
      return [x, y, z];
    };

    // 1. Hyper Ring every 2nd wave
    if (sim.waveCount % 2 === 1) {
      const ringZ = zStart + 10;
      const offsetX = Math.sin(sim.waveCount * 1.9) * 5.2;
      const offsetY = Math.cos(sim.waveCount * 1.3) * 2.4 + 0.8;
      const pos = findSafePos(ringZ, offsetX, offsetY);
      live.entities.push({
        id: sim.nextEntityId++,
        kind: 'ring',
        pos,
        radius: 3.4,
        phase: Math.random() * Math.PI * 2,
        yaw: getCanyonYawAtZ(ringZ, sectorIdx),
        active: true,
        hp: 1,
        maxHp: 1,
        baseX: pos[0],
        baseY: pos[1],
        driftAmp: 0,
        driftFreq: 0,
      });
    }

    // 2. Solar Core Ribbon
    const ribbonSide = Math.sin(sim.waveCount * 2.7) * 5.8;
    const ribbonHeight = Math.cos(sim.waveCount * 1.7) * 2.2 + 0.6;
    for (let i = 0; i < 4; i++) {
      const cz = zStart + 20 + i * 7.2;
      const arcX = ribbonSide + Math.sin(i * 0.7) * 2.4;
      const arcY = ribbonHeight + Math.cos(i * 0.6) * 1.3;
      const pos = findSafePos(cz, arcX, arcY);
      live.entities.push({
        id: sim.nextEntityId++,
        kind: 'core',
        pos,
        radius: 1.05,
        phase: i * 0.6,
        yaw: 0,
        active: true,
        hp: 1,
        maxHp: 1,
        baseX: pos[0],
        baseY: pos[1],
        driftAmp: 0,
        driftFreq: 0,
      });
    }

    // 3. Tactical Power-Up every 2nd wave
    if (sim.waveCount % 2 === 0) {
      const pZ = zStart + 38;
      const lowHull = sim.telemetry.hull < sim.telemetry.maxHull * 0.65;
      const roll = Math.random();
      let kind: EntityKind = 'shield';
      if (lowHull && roll < 0.36) kind = 'repair';
      else if (roll < 0.3) kind = 'shield';
      else if (roll < 0.58) kind = 'magnet';
      else if (roll < 0.82) kind = 'chrono';
      else kind = 'repair';

      const pos = findSafePos(pZ, -ribbonSide * 0.7, 2.2);
      live.entities.push({
        id: sim.nextEntityId++,
        kind,
        pos,
        radius: 1.3,
        phase: Math.random() * Math.PI * 2,
        yaw: 0,
        active: true,
        hp: 1,
        maxHp: 1,
        baseX: pos[0],
        baseY: pos[1],
        driftAmp: 0,
        driftFreq: 0,
      });
    }

    // 4. Plasma Mines & Sentinel Hunter Drones (Arcade & Time Trial)
    if (activeMode !== 'freeflight') {
      const difficultyScale = Math.min(2.3, 0.85 + sim.waveCount * 0.055) * secDef.mineDensity;
      const mineCount = Math.max(1, Math.min(3, Math.round(difficultyScale)));
      for (let m = 0; m < mineCount; m++) {
        const mz = zStart + 24 + m * 12.5 + Math.random() * 4;
        const mxOff = (Math.random() - 0.5) * 12.5;
        const myOff = (Math.random() - 0.5) * 5.2 + 0.5;
        const pos = findSafePos(mz, mxOff, myOff);
        live.entities.push({
          id: sim.nextEntityId++,
          kind: 'mine',
          pos,
          radius: 1.55,
          phase: Math.random() * Math.PI * 2,
          yaw: 0,
          active: true,
          hp: 1,
          maxHp: 1,
          baseX: pos[0],
          baseY: pos[1],
          driftAmp: 1.4 + Math.random() * 1.8,
          driftFreq: 0.7 + Math.random() * 0.8,
        });
      }

      // Patrol Sentinel Drone every 2 waves
      if (sim.waveCount >= 2 && sim.waveCount % 2 === 0) {
        const dz = zStart + 44;
        const pos = findSafePos(dz, (Math.random() - 0.5) * 8, 2.5);
        live.entities.push({
          id: sim.nextEntityId++,
          kind: 'drone',
          pos,
          radius: 1.9,
          phase: Math.random() * Math.PI * 2,
          yaw: 0,
          active: true,
          hp: 2,
          maxHp: 2,
          baseX: pos[0],
          baseY: pos[1],
          driftAmp: 4.5,
          driftFreq: 1.35,
        });
      }
    }

    sim.spawnCursorZ += 52;
  }, []);

  // --- Finish run & persist stats ---
  const finalizeRun = useCallback((reason: RunSummary['reason']) => {
    const sim = simRef.current;
    const t = sim.telemetry;
    const curSave = saveRef.current;
    const curSector = sectorRef.current;
    const curMode = modeRef.current;

    const scoreKey = getHighScoreKey(curSector, curMode);
    const previousBest = curSave.highScores[scoreKey] ?? 0;
    const isNewBest = curMode !== 'freeflight' && t.score > previousBest;

    const totalHostiles = t.minesDestroyed + t.dronesDestroyed + t.bossesDestroyed;
    const baseCredits =
      curMode === 'freeflight'
        ? Math.floor(t.coresCollected * 3 + t.ringsPassed * 6)
        : Math.floor(
            t.score / 36 +
              t.coresCollected * 6 +
              t.ringsPassed * 12 +
              t.minesDestroyed * 10 +
              t.dronesDestroyed * 22 +
              t.bossesDestroyed * 180
          );

    const newStats = {
      totalRuns: curSave.stats.totalRuns + 1,
      totalDistance: curSave.stats.totalDistance + Math.floor(t.distanceM),
      totalCores: curSave.stats.totalCores + t.coresCollected,
      totalRings: curSave.stats.totalRings + t.ringsPassed,
      totalMinesDestroyed: curSave.stats.totalMinesDestroyed + totalHostiles,
      totalNearMisses: curSave.stats.totalNearMisses + t.nearMissCount,
      bestCombo: Math.max(curSave.stats.bestCombo, sim.bestComboThisRun),
    };

    const unlockedSet = new Set(curSave.unlockedAchievements);
    const newlyUnlocked: AchievementDef[] = [];
    const checkUnlock = (id: string, condition: boolean) => {
      if (!condition || unlockedSet.has(id)) return;
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      if (def) {
        unlockedSet.add(id);
        newlyUnlocked.push(def);
      }
    };

    checkUnlock('first_flight', true);
    checkUnlock('ring_runner', t.ringsPassed >= 6);
    checkUnlock('mine_sweeper', totalHostiles >= 8);
    checkUnlock('canyon_skimmer', t.nearMissCount >= 5);
    checkUnlock('combo_ace', sim.bestComboThisRun >= 6);
    checkUnlock('boss_slayer', t.bossesDestroyed >= 1);
    checkUnlock('deep_voyager', t.distanceM >= 2500);
    checkUnlock('collector_elite', newStats.totalCores >= 100);

    const achievementBonus = newlyUnlocked.reduce((acc, a) => acc + a.rewardCredits, 0);
    const totalCreditsEarned = baseCredits + achievementBonus;

    const updatedSave: PilotSaveData = {
      ...curSave,
      credits: curSave.credits + totalCreditsEarned,
      highScores: isNewBest
        ? { ...curSave.highScores, [scoreKey]: Math.floor(t.score) }
        : curSave.highScores,
      stats: newStats,
      unlockedAchievements: Array.from(unlockedSet),
    };

    persistPilotSave(updatedSave);
    setSaveData(updatedSave);

    setRunSummary({
      sectorId: curSector,
      mode: curMode,
      score: Math.floor(t.score),
      isNewBest,
      previousBest,
      distanceM: Math.floor(t.distanceM),
      coresCollected: t.coresCollected,
      ringsPassed: t.ringsPassed,
      minesDestroyed: t.minesDestroyed,
      dronesDestroyed: t.dronesDestroyed,
      bossesDestroyed: t.bossesDestroyed,
      nearMissCount: t.nearMissCount,
      bestCombo: sim.bestComboThisRun,
      creditsEarned: totalCreditsEarned,
      newlyUnlockedAchievements: newlyUnlocked,
      reason,
    });

    setPhotoMode(false);
    setScreen('gameover');
  }, []);

  // --- Launch Mission ---
  const launchMission = useCallback(
    (overrideSector?: SectorId, overrideMode?: GameMode) => {
      const targetSector = overrideSector ?? sectorRef.current;
      const targetMode = overrideMode ?? modeRef.current;

      if (overrideSector) setSectorId(overrideSector);
      if (overrideMode) setMode(overrideMode);

      audioRef.current?.init();
      audioRef.current?.setSector(targetSector);
      audioRef.current?.playRingBoost();

      const secDef = getSectorById(targetSector);
      const sectorIdx = sectorIdToIndex(targetSector);
      const curSave = saveRef.current;
      const chassis = getChassisById(curSave.equippedChassis);

      const maxHull = BASE_HULL + chassis.modifiers.maxHullBonus;
      const maxShield =
        BASE_SHIELD +
        chassis.modifiers.maxShieldBonus +
        getUpgradeLevel(curSave, 'shields') * 20;

      const startZ = 4;
      const startX = getCanyonCenterX(startZ, sectorIdx);
      const startY = getCanyonCenterY(startZ, sectorIdx) + 1.2;
      const startYaw = getCanyonYawAtZ(startZ, sectorIdx);

      liveStateRef.current.camera = {
        position: [startX, startY, startZ],
        rotation: [0.02, startYaw],
        roll: 0,
        fov: settingsRef.current.fov,
      };
      liveStateRef.current.velocity = [Math.sin(startYaw) * 20, 0, Math.cos(startYaw) * 20];
      liveStateRef.current.angularVelocity = [0, 0];
      liveStateRef.current.entities = [];
      liveStateRef.current.projectiles = [];
      liveStateRef.current.explosions = [];
      liveStateRef.current.empRadius = 0;
      liveStateRef.current.empStrength = 0;
      liveStateRef.current.barrelRollAngle = 0;
      liveStateRef.current.cameraShake = 0;
      liveStateRef.current.damageFlash = 0;
      liveStateRef.current.shieldFlash = 0;
      liveStateRef.current.muzzleFlash = 0;
      liveStateRef.current.lockedTargetId = null;

      simRef.current = {
        telemetry: createInitialTelemetry(maxHull, maxShield, targetMode),
        nextEntityId: 1,
        nextProjId: 1,
        nextExplosionId: 1,
        nextCalloutId: 1,
        spawnCursorZ: startZ + 30,
        nextBossDistance: 680,
        waveCount: 0,
        fireCooldown: 0,
        missileCooldown: 0,
        collisionCooldown: 0,
        nearMissCooldown: 0,
        shieldRegenDelay: 0,
        barrelRollTime: 0,
        barrelRollDir: 1,
        barrelRollCd: 0,
        lastTapKey: '',
        lastTapAt: 0,
        bestComboThisRun: 1,
        startZ,
        uiSyncAccum: 0,
        prevLockedId: null,
      };

      for (let w = 0; w < 3; w++) {
        spawnNextWave(sectorIdx, targetMode);
      }

      setSettings((prev) => ({
        ...prev,
        sunElevation: secDef.defaultSunElevation,
        fogDensity: secDef.defaultFogDensity,
      }));

      setTelemetry({ ...simRef.current.telemetry });
      setRunSummary(null);
      setCallouts([]);
      setIsGuideOpen(false);
      setPhotoMode(false);
      setScreen('playing');
    },
    [spawnNextWave]
  );

  // --- Fire Twin Pulse Cannons ---
  const firePulseCannon = useCallback(() => {
    if (screenRef.current !== 'playing' || photoModeRef.current) return;
    const sim = simRef.current;
    if (sim.fireCooldown > 0) return;

    const cannonLvl = getUpgradeLevel(saveRef.current, 'cannon');
    sim.fireCooldown = Math.max(0.11, 0.23 - cannonLvl * 0.03);

    const cam = liveStateRef.current.camera;
    const [pitch, yaw] = cam.rotation;
    const cp = Math.cos(pitch),
      sp = Math.sin(pitch);
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw);

    const fwdX = cp * sy;
    const fwdY = -sp;
    const fwdZ = cp * cy;
    const boltSpeed = 104 + cannonLvl * 14;

    liveStateRef.current.projectiles.push({
      id: sim.nextProjId++,
      pos: [
        cam.position[0] + fwdX * 2.2,
        cam.position[1] + fwdY * 2.2 - 0.25,
        cam.position[2] + fwdZ * 2.2,
      ],
      vel: [fwdX * boltSpeed, fwdY * boltSpeed, fwdZ * boltSpeed],
      life: 1.65,
      active: true,
      isMissile: false,
    });

    liveStateRef.current.muzzleFlash = 1.0;
    audioRef.current?.init();
    audioRef.current?.playLaser();
  }, []);

  // --- Fire Homing Seeker Missile (Q or Right-Click) ---
  const fireHomingMissile = useCallback(() => {
    if (screenRef.current !== 'playing' || photoModeRef.current) return;
    const sim = simRef.current;
    const t = sim.telemetry;
    if (sim.missileCooldown > 0 || t.missiles <= 0) return;

    t.missiles--;
    sim.missileCooldown = 0.35;

    const cam = liveStateRef.current.camera;
    const [pitch, yaw] = cam.rotation;
    const cp = Math.cos(pitch),
      sp = Math.sin(pitch);
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw);

    const fwdX = cp * sy;
    const fwdY = -sp;
    const fwdZ = cp * cy;
    const speed = 78;

    const targetId = liveStateRef.current.lockedTargetId ?? undefined;

    liveStateRef.current.projectiles.push({
      id: sim.nextProjId++,
      pos: [
        cam.position[0] + fwdX * 2.5,
        cam.position[1] + fwdY * 2.5 - 0.35,
        cam.position[2] + fwdZ * 2.5,
      ],
      vel: [fwdX * speed, fwdY * speed, fwdZ * speed],
      life: 2.8,
      active: true,
      isMissile: true,
      targetEntityId: targetId,
    });

    liveStateRef.current.muzzleFlash = 1.0;
    liveStateRef.current.cameraShake = Math.max(liveStateRef.current.cameraShake, 0.24);
    audioRef.current?.init();
    audioRef.current?.playMissileLaunch();
    if (targetId) {
      pushCallout('SEEKER LAUNCHED', 'amber', 'Target lock engaged');
    }
  }, [pushCallout]);

  // --- Trigger 360° Barrel Roll Dodge (R or double-tap A/D) ---
  const triggerBarrelRoll = useCallback(
    (dir: 1 | -1 = 1) => {
      if (screenRef.current !== 'playing' || photoModeRef.current) return;
      const sim = simRef.current;
      if (sim.barrelRollCd > 0 || sim.barrelRollTime > 0) return;
      sim.barrelRollTime = 0.56;
      sim.barrelRollDir = dir;
      sim.barrelRollCd = 2.6;
      sim.telemetry.surgeTime = Math.max(sim.telemetry.surgeTime, 0.85);
      audioRef.current?.init();
      audioRef.current?.playBarrelRoll();
      pushCallout('BARREL ROLL', 'cyan', 'Deflection active');
    },
    [pushCallout]
  );

  // --- Trigger EMP Shockwave ---
  const triggerEmpShockwave = useCallback(() => {
    if (screenRef.current !== 'playing' || photoModeRef.current) return;
    const sim = simRef.current;
    const t = sim.telemetry;
    if (t.overdrive < 50) {
      pushCallout('OVERDRIVE LOW', 'amber', 'Need 50% charge for EMP');
      return;
    }

    t.overdrive = Math.max(0, t.overdrive - 50);
    const camPos = liveStateRef.current.camera.position;
    liveStateRef.current.empOrigin = [camPos[0], camPos[1], camPos[2]];
    liveStateRef.current.empRadius = 1.5;
    liveStateRef.current.empStrength = 1.0;
    liveStateRef.current.cameraShake = 0.72;

    audioRef.current?.init();
    audioRef.current?.playEmpBlast();

    let clearedCount = 0;
    for (const e of liveStateRef.current.entities) {
      if (!e.active) continue;
      const dist = Math.hypot(
        e.pos[0] - camPos[0],
        e.pos[1] - camPos[1],
        e.pos[2] - camPos[2]
      );
      if ((e.kind === 'mine' || e.kind === 'drone') && dist < 64) {
        e.active = false;
        clearedCount++;
        if (e.kind === 'drone') t.dronesDestroyed++;
        else t.minesDestroyed++;
        spawnExplosion(e.pos, 5.2, 1, 0.45);
      } else if (e.kind === 'boss' && dist < 75) {
        e.hp -= 5;
        spawnExplosion(e.pos, 8.0, 1, 0.7);
        if (e.hp <= 0) {
          e.active = false;
          t.bossesDestroyed++;
          const bossPts = 2500 * t.combo;
          t.score += bossPts;
          audioRef.current?.playBossExplosion();
          spawnExplosion(e.pos, 15.0, 2, 1.0);
          pushCallout(`DREADNOUGHT DESTROYED +${bossPts}`, 'amber', 'Sector cleared');
        }
      }
    }

    if (clearedCount > 0) {
      const pts = clearedCount * 220 * t.combo;
      t.score += pts;
      pushCallout(
        `EMP DETONATION +${pts}`,
        'cyan',
        `${clearedCount} hostile${clearedCount > 1 ? 's' : ''} vaporized`
      );
    } else {
      pushCallout('EMP SHOCKWAVE', 'cyan', 'Canyon corridor cleared');
    }
  }, [pushCallout, spawnExplosion]);

  // --- Hangar Actions ---
  const unlockOrEquipChassis = useCallback((id: ShipChassisId) => {
    audioRef.current?.init();
    audioRef.current?.playUiClick();
    setSaveData((prev) => {
      if (prev.unlockedChassis.includes(id)) {
        const next = { ...prev, equippedChassis: id };
        persistPilotSave(next);
        return next;
      }
      const def = getChassisById(id);
      if (prev.credits < def.cost) return prev;
      const next: PilotSaveData = {
        ...prev,
        credits: prev.credits - def.cost,
        unlockedChassis: [...prev.unlockedChassis, id],
        equippedChassis: id,
      };
      persistPilotSave(next);
      return next;
    });
  }, []);

  const equipLivery = useCallback((id: ShipLiveryId) => {
    audioRef.current?.init();
    audioRef.current?.playUiClick();
    setSaveData((prev) => {
      const next = { ...prev, equippedLivery: id };
      persistPilotSave(next);
      return next;
    });
  }, []);

  const purchaseUpgrade = useCallback((key: UpgradeKey) => {
    audioRef.current?.init();
    audioRef.current?.playUiClick();
    setSaveData((prev) => {
      const lvl = prev.upgrades[key] ?? 0;
      if (lvl >= 4) return prev;
      const def = UPGRADES.find((u) => u.key === key);
      if (!def) return prev;
      const cost = def.costs[lvl];
      if (prev.credits < cost) return prev;
      const next: PilotSaveData = {
        ...prev,
        credits: prev.credits - cost,
        upgrades: {
          ...prev.upgrades,
          [key]: lvl + 1,
        },
      };
      persistPilotSave(next);
      return next;
    });
  }, []);

  // --- Keyboard & Pointer Listeners ---
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.matches('input, textarea, select')) return;
      const k = e.key.toLowerCase();

      // Double-tap A or D for Barrel Roll
      if (!e.repeat && (k === 'a' || k === 'd') && screenRef.current === 'playing') {
        const now = performance.now();
        if (simRef.current.lastTapKey === k && now - simRef.current.lastTapAt < 260) {
          triggerBarrelRoll(k === 'd' ? 1 : -1);
          simRef.current.lastTapKey = '';
        } else {
          simRef.current.lastTapKey = k;
          simRef.current.lastTapAt = now;
        }
      }

      keysRef.current.add(k);

      if (k === 'escape' || k === 'p') {
        if (photoModeRef.current) {
          setPhotoMode(false);
        } else if (screenRef.current === 'playing') {
          setScreen('paused');
        } else if (screenRef.current === 'paused') {
          setScreen('playing');
        }
      } else if (k === 'v' && screenRef.current === 'playing') {
        setViewMode((prev) => (prev === 'chase' ? 'cockpit' : 'chase'));
      } else if (k === 'h' && screenRef.current === 'playing') {
        setPhotoMode((prev) => !prev);
      } else if (k === 'f' && screenRef.current === 'playing') {
        firePulseCannon();
      } else if (k === 'q' && screenRef.current === 'playing') {
        fireHomingMissile();
      } else if (k === 'r' && screenRef.current === 'playing') {
        triggerBarrelRoll(1);
      } else if (k === 'e' && screenRef.current === 'playing') {
        triggerEmpShockwave();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };

    const onPointerMove = (e: PointerEvent) => {
      if (screenRef.current !== 'playing' || !settingsRef.current.mouseSteer) return;
      if (e.pointerType === 'touch') return;
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      mouseSteerRef.current.x = nx;
      mouseSteerRef.current.y = ny;
      mouseSteerRef.current.active = true;
    };

    const onMouseDown = (e: MouseEvent) => {
      if (screenRef.current !== 'playing' || photoModeRef.current) return;
      if ((e.target as HTMLElement)?.closest('button, input, [data-ui-control="true"]')) return;
      if (e.button === 0) {
        firePulseCannon();
      } else if (e.button === 2) {
        fireHomingMissile();
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      if (screenRef.current === 'playing') {
        e.preventDefault();
      }
    };

    const onBlur = () => {
      keysRef.current.clear();
      mouseSteerRef.current.active = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('blur', onBlur);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('blur', onBlur);
    };
  }, [fireHomingMissile, firePulseCannon, triggerBarrelRoll, triggerEmpShockwave]);

  // --- MAIN 60FPS SIMULATION LOOP ---
  useEffect(() => {
    let animId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const rawDt = Math.min((now - lastTime) / 1000, 0.06);
      lastTime = now;

      const curScreen = screenRef.current;
      const sectorIdx = sectorIdToIndex(sectorRef.current);
      const live = liveStateRef.current;
      const sim = simRef.current;
      const cfg = settingsRef.current;

      // 1. CINEMATIC AUTOPILOT GLIDE on Title / Hangar / Game Over screens
      if (curScreen === 'title' || curScreen === 'hangar' || curScreen === 'gameover') {
        const z = live.camera.position[2] + rawDt * 18.0;
        const cx = getCanyonCenterX(z, sectorIdx);
        const cy = getCanyonCenterY(z, sectorIdx) + 1.8 + Math.sin(now * 0.0008) * 1.1;
        const yaw = getCanyonYawAtZ(z, sectorIdx);
        const nextYaw = getCanyonYawAtZ(z + 8, sectorIdx);
        const bank = Math.max(-0.35, Math.min(0.35, (nextYaw - yaw) * 1.4));

        live.camera.position = [cx, cy, z];
        live.camera.rotation = [0.05 + Math.sin(now * 0.0006) * 0.04, yaw];
        live.camera.roll += (bank - live.camera.roll) * Math.min(1, rawDt * 3.0);
        live.camera.fov += (cfg.fov - live.camera.fov) * Math.min(1, rawDt * 5.0);
        live.thrustLevel = 0.6;
        live.boostLevel *= Math.max(0, 1 - rawDt * 4);
        live.chronoFactor *= Math.max(0, 1 - rawDt * 4);
        live.damageFlash *= Math.max(0, 1 - rawDt * 4);
        live.cameraShake = 0;

        if (live.entities.length < 4 || live.entities[live.entities.length - 1].pos[2] < z + 80) {
          const rz = Math.max(z + 45, (live.entities[live.entities.length - 1]?.pos[2] ?? z) + 46);
          live.entities.push({
            id: sim.nextEntityId++,
            kind: 'ring',
            pos: [getCanyonCenterX(rz, sectorIdx), getCanyonCenterY(rz, sectorIdx) + 1.2, rz],
            radius: 3.4,
            phase: rz * 0.1,
            yaw: getCanyonYawAtZ(rz, sectorIdx),
            active: true,
            hp: 1,
            maxHp: 1,
            baseX: 0,
            baseY: 0,
            driftAmp: 0,
            driftFreq: 0,
          });
        }
        if (live.entities.length > 10) {
          live.entities = live.entities.filter((e) => e.pos[2] > z - 10);
        }

        audioRef.current?.updateFlightEngine(0.25, 0, false);
        animId = requestAnimationFrame(step);
        return;
      }

      if (curScreen === 'paused' || photoModeRef.current) {
        audioRef.current?.updateFlightEngine(0, 0, false);
        animId = requestAnimationFrame(step);
        return;
      }

      // 2. ACTIVE AAA MISSION GAMEPLAY LOOP
      const t = sim.telemetry;
      const curSave = saveRef.current;
      const chassis = getChassisById(curSave.equippedChassis);
      const secDef = getSectorById(sectorRef.current);
      const thrusterLvl = getUpgradeLevel(curSave, 'thrusters');
      const shieldLvl = getUpgradeLevel(curSave, 'shields');
      const cannonLvl = getUpgradeLevel(curSave, 'cannon');
      const magnetLvl = getUpgradeLevel(curSave, 'magnet');

      t.magnetTime = Math.max(0, t.magnetTime - rawDt);
      t.chronoTime = Math.max(0, t.chronoTime - rawDt);
      t.surgeTime = Math.max(0, t.surgeTime - rawDt);
      sim.fireCooldown = Math.max(0, sim.fireCooldown - rawDt);
      sim.missileCooldown = Math.max(0, sim.missileCooldown - rawDt);
      sim.collisionCooldown = Math.max(0, sim.collisionCooldown - rawDt);
      sim.nearMissCooldown = Math.max(0, sim.nearMissCooldown - rawDt);
      sim.shieldRegenDelay = Math.max(0, sim.shieldRegenDelay - rawDt);
      sim.barrelRollCd = Math.max(0, sim.barrelRollCd - rawDt);
      t.barrelRollCooldown = sim.barrelRollCd / 2.6;

      // Barrel Roll spin update
      const isBarrelRolling = sim.barrelRollTime > 0;
      if (sim.barrelRollTime > 0) {
        sim.barrelRollTime = Math.max(0, sim.barrelRollTime - rawDt);
        const progress = 1 - sim.barrelRollTime / 0.56;
        live.barrelRollAngle = progress * Math.PI * 2 * sim.barrelRollDir;
      } else {
        live.barrelRollAngle = 0;
      }

      // Homing Missile Auto-Recharge
      if (t.missiles < t.maxMissiles) {
        const rechargeSpeed = 0.24 + cannonLvl * 0.05;
        t.missileRecharge += rawDt * rechargeSpeed;
        if (t.missileRecharge >= 1) {
          t.missileRecharge = 0;
          t.missiles++;
        }
      } else {
        t.missileRecharge = 0;
      }

      const chronoActive = t.chronoTime > 0;
      const worldDt = chronoActive ? rawDt * 0.58 : rawDt;
      live.chronoFactor += ((chronoActive ? 1 : 0) - live.chronoFactor) * Math.min(1, rawDt * 5.0);
      live.magnetActive = t.magnetTime > 0;
      live.cameraShake = Math.max(0, live.cameraShake - rawDt * 2.2);

      // Update 3D volumetric explosions
      for (const exp of live.explosions) {
        exp.age += rawDt;
      }
      if (live.explosions.length > 0) {
        live.explosions = live.explosions.filter((e) => e.age < e.maxAge);
      }

      // Combo decay
      if (t.combo > 1) {
        t.comboTimer -= rawDt * 0.18;
        if (t.comboTimer <= 0) {
          t.combo = 1;
          t.comboTimer = 0;
        }
      }

      // Time Trial countdown
      t.elapsedTime += rawDt;
      if (modeRef.current === 'timetrial') {
        t.timeLeft = Math.max(0, t.timeLeft - worldDt);
        if (t.timeLeft <= 0) {
          audioRef.current?.playHit(false);
          finalizeRun('timeup');
          animId = requestAnimationFrame(step);
          return;
        }
      }

      // Flight Controls Input
      const keys = keysRef.current;
      const vIn = virtualInputRef.current;
      const throttleUp = keys.has('w') ? 1 : 0;
      const throttleDown = keys.has('s') ? 1 : 0;
      const wantBoost = (keys.has('shift') || vIn.boost) && t.boost > 4;
      if (vIn.fire) firePulseCannon();

      let yawInput =
        (keys.has('d') || keys.has('arrowright') ? 1 : 0) -
        (keys.has('a') || keys.has('arrowleft') ? 1 : 0) +
        vIn.yaw;
      let pitchInput =
        (keys.has('arrowdown') || keys.has('c') ? 1 : 0) -
        (keys.has('arrowup') || keys.has(' ') ? 1 : 0) +
        vIn.pitch;

      if (
        cfg.mouseSteer &&
        mouseSteerRef.current.active &&
        Math.abs(yawInput) < 0.05 &&
        Math.abs(pitchInput) < 0.05
      ) {
        const dz = 0.08;
        const mx = mouseSteerRef.current.x;
        const my = mouseSteerRef.current.y;
        const effX = Math.abs(mx) > dz ? (mx - Math.sign(mx) * dz) / (1 - dz) : 0;
        const effY = Math.abs(my) > dz ? (my - Math.sign(my) * dz) / (1 - dz) : 0;
        yawInput += effX * 1.05;
        pitchInput += effY * 0.92;
      }

      if (cfg.invertPitch) pitchInput = -pitchInput;
      yawInput = Math.max(-1.25, Math.min(1.25, yawInput));
      pitchInput = Math.max(-1.2, Math.min(1.2, pitchInput));

      const curPos = live.camera.position;
      const canyonYaw = getCanyonYawAtZ(curPos[2] + 10, sectorIdx);
      const yawDiff = Math.atan2(
        Math.sin(canyonYaw - live.camera.rotation[1]),
        Math.cos(canyonYaw - live.camera.rotation[1])
      );

      const handleRate = 1.68 * chassis.modifiers.handlingMult * cfg.sensitivity;
      const targetAngYaw =
        yawInput * handleRate + yawDiff * (Math.abs(yawInput) < 0.1 ? 0.55 : 0.12);
      const targetAngPitch = pitchInput * handleRate * 0.85;

      live.angularVelocity[0] += (targetAngPitch - live.angularVelocity[0]) * Math.min(1, rawDt * 8.5);
      live.angularVelocity[1] += (targetAngYaw - live.angularVelocity[1]) * Math.min(1, rawDt * 8.5);

      live.camera.rotation[0] = Math.max(
        -0.78,
        Math.min(0.78, live.camera.rotation[0] + live.angularVelocity[0] * rawDt)
      );
      live.camera.rotation[1] += live.angularVelocity[1] * rawDt;

      const relYaw = Math.atan2(
        Math.sin(live.camera.rotation[1] - canyonYaw),
        Math.cos(live.camera.rotation[1] - canyonYaw)
      );
      if (Math.abs(relYaw) > 1.15) {
        live.camera.rotation[1] = canyonYaw + Math.sign(relYaw) * 1.15;
      }

      const targetRoll = -yawInput * 0.42;
      live.camera.roll += (targetRoll - live.camera.roll) * Math.min(1, rawDt * 7.5);

      // Speed, Boost, Surge
      const speedMult = chassis.modifiers.speedMult * (1 + thrusterLvl * 0.08) * secDef.speedScale;
      const baseCruise = cfg.autoCruise ? 25.0 : 14.0;
      let targetSpeed = baseCruise * speedMult;
      if (throttleUp) targetSpeed *= 1.24;
      if (throttleDown) targetSpeed *= 0.62;

      const isSurge = t.surgeTime > 0;
      const isBoostingNow = wantBoost || isSurge;
      t.isBoosting = isBoostingNow;

      if (wantBoost) {
        t.boost = Math.max(0, t.boost - rawDt * 27);
        targetSpeed *= 1.54;
      } else {
        const regenRate = 14.5 + thrusterLvl * 2.4;
        t.boost = Math.min(100, t.boost + rawDt * regenRate);
      }
      if (isSurge) targetSpeed *= 1.3;

      const [pitch, yaw] = live.camera.rotation;
      const cp = Math.cos(pitch),
        sp = Math.sin(pitch);
      const cy = Math.cos(yaw),
        sy = Math.sin(yaw);

      const fwdX = cp * sy;
      const fwdY = -sp;
      const fwdZ = cp * cy;

      live.velocity[0] += (fwdX * targetSpeed - live.velocity[0]) * Math.min(1, rawDt * 5.5);
      live.velocity[1] += (fwdY * targetSpeed - live.velocity[1]) * Math.min(1, rawDt * 5.5);
      live.velocity[2] += (fwdZ * targetSpeed - live.velocity[2]) * Math.min(1, rawDt * 5.5);

      const curSpeed = Math.hypot(live.velocity[0], live.velocity[1], live.velocity[2]);
      t.speedKmh = Math.round(curSpeed * 18.8);

      const targetFov = cfg.fov + (isBoostingNow ? 12 : 0) + (throttleUp ? 3 : 0);
      live.camera.fov += (targetFov - live.camera.fov) * Math.min(1, rawDt * 5.5);
      live.thrustLevel +=
        ((throttleDown ? 0.2 : throttleUp ? 1.0 : 0.68) - live.thrustLevel) * Math.min(1, rawDt * 6);
      live.boostLevel += ((isBoostingNow ? 1.0 : 0.0) - live.boostLevel) * Math.min(1, rawDt * 7);
      live.brakeLevel += ((throttleDown ? 1.0 : 0.0) - live.brakeLevel) * Math.min(1, rawDt * 7);

      // Advance position
      const propX = curPos[0] + live.velocity[0] * worldDt;
      const propY = curPos[1] + live.velocity[1] * worldDt;
      const propZ = curPos[2] + live.velocity[2] * worldDt;
      const maxAlt = getCanyonCenterY(propZ, sectorIdx) + 14.5;
      const clampedY = Math.min(propY, maxAlt);

      // Terrain SDF collision & Near-Miss detection
      const sdfDist = evaluateWorldSdf(propX, clampedY, propZ, sectorIdx);
      if (sdfDist < 1.15) {
        t.proximity = 'critical';
        const [nx, ny, nz] = evaluateWorldNormal(propX, clampedY, propZ, sectorIdx);
        const push = 1.68 - sdfDist;
        curPos[0] = propX + nx * push;
        curPos[1] = clampedY + ny * push;
        curPos[2] = propZ + Math.max(0, nz * push);
        live.velocity[0] = live.velocity[0] * 0.45 + nx * 12;
        live.velocity[1] = live.velocity[1] * 0.45 + ny * 8;

        if (sim.collisionCooldown <= 0 && modeRef.current !== 'freeflight') {
          sim.collisionCooldown = 0.75;
          if (isBarrelRolling) {
            live.shieldFlash = 0.6;
            audioRef.current?.playHit(true);
            pushCallout('ROLL DEFLECT', 'cyan', 'Scrape absorbed');
          } else {
            sim.shieldRegenDelay = 3.2;
            live.cameraShake = Math.max(live.cameraShake, 0.55);
            const dmg = 22;
            if (t.shield > 0) {
              const absorbed = Math.min(t.shield, dmg);
              t.shield -= absorbed;
              const overflow = dmg - absorbed;
              if (overflow > 0) t.hull = Math.max(0, t.hull - overflow);
              live.shieldFlash = 1.0;
              audioRef.current?.playHit(true);
              pushCallout('SHIELD SCRAPE', 'cyan', `-${Math.round(dmg)} Shield`);
            } else {
              t.hull = Math.max(0, t.hull - dmg);
              live.damageFlash = 1.0;
              audioRef.current?.playHit(false);
              pushCallout('HULL IMPACT', 'crimson', `-${Math.round(dmg)} Hull`);
            }
            t.combo = 1;
            t.comboTimer = 0;
            if (t.hull <= 0) {
              finalizeRun('destroyed');
              animId = requestAnimationFrame(step);
              return;
            }
          }
        }
      } else {
        curPos[0] = propX;
        curPos[1] = clampedY;
        curPos[2] = propZ;

        if (sdfDist < 2.65) {
          t.proximity = 'near';
          if (sim.nearMissCooldown <= 0 && curSpeed > 22) {
            sim.nearMissCooldown = 2.0;
            const bonus = 150 * t.combo;
            t.score += bonus;
            t.nearMissCount++;
            t.overdrive = Math.min(100, t.overdrive + 12 * chassis.modifiers.overdriveGainMult);
            audioRef.current?.playNearMiss();
            pushCallout(`NEAR MISS +${bonus}`, 'amber', 'Canyon wall skim');
          }
        } else {
          t.proximity = 'none';
        }
      }

      // Distance & Score
      const distProgress = Math.max(0, curPos[2] - sim.startZ);
      const deltaDist = Math.max(0, distProgress - t.distanceM);
      t.distanceM = distProgress;
      t.altitudeM = Math.max(
        0,
        Math.round((curPos[1] - (getCanyonCenterY(curPos[2], sectorIdx) - 7.8)) * 4)
      );
      if (modeRef.current !== 'freeflight') {
        t.score += deltaDist * 1.45;
      }

      // Passive Shield Regeneration
      if (sim.shieldRegenDelay <= 0 && t.shield < t.maxShield) {
        t.shield = Math.min(t.maxShield, t.shield + rawDt * (6.5 + shieldLvl * 2.2));
      }

      // Spawn Sector Guardian Dreadnought Boss in Arcade Mode
      const hasBoss = live.entities.some((e) => e.active && e.kind === 'boss');
      if (
        modeRef.current === 'arcade' &&
        !hasBoss &&
        t.distanceM >= sim.nextBossDistance
      ) {
        const bz = curPos[2] + 54;
        const bossHp = 14 + t.bossesDestroyed * 4;
        live.entities.push({
          id: sim.nextEntityId++,
          kind: 'boss',
          pos: [getCanyonCenterX(bz, sectorIdx), getCanyonCenterY(bz, sectorIdx) + 2.0, bz],
          radius: 4.1,
          phase: 0,
          yaw: 0,
          active: true,
          hp: bossHp,
          maxHp: bossHp,
          baseX: 0,
          baseY: 0,
          driftAmp: 5.5,
          driftFreq: 0.65,
        });
        sim.nextBossDistance += 860;
        audioRef.current?.playEmpBlast();
        pushCallout('BOSS DETECTED', 'crimson', BOSS_NAMES[sectorRef.current]);
      }

      // Spawn waves ahead & prune passed entities
      while (sim.spawnCursorZ < curPos[2] + 150) {
        spawnNextWave(sectorIdx, modeRef.current);
      }
      if (live.entities.length > 40) {
        live.entities = live.entities.filter((e) => e.active && (e.kind === 'boss' || e.pos[2] > curPos[2] - 14));
      }

      // --- AUTOMATIC TARGET LOCK-ON SCANNER ---
      let bestLockId: number | null = null;
      let bestLockKind: EntityKind | null = null;
      let bestLockScore = 9999;

      for (const e of live.entities) {
        if (!e.active || (e.kind !== 'mine' && e.kind !== 'drone' && e.kind !== 'boss')) continue;
        const rx = e.pos[0] - curPos[0];
        const ry = e.pos[1] - curPos[1];
        const rz = e.pos[2] - curPos[2];
        const dist = Math.hypot(rx, ry, rz);
        if (dist < 6 || dist > 112) continue;
        const dotFwd = (rx * fwdX + ry * fwdY + rz * fwdZ) / dist;
        if (dotFwd > 0.87) {
          const score = (1 - dotFwd) * 140 + dist * 0.25 - (e.kind === 'boss' ? 12 : 0);
          if (score < bestLockScore) {
            bestLockScore = score;
            bestLockId = e.id;
            bestLockKind = e.kind;
          }
        }
      }

      live.lockedTargetId = bestLockId;
      t.lockedTargetId = bestLockId;
      t.lockedTargetKind = bestLockKind;
      if (bestLockId !== null && bestLockId !== sim.prevLockedId) {
        audioRef.current?.playLockOnChirp();
      }
      sim.prevLockedId = bestLockId;

      // --- UPDATE PROJECTILES & HOMING MISSILES ---
      for (const proj of live.projectiles) {
        if (!proj.active) continue;

        // Homing Missile 3D steering guidance!
        if (proj.isMissile) {
          let target = proj.targetEntityId
            ? live.entities.find((e) => e.active && e.id === proj.targetEntityId)
            : undefined;
          if (!target) {
            // Re-acquire nearest hostile ahead
            target = live.entities.find(
              (e) =>
                e.active &&
                (e.kind === 'boss' || e.kind === 'drone' || e.kind === 'mine') &&
                e.pos[2] > proj.pos[2]
            );
          }
          if (target) {
            const tx = target.pos[0] - proj.pos[0];
            const ty = target.pos[1] - proj.pos[1];
            const tz = target.pos[2] - proj.pos[2];
            const tLen = Math.hypot(tx, ty, tz) || 1;
            const desiredSpd = 94;
            const steer = Math.min(1, rawDt * 7.5);
            proj.vel[0] += ((tx / tLen) * desiredSpd - proj.vel[0]) * steer;
            proj.vel[1] += ((ty / tLen) * desiredSpd - proj.vel[1]) * steer;
            proj.vel[2] += ((tz / tLen) * desiredSpd - proj.vel[2]) * steer;
          }
        }

        proj.pos[0] += proj.vel[0] * rawDt;
        proj.pos[1] += proj.vel[1] * rawDt;
        proj.pos[2] += proj.vel[2] * rawDt;
        proj.life -= rawDt;
        if (proj.life <= 0) {
          proj.active = false;
          continue;
        }

        const dmg = proj.isMissile ? 4 : 1;
        for (const e of live.entities) {
          if (!e.active || (e.kind !== 'mine' && e.kind !== 'drone' && e.kind !== 'boss')) continue;
          const d = Math.hypot(
            proj.pos[0] - e.pos[0],
            proj.pos[1] - e.pos[1],
            proj.pos[2] - e.pos[2]
          );
          if (d < e.radius + (proj.isMissile ? 2.4 : 1.55)) {
            proj.active = false;
            e.hp -= dmg;
            if (e.hp <= 0) {
              e.active = false;
              if (e.kind === 'boss') {
                t.bossesDestroyed++;
                const pts = 2500 * t.combo;
                t.score += pts;
                t.overdrive = 100;
                t.comboTimer = 1.0;
                audioRef.current?.playBossExplosion();
                spawnExplosion(e.pos, 16.0, 2, 1.0);
                pushCallout(`DREADNOUGHT DESTROYED +${pts}`, 'amber', '+100% Overdrive · Huge Bounty');
              } else if (e.kind === 'drone') {
                t.dronesDestroyed++;
                const pts = 400 * t.combo;
                t.score += pts;
                t.overdrive = Math.min(100, t.overdrive + 22 * chassis.modifiers.overdriveGainMult);
                t.comboTimer = Math.min(1, t.comboTimer + 0.45);
                audioRef.current?.playMineExplosion();
                spawnExplosion(e.pos, 7.2, 0, 0.55);
                pushCallout(`DRONE DOWN +${pts}`, 'amber', '+22% Overdrive');
              } else {
                t.minesDestroyed++;
                const pts = 200 * t.combo;
                t.score += pts;
                t.overdrive = Math.min(100, t.overdrive + 15 * chassis.modifiers.overdriveGainMult);
                t.comboTimer = Math.min(1, t.comboTimer + 0.35);
                audioRef.current?.playMineExplosion();
                spawnExplosion(e.pos, 5.4, 0, 0.4);
                pushCallout(`MINE SHATTERED +${pts}`, 'amber', '+15% Overdrive');
              }
            } else {
              // Armor hit feedback on Drone / Boss
              audioRef.current?.playHit(true);
              spawnExplosion(proj.pos, 3.2, 1, 0.2);
            }
            break;
          }
        }
      }
      if (live.projectiles.length > 20) {
        live.projectiles = live.projectiles.filter((p) => p.active);
      }

      // EMP Shockwave expansion
      if (live.empStrength > 0.01) {
        live.empRadius += rawDt * 88;
        live.empStrength = Math.max(0, live.empStrength - rawDt * 1.35);
      }

      // --- UPDATE ENTITIES & BOSS PACING ---
      const passivePull = 2.6 + chassis.modifiers.magnetRadiusBonus + magnetLvl * 1.6;
      const activeMagnetPull = t.magnetTime > 0 ? 29.0 + magnetLvl * 3.5 : passivePull;
      let activeBossInfo: RunTelemetry['activeBoss'] = null;

      for (const e of live.entities) {
        if (!e.active) continue;

        if (e.kind === 'boss') {
          // Boss paces smoothly down the canyon ~42 units ahead of player
          const targetBossZ = curPos[2] + 42;
          e.pos[2] += (targetBossZ - e.pos[2]) * Math.min(1, rawDt * 4.5);
          const bx =
            getCanyonCenterX(e.pos[2], sectorIdx) +
            Math.sin(now * 0.001 * e.driftFreq) * e.driftAmp;
          const by =
            getCanyonCenterY(e.pos[2], sectorIdx) +
            1.6 +
            Math.cos(now * 0.0012 * e.driftFreq) * 2.6;
          e.pos[0] += (bx - e.pos[0]) * Math.min(1, rawDt * 4.0);
          e.pos[1] += (by - e.pos[1]) * Math.min(1, rawDt * 4.0);
          activeBossInfo = {
            name: BOSS_NAMES[sectorRef.current],
            hp: Math.max(0, e.hp),
            maxHp: e.maxHp,
          };
          continue;
        }

        if (e.pos[2] < curPos[2] - 10) {
          e.active = false;
          continue;
        }

        if ((e.kind === 'mine' || e.kind === 'drone') && e.driftAmp > 0) {
          e.pos[0] = e.baseX + Math.sin(now * 0.001 * e.driftFreq + e.phase) * e.driftAmp;
          e.pos[1] = e.baseY + Math.cos(now * 0.0012 * e.driftFreq + e.phase) * (e.driftAmp * 0.45);
        }

        const dx = curPos[0] - e.pos[0];
        const dy = curPos[1] - e.pos[1];
        const dz = curPos[2] - e.pos[2];
        const dist = Math.hypot(dx, dy, dz);

        if (
          e.kind !== 'mine' &&
          e.kind !== 'drone' &&
          e.kind !== 'ring' &&
          dist < activeMagnetPull &&
          dist > 0.2
        ) {
          const pullStrength = t.magnetTime > 0 ? 35.0 : 12.5;
          e.pos[0] += (dx / dist) * pullStrength * rawDt;
          e.pos[1] += (dy / dist) * pullStrength * rawDt;
          e.pos[2] += (dz / dist) * pullStrength * rawDt;
        }

        const pickupRadius = e.kind === 'ring' ? e.radius * 1.25 : e.radius + 1.75;
        if (dist < pickupRadius) {
          if (e.kind === 'core') {
            e.active = false;
            const pts = 100 * t.combo;
            t.score += pts;
            t.coresCollected++;
            t.comboTimer = 1.0;
            t.overdrive = Math.min(100, t.overdrive + 6 * chassis.modifiers.overdriveGainMult);
            if (t.coresCollected % 5 === 0) {
              t.combo = Math.min(10, t.combo + 1);
              sim.bestComboThisRun = Math.max(sim.bestComboThisRun, t.combo);
            }
            audioRef.current?.playCorePickup(t.combo);
          } else if (e.kind === 'ring') {
            if (Math.abs(dz) < 3.4) {
              e.active = false;
              t.combo = Math.min(10, t.combo + 1);
              sim.bestComboThisRun = Math.max(sim.bestComboThisRun, t.combo);
              t.comboTimer = 1.0;
              const pts = 300 * t.combo;
              t.score += pts;
              t.ringsPassed++;
              t.surgeTime = 2.6;
              t.boost = Math.min(100, t.boost + 35);
              t.overdrive = Math.min(100, t.overdrive + 16 * chassis.modifiers.overdriveGainMult);
              if (modeRef.current === 'timetrial') t.timeLeft += 3.5;
              live.cameraShake = Math.max(live.cameraShake, 0.25);
              audioRef.current?.playRingBoost();
              pushCallout(
                `HYPER RING +${pts}`,
                'cyan',
                modeRef.current === 'timetrial'
                  ? `${t.combo}× Combo · +3.5s Time`
                  : `${t.combo}× Combo · Velocity Surge`
              );
            }
          } else if (e.kind === 'shield') {
            e.active = false;
            t.shield = Math.min(t.maxShield, t.shield + 40);
            t.score += 150 * t.combo;
            live.shieldFlash = 0.85;
            audioRef.current?.playPowerup('shield');
            pushCallout('AEGIS SHIELD +40', 'cyan', 'Deflector array reinforced');
          } else if (e.kind === 'magnet') {
            e.active = false;
            t.magnetTime = 8.0 + magnetLvl * 1.5;
            t.score += 150 * t.combo;
            audioRef.current?.playPowerup('magnet');
            pushCallout('FLUX MAGNET ACTIVE', 'violet', `${t.magnetTime.toFixed(0)}s magnetic collection`);
          } else if (e.kind === 'chrono') {
            e.active = false;
            t.chronoTime = 6.0;
            t.score += 150 * t.combo;
            audioRef.current?.playPowerup('chrono');
            pushCallout('CHRONO DILATION', 'emerald', 'Time slowed for 6s');
          } else if (e.kind === 'repair') {
            e.active = false;
            t.hull = Math.min(t.maxHull, t.hull + 35);
            t.score += 150 * t.combo;
            audioRef.current?.playPowerup('repair');
            pushCallout('HULL NANITES +35', 'emerald', 'Structural integrity restored');
          } else if (e.kind === 'mine' || e.kind === 'drone') {
            e.active = false;
            spawnExplosion(e.pos, 6.2, 0, 0.72);
            if (modeRef.current !== 'freeflight') {
              if (isBarrelRolling) {
                audioRef.current?.playMineExplosion();
                pushCallout('ROLL DEFLECT +250', 'cyan', 'Hazard deflected!');
                t.score += 250 * t.combo;
              } else {
                sim.shieldRegenDelay = 3.5;
                const dmg = e.kind === 'drone' ? 38 : 34;
                if (t.shield > 0) {
                  const absorbed = Math.min(t.shield, dmg);
                  t.shield -= absorbed;
                  const overflow = dmg - absorbed;
                  if (overflow > 0) t.hull = Math.max(0, t.hull - overflow);
                  live.shieldFlash = 1.0;
                  audioRef.current?.playMineExplosion();
                  pushCallout(
                    e.kind === 'drone' ? 'DRONE COLLISION' : 'MINE DETONATION',
                    'crimson',
                    'Shield absorbed impact'
                  );
                } else {
                  t.hull = Math.max(0, t.hull - dmg);
                  live.damageFlash = 1.0;
                  audioRef.current?.playMineExplosion();
                  pushCallout('DIRECT IMPACT', 'crimson', `-${dmg} Hull Integrity`);
                }
                t.combo = 1;
                t.comboTimer = 0;
                if (t.hull <= 0) {
                  finalizeRun('destroyed');
                  animId = requestAnimationFrame(step);
                  return;
                }
              }
            }
          }
        }
      }

      t.activeBoss = activeBossInfo;

      live.shieldFlash = Math.max(0, live.shieldFlash - rawDt * 2.8);
      live.damageFlash = Math.max(0, live.damageFlash - rawDt * 2.5);
      live.muzzleFlash = Math.max(0, live.muzzleFlash - rawDt * 7.5);

      audioRef.current?.updateFlightEngine(Math.min(1, curSpeed / 48), live.boostLevel, true);

      sim.uiSyncAccum += rawDt;
      if (sim.uiSyncAccum >= 0.05) {
        sim.uiSyncAccum = 0;
        setTelemetry({ ...t });
      }

      animId = requestAnimationFrame(step);
    };

    animId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animId);
  }, [finalizeRun, firePulseCannon, pushCallout, spawnExplosion, spawnNextWave]);

  const setVirtualInput = useCallback(
    (patch: Partial<{ pitch: number; yaw: number; boost: boolean; fire: boolean }>) => {
      virtualInputRef.current = { ...virtualInputRef.current, ...patch };
    },
    []
  );

  const toggleSound = useCallback(() => {
    audioRef.current?.init();
    setSettings((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, []);

  const endMissionEarly = useCallback(() => {
    finalizeRun('ended');
  }, [finalizeRun]);

  return {
    screen,
    setScreen,
    sectorId,
    selectSector,
    mode,
    setMode,
    viewMode,
    setViewMode,
    photoMode,
    setPhotoMode,
    saveData,
    settings,
    updateSettings,
    applyGraphicsPreset,
    telemetry,
    callouts,
    runSummary,
    liveStateRef,
    isInspectorOpen,
    setIsInspectorOpen,
    isGuideOpen,
    setIsGuideOpen,
    launchMission,
    firePulseCannon,
    fireHomingMissile,
    triggerBarrelRoll,
    triggerEmpShockwave,
    unlockOrEquipChassis,
    equipLivery,
    purchaseUpgrade,
    setVirtualInput,
    toggleSound,
    endMissionEarly,
  };
}
