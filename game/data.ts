import heliosImg from '../src/assets/images/sector_helios_monoliths_1797099543110.jpg';
import cryoImg from '../src/assets/images/sector_cryo_vaults_1797099543317.jpg';
import calderaImg from '../src/assets/images/sector_ember_caldera_1797099543938.jpg';
import {
  AchievementDef,
  SectorDef,
  ShipChassisDef,
  ShipLiveryDef,
  UpgradeDef,
} from './types';

export const SECTORS: SectorDef[] = [
  {
    id: 'helios',
    index: 0,
    name: 'Helios Monoliths',
    subtitle: 'Sunlit Basalt Arches',
    difficulty: 'Standard',
    description:
      'Wide stepped sandstone canyons bridged by monumental stone arches under golden twilight scatter.',
    image: heliosImg,
    accentHex: '#F59E0B',
    defaultSunElevation: 0.24,
    defaultFogDensity: 0.9,
    mineDensity: 0.75,
    speedScale: 1.0,
  },
  {
    id: 'cryo',
    index: 1,
    name: 'Cryo Vaults',
    subtitle: 'Glacial Crystalline Chasm',
    difficulty: 'Elevated',
    description:
      'High-walled obsidian and ice corridors with suspended crystal spires and tight precision gates.',
    image: cryoImg,
    accentHex: '#06B6D4',
    defaultSunElevation: 0.36,
    defaultFogDensity: 1.05,
    mineDensity: 1.05,
    speedScale: 1.12,
  },
  {
    id: 'caldera',
    index: 2,
    name: 'Ember Caldera',
    subtitle: 'Volcanic Hex Spires',
    difficulty: 'Extreme',
    description:
      'Jagged volcanic monoliths rising over glowing magma fissures with dense plasma minefields.',
    image: calderaImg,
    accentHex: '#EF4444',
    defaultSunElevation: 0.16,
    defaultFogDensity: 1.15,
    mineDensity: 1.35,
    speedScale: 1.24,
  },
];

export const SHIP_CHASSIS: ShipChassisDef[] = [
  {
    id: 'valkyrie',
    name: 'Valkyrie Mk-I',
    role: 'Balanced Interceptor',
    description:
      'Swept-delta scout frame engineered for crisp canyon banking and steady high-speed cruising.',
    cost: 0,
    shaderStyle: 0,
    stats: { speed: 74, handling: 78, shield: 70, magnet: 62 },
    modifiers: {
      speedMult: 1.0,
      handlingMult: 1.0,
      maxShieldBonus: 0,
      maxHullBonus: 0,
      magnetRadiusBonus: 0,
      overdriveGainMult: 1.0,
    },
  },
  {
    id: 'bastion',
    name: 'Aegis Bastion',
    role: 'Twin-Hull Vanguard',
    description:
      'Reinforced twin-boom hull housing expanded shield capacitors built to survive dense minefields.',
    cost: 650,
    shaderStyle: 1,
    stats: { speed: 68, handling: 70, shield: 96, magnet: 72 },
    modifiers: {
      speedMult: 0.96,
      handlingMult: 0.94,
      maxShieldBonus: 45,
      maxHullBonus: 30,
      magnetRadiusBonus: 1.5,
      overdriveGainMult: 1.1,
    },
  },
  {
    id: 'zephyr',
    name: 'Zephyr Dart',
    role: 'Forward-Swept Racer',
    description:
      'Needle-nose canyon racer with forward-swept aero foils tuned for razor-sharp turns and Time Trial records.',
    cost: 1200,
    shaderStyle: 2,
    stats: { speed: 96, handling: 95, shield: 64, magnet: 66 },
    modifiers: {
      speedMult: 1.2,
      handlingMult: 1.22,
      maxShieldBonus: -10,
      maxHullBonus: 0,
      magnetRadiusBonus: 0.8,
      overdriveGainMult: 1.15,
    },
  },
  {
    id: 'sovereign',
    name: 'Nova Sovereign',
    role: 'Tri-Wing Experimental',
    description:
      'Flagship three-fin orbital frame featuring an expanded flux collector and rapid EMP Overdrive recharge.',
    cost: 2200,
    shaderStyle: 3,
    stats: { speed: 90, handling: 88, shield: 86, magnet: 98 },
    modifiers: {
      speedMult: 1.14,
      handlingMult: 1.12,
      maxShieldBonus: 25,
      maxHullBonus: 15,
      magnetRadiusBonus: 4.5,
      overdriveGainMult: 1.45,
    },
  },
];

export const SHIP_LIVERIES: ShipLiveryDef[] = [
  {
    id: 'titanium',
    name: 'Titanium Slate',
    primaryHex: '#94A3B8',
    accentHex: '#F59E0B',
    primaryRgb: [0.52, 0.57, 0.65],
    secondaryRgb: [0.14, 0.17, 0.23],
    accentRgb: [1.0, 0.62, 0.12],
  },
  {
    id: 'solar',
    name: 'Solar Gold',
    primaryHex: '#F59E0B',
    accentHex: '#22D3EE',
    primaryRgb: [0.85, 0.58, 0.16],
    secondaryRgb: [0.16, 0.13, 0.11],
    accentRgb: [0.18, 0.86, 1.0],
  },
  {
    id: 'cobalt',
    name: 'Cobalt Carbon',
    primaryHex: '#38BDF8',
    accentHex: '#FBBF24',
    primaryRgb: [0.18, 0.48, 0.78],
    secondaryRgb: [0.09, 0.12, 0.19],
    accentRgb: [1.0, 0.76, 0.22],
  },
  {
    id: 'crimson',
    name: 'Crimson Oxide',
    primaryHex: '#EF4444',
    accentHex: '#FDE047',
    primaryRgb: [0.76, 0.2, 0.2],
    secondaryRgb: [0.15, 0.12, 0.14],
    accentRgb: [1.0, 0.85, 0.28],
  },
];

export const UPGRADES: UpgradeDef[] = [
  {
    key: 'thrusters',
    name: 'Thruster Core',
    summary: 'Boosts cruising velocity, afterburner thrust, and boost recharge speed.',
    effectPerLevel: '+8% Speed & +15% Boost Regen',
    costs: [250, 500, 900, 1500],
  },
  {
    key: 'shields',
    name: 'Shield Capacitor',
    summary: 'Expands deflector shield capacity and accelerates passive regeneration.',
    effectPerLevel: '+20 Max Shield & Faster Regen',
    costs: [250, 500, 900, 1500],
  },
  {
    key: 'cannon',
    name: 'Pulse Array',
    summary: 'Increases Pulse Cannon fire cadence and plasma projectile velocity.',
    effectPerLevel: '+18% Fire Rate & Bolt Velocity',
    costs: [200, 450, 850, 1400],
  },
  {
    key: 'magnet',
    name: 'Flux Collector',
    summary: 'Widens passive pickup pull radius and extends Flux Magnet duration.',
    effectPerLevel: '+1.6m Pull Range & +1.5s Magnet',
    costs: [200, 450, 850, 1400],
  },
];

export const ITEM_CODEX = [
  {
    kind: 'core' as const,
    name: 'Solar Core',
    colorHex: '#F59E0B',
    tag: 'Primary Collectible',
    effect: '+100 pts (× Combo), restores +6% Overdrive energy, awards Solar Credits.',
  },
  {
    kind: 'ring' as const,
    name: 'Hyper Ring',
    colorHex: '#22D3EE',
    tag: 'Velocity Gate',
    effect: '+300 pts, increments Combo, triggers a 2.5s Velocity Surge, and adds +3.5s in Time Trial.',
  },
  {
    kind: 'shield' as const,
    name: 'Aegis Shield Cell',
    colorHex: '#38BDF8',
    tag: 'Defensive Pickup',
    effect: 'Restores +40 Shield Integrity immediately and projects a reinforced deflector aura.',
  },
  {
    kind: 'magnet' as const,
    name: 'Flux Magnet',
    colorHex: '#A78BFA',
    tag: 'Utility Power-Up',
    effect: 'Magnetically pulls all Solar Cores and nearby pickups straight to your hull for 8 seconds.',
  },
  {
    kind: 'chrono' as const,
    name: 'Chrono Core',
    colorHex: '#34D399',
    tag: 'Time Dilation',
    effect: 'Slows world hazards and Time Trial countdown by 45% for 6 seconds while keeping sharp steering.',
  },
  {
    kind: 'repair' as const,
    name: 'Hull Nanites',
    colorHex: '#4ADE80',
    tag: 'Hull Restoration',
    effect: 'Repairs +35 Hull Integrity to keep high-score Arcade runs alive.',
  },
  {
    kind: 'mine' as const,
    name: 'Plasma Mine',
    colorHex: '#EF4444',
    tag: 'Drifting Hazard',
    effect: 'Deals heavy shield/hull damage on impact. Destroy with Pulse Cannon (Click / F) or EMP (E) for +200 pts.',
  },
  {
    kind: 'drone' as const,
    name: 'Sentinel Drone',
    colorHex: '#FB7185',
    tag: 'Aerial Interceptor',
    effect: 'Agile patrolling combat drone. Lock on and fire a Homing Seeker Missile (Right-Click / Q) for +400 pts.',
  },
  {
    kind: 'boss' as const,
    name: 'Guardian Dreadnought',
    colorHex: '#F97316',
    tag: 'Sector Boss',
    effect: 'Colossal armored monolith core encountered deep in Arcade sectors. Shatter it with missiles & cannons for +2,500 pts.',
  },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_flight',
    title: 'First Launch',
    description: 'Complete your first canyon flight run.',
    rewardCredits: 150,
  },
  {
    id: 'ring_runner',
    title: 'Ring Runner',
    description: 'Thread 6 Hyper Rings in a single run.',
    rewardCredits: 250,
  },
  {
    id: 'mine_sweeper',
    title: 'Mine Sweeper',
    description: 'Destroy 8 hostile targets in a single run.',
    rewardCredits: 300,
  },
  {
    id: 'canyon_skimmer',
    title: 'Canyon Skimmer',
    description: 'Trigger 5 Near-Miss wall skims in one run.',
    rewardCredits: 300,
  },
  {
    id: 'combo_ace',
    title: 'Combo Ace',
    description: 'Reach a 6× Combo multiplier.',
    rewardCredits: 350,
  },
  {
    id: 'boss_slayer',
    title: 'Dreadnought Slayer',
    description: 'Destroy a Sector Guardian Dreadnought boss.',
    rewardCredits: 600,
  },
  {
    id: 'deep_voyager',
    title: 'Deep Voyager',
    description: 'Fly over 2,500 meters in a single mission.',
    rewardCredits: 400,
  },
  {
    id: 'collector_elite',
    title: 'Core Harvester',
    description: 'Collect 100 Solar Cores across all runs.',
    rewardCredits: 450,
  },
];

export const getSectorById = (id: string): SectorDef =>
  SECTORS.find((s) => s.id === id) ?? SECTORS[0];

export const getChassisById = (id: string): ShipChassisDef =>
  SHIP_CHASSIS.find((c) => c.id === id) ?? SHIP_CHASSIS[0];

export const getLiveryById = (id: string): ShipLiveryDef =>
  SHIP_LIVERIES.find((l) => l.id === id) ?? SHIP_LIVERIES[0];
