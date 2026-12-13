import { PilotSaveData, RenderSettings, ShipChassisId, ShipLiveryId, UpgradeKey } from './types';

const SAVE_STORAGE_KEY = 'solaris_drift_save_v1';
const SETTINGS_STORAGE_KEY = 'solaris_drift_settings_v1';

export const DEFAULT_SAVE_DATA: PilotSaveData = {
  credits: 300, // Starter grant so players/recruiters can try an upgrade right away
  unlockedChassis: ['valkyrie'],
  equippedChassis: 'valkyrie',
  equippedLivery: 'titanium',
  upgrades: {
    thrusters: 0,
    shields: 0,
    cannon: 0,
    magnet: 0,
  },
  highScores: {},
  stats: {
    totalRuns: 0,
    totalDistance: 0,
    totalCores: 0,
    totalRings: 0,
    totalMinesDestroyed: 0,
    totalNearMisses: 0,
    bestCombo: 1,
  },
  unlockedAchievements: [],
};

export const DEFAULT_RENDER_SETTINGS: RenderSettings = {
  graphicsPreset: 'ultra',
  resolutionScale: 0.85,
  bloomIntensity: 0.85,
  volumetricRays: true,
  chromaticAberration: true,
  fov: 76,
  sunElevation: 0.24,
  fogDensity: 0.9,
  showFps: false,
  autoCruise: true,
  invertPitch: false,
  mouseSteer: true,
  sensitivity: 1.0,
  soundEnabled: true,
  masterVolume: 0.6,
};

export function loadPilotSave(): PilotSaveData {
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE_DATA };
    const parsed = JSON.parse(raw) as Partial<PilotSaveData>;
    return {
      credits: typeof parsed.credits === 'number' ? parsed.credits : DEFAULT_SAVE_DATA.credits,
      unlockedChassis: Array.isArray(parsed.unlockedChassis) && parsed.unlockedChassis.length > 0
        ? (parsed.unlockedChassis as ShipChassisId[])
        : ['valkyrie'],
      equippedChassis: (parsed.equippedChassis as ShipChassisId) || 'valkyrie',
      equippedLivery: (parsed.equippedLivery as ShipLiveryId) || 'titanium',
      upgrades: {
        thrusters: parsed.upgrades?.thrusters ?? 0,
        shields: parsed.upgrades?.shields ?? 0,
        cannon: parsed.upgrades?.cannon ?? 0,
        magnet: parsed.upgrades?.magnet ?? 0,
      },
      highScores: parsed.highScores && typeof parsed.highScores === 'object' ? parsed.highScores : {},
      stats: {
        ...DEFAULT_SAVE_DATA.stats,
        ...(parsed.stats || {}),
      },
      unlockedAchievements: Array.isArray(parsed.unlockedAchievements)
        ? parsed.unlockedAchievements
        : [],
    };
  } catch {
    return { ...DEFAULT_SAVE_DATA };
  }
}

export function persistPilotSave(data: PilotSaveData): void {
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors in restricted sandboxes
  }
}

export function loadRenderSettings(): RenderSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_RENDER_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<RenderSettings>;
    return {
      ...DEFAULT_RENDER_SETTINGS,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_RENDER_SETTINGS };
  }
}

export function persistRenderSettings(settings: RenderSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export function getHighScoreKey(sectorId: string, mode: string): string {
  return `${sectorId}_${mode}`;
}

export function getUpgradeLevel(save: PilotSaveData, key: UpgradeKey): number {
  return Math.max(0, Math.min(4, save.upgrades[key] ?? 0));
}
