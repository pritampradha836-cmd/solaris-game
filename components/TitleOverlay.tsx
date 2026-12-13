import React from 'react';
import { BookOpen, Play, SlidersHorizontal, Volume2, VolumeX, Wrench } from 'lucide-react';
import { getChassisById, SECTORS } from '../game/data';
import { getHighScoreKey } from '../game/storage';
import { GameMode, PilotSaveData, RenderSettings, SectorId } from '../game/types';

interface TitleOverlayProps {
  sectorId: SectorId;
  mode: GameMode;
  saveData: PilotSaveData;
  settings: RenderSettings;
  onSelectSector: (id: SectorId) => void;
  onSelectMode: (mode: GameMode) => void;
  onLaunch: () => void;
  onOpenHangar: () => void;
  onOpenGuide: () => void;
  onOpenInspector: () => void;
  onToggleSound: () => void;
}

const MODES: { id: GameMode; label: string; hint: string }[] = [
  { id: 'arcade', label: 'Arcade Run', hint: 'Escalating minefields, Sentinel Drones & Sector Dreadnoughts' },
  { id: 'timetrial', label: 'Time Trial', hint: '60s clock — thread Hyper Rings for bonus seconds' },
  { id: 'freeflight', label: 'Free Flight', hint: 'Zero-damage canyon flight & HDR photo showcase' },
];

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  sectorId,
  mode,
  saveData,
  settings,
  onSelectSector,
  onSelectMode,
  onLaunch,
  onOpenHangar,
  onOpenGuide,
  onOpenInspector,
  onToggleSound,
}) => {
  const bestScore = saveData.highScores[getHighScoreKey(sectorId, mode)] ?? 0;
  const equippedChassis = getChassisById(saveData.equippedChassis);
  const currentModeInfo = MODES.find((m) => m.id === mode) ?? MODES[0];

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between overflow-y-auto bg-gradient-to-r from-[#06080E]/92 via-[#06080E]/68 to-[#06080E]/35">
      {/* Top Bar: Clean 3-Zone Navigation Contract */}
      <header className="w-full max-w-[1320px] mx-auto px-6 sm:px-10 py-5 flex items-center justify-between gap-8">
        <div className="font-display text-lg font-bold tracking-wider text-white whitespace-nowrap shrink-0">
          SOLARIS DRIFT
        </div>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
          <button
            type="button"
            onClick={onOpenHangar}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Craft Hangar
          </button>
          <button
            type="button"
            onClick={onOpenGuide}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Field Guide
          </button>
          <button
            type="button"
            onClick={onOpenInspector}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Engine Inspector
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            {settings.soundEnabled ? (
              <>
                <Volume2 className="w-4 h-4 text-slate-300" />
                <span>Audio On</span>
              </>
            ) : (
              <>
                <VolumeX className="w-4 h-4 text-slate-500" />
                <span>Muted</span>
              </>
            )}
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenHangar}
            className="px-4 py-2 text-xs font-semibold text-slate-100 bg-[#0E1422]/90 hover:bg-slate-800 border border-white/15 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Hangar · {saveData.credits.toLocaleString()} CR
          </button>
        </div>
      </header>

      {/* Main Content Stage */}
      <main className="w-full max-w-[1320px] mx-auto px-6 sm:px-10 py-4 my-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
          {/* Left Focal Column: Title, Mode, Primary CTA */}
          <div className="lg:col-span-6 space-y-6">
            <div className="space-y-3">
              <div className="text-xs font-medium text-amber-400 tracking-wide">
                WebGL2 HDR PBR Raymarched Flight Engine
              </div>
              <h1
                className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold text-white tracking-tight leading-[1.05]"
                style={{ textWrap: 'balance' }}
              >
                Carve the Monolith Canyons at Full Burn
              </h1>
              <p className="text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
                Lock homing seeker missiles onto Sentinel Drones and Sector Dreadnoughts, barrel
                roll through volumetric sun-lit canyons, and customize your starfighter in full HDR.
              </p>
            </div>

            {/* Mode Segmented Control */}
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1 p-1 bg-[#0B0F19]/85 backdrop-blur-md border border-white/10 rounded-lg">
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMode(m.id)}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      mode === m.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-400">{currentModeInfo.hint}</p>
            </div>

            {/* Primary CTA + Secondary Utilities */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onLaunch}
                className="px-7 py-3.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm tracking-wide rounded-lg transition-all flex items-center gap-2.5 shadow-lg shadow-amber-500/20 whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Launch Mission</span>
              </button>

              <button
                type="button"
                onClick={onOpenHangar}
                className="px-5 py-3.5 bg-[#0B0F19]/80 hover:bg-slate-800/90 border border-white/15 text-slate-100 font-medium text-sm rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Wrench className="w-4 h-4 text-amber-400" />
                <span>Craft Hangar</span>
              </button>

              <button
                type="button"
                onClick={onOpenGuide}
                className="px-4 py-3.5 bg-[#0B0F19]/65 hover:bg-slate-800/80 border border-white/10 text-slate-300 hover:text-white font-medium text-sm rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-4 h-4" />
                <span>Controls & Items</span>
              </button>
            </div>

            {/* Unboxed Pilot Metadata Strip */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-400 pt-2 border-t border-white/10">
              <span>
                Craft: <strong className="text-slate-200 font-medium">{equippedChassis.name}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Sector Best:{' '}
                <strong className="font-mono-tabular text-amber-300 font-semibold">
                  {bestScore > 0 ? bestScore.toLocaleString() : 'No Record'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Achievements:{' '}
                <strong className="font-mono-tabular text-slate-200">
                  {saveData.unlockedAchievements.length} / 8
                </strong>
              </span>
            </div>
          </div>

          {/* Right Column: Sector Selection Cards with Generated 16:9 Artwork */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-200 tracking-wide">
                Select Flight Sector
              </h2>
              <button
                type="button"
                onClick={onOpenInspector}
                className="md:hidden text-xs text-slate-400 hover:text-white flex items-center gap-1"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Inspector</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {SECTORS.map((sec) => {
                const isSelected = sec.id === sectorId;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => onSelectSector(sec.id)}
                    className={`group text-left rounded-lg overflow-hidden border transition-all bg-[#0B0F19]/85 backdrop-blur-md ${
                      isSelected
                        ? 'border-amber-400 ring-1 ring-amber-400/50'
                        : 'border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="relative aspect-video w-full bg-slate-900 overflow-hidden">
                      <img
                        src={sec.image}
                        alt={sec.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F19] via-[#0B0F19]/25 to-transparent" />
                    </div>
                    <div className="p-3 space-y-1">
                      <div className="font-display text-sm font-bold text-white leading-snug">
                        {sec.name}
                      </div>
                      <div className="text-xs text-slate-400">
                        {sec.subtitle} · {sec.difficulty}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </main>

      {/* Quiet Footer Strip */}
      <footer className="w-full max-w-[1320px] mx-auto px-6 sm:px-10 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
        <div>
          Mouse / Arrows to steer · Shift to boost · Click / F cannons · Right-Click / Q missiles · R roll · H photo
        </div>
        <div className="font-mono-tabular">WebGL2 HDR Bloom · Cook-Torrance PBR · Web Audio</div>
      </footer>
    </div>
  );
};
