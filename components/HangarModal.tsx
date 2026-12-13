import React, { useState } from 'react';
import { Award, Check, Lock, X } from 'lucide-react';
import {
  ACHIEVEMENTS,
  getChassisById,
  SECTORS,
  SHIP_CHASSIS,
  SHIP_LIVERIES,
  UPGRADES,
} from '../game/data';
import { getHighScoreKey, getUpgradeLevel } from '../game/storage';
import { PilotSaveData, ShipChassisId, ShipLiveryId, UpgradeKey } from '../game/types';
import { StarfighterCanvas } from './StarfighterCanvas';

interface HangarModalProps {
  saveData: PilotSaveData;
  onClose: () => void;
  onUnlockOrEquipChassis: (id: ShipChassisId) => void;
  onEquipLivery: (id: ShipLiveryId) => void;
  onPurchaseUpgrade: (key: UpgradeKey) => void;
}

type HangarTab = 'chassis' | 'upgrades' | 'livery' | 'record';

export const HangarModal: React.FC<HangarModalProps> = ({
  saveData,
  onClose,
  onUnlockOrEquipChassis,
  onEquipLivery,
  onPurchaseUpgrade,
}) => {
  const [tab, setTab] = useState<HangarTab>('chassis');
  const [previewChassisId, setPreviewChassisId] = useState<ShipChassisId>(saveData.equippedChassis);

  const previewChassis = getChassisById(previewChassisId);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 bg-[#06080E]/82 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Craft Hangar"
    >
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col bg-[#0B0F19] border border-white/15 rounded-xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-5">
            <h2 className="font-display text-xl font-bold text-white">Craft Hangar</h2>
            <div className="text-sm text-amber-400 font-mono-tabular font-semibold">
              {saveData.credits.toLocaleString()} Solar Credits
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Hangar"
            className="h-9 w-9 flex items-center justify-center rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Grid: Left 3D Turntable Preview, Right Interactive Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-0 overflow-hidden">
          {/* Left: Live 3D Raymarched Starfighter Turntable */}
          <div className="lg:col-span-5 flex flex-col justify-between p-5 border-b lg:border-b-0 lg:border-r border-white/10 bg-gradient-to-b from-[#0E1525] to-[#080B13]">
            <div className="relative w-full h-56 sm:h-64 lg:h-72 rounded-lg overflow-hidden border border-white/10 bg-[#060911]">
              <StarfighterCanvas
                chassisId={previewChassisId}
                liveryId={saveData.equippedLivery}
                showcaseMode={true}
              />
              <div className="absolute bottom-3 left-3 text-xs text-slate-400 pointer-events-none">
                Drag to Orbit · Real-Time PBR Studio Preview
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <div className="font-display text-lg font-bold text-white">
                  {previewChassis.name}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">{previewChassis.role}</div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                {[
                  { label: 'Top Speed', value: previewChassis.stats.speed },
                  { label: 'Handling', value: previewChassis.stats.handling },
                  { label: 'Deflector Shield', value: previewChassis.stats.shield },
                  { label: 'Flux Collector', value: previewChassis.stats.magnet },
                ].map((stat) => (
                  <div key={stat.label}>
                    <div className="flex justify-between text-slate-300 mb-1">
                      <span>{stat.label}</span>
                      <span className="font-mono-tabular text-slate-200">{stat.value}</span>
                    </div>
                    <div className="h-1.5 bg-slate-800 rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-amber-400 transition-all duration-200"
                        style={{ width: `${stat.value}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Tabs & Shop Content */}
          <div className="lg:col-span-7 flex flex-col min-h-0">
            <div className="px-6 pt-4 pb-3 border-b border-white/10">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-900 rounded-lg border border-white/10">
                {(
                  [
                    { id: 'chassis', label: 'Starfighters' },
                    { id: 'upgrades', label: 'Upgrades' },
                    { id: 'livery', label: 'Hull Finish' },
                    { id: 'record', label: 'Pilot Record' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      tab === t.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-3">
              {/* TAB 1: CHASSIS */}
              {tab === 'chassis' &&
                SHIP_CHASSIS.map((ship) => {
                  const unlocked = saveData.unlockedChassis.includes(ship.id);
                  const equipped = saveData.equippedChassis === ship.id;
                  const canAfford = saveData.credits >= ship.cost;
                  const isPreviewing = previewChassisId === ship.id;

                  return (
                    <div
                      key={ship.id}
                      onMouseEnter={() => setPreviewChassisId(ship.id)}
                      onClick={() => setPreviewChassisId(ship.id)}
                      className={`p-4 rounded-lg border transition-colors cursor-pointer ${
                        isPreviewing
                          ? 'bg-slate-800/70 border-amber-400/60'
                          : 'bg-[#0E1422]/80 border-white/10 hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-display text-base font-bold text-white">
                              {ship.name}
                            </span>
                            <span className="text-xs text-slate-400">· {ship.role}</span>
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed">
                            {ship.description}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewChassisId(ship.id);
                            onUnlockOrEquipChassis(ship.id);
                          }}
                          disabled={!unlocked && !canAfford}
                          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                            equipped
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                              : unlocked
                                ? 'bg-slate-700 hover:bg-slate-600 text-white'
                                : canAfford
                                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                  : 'bg-slate-800/80 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {equipped ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Equipped</span>
                            </>
                          ) : unlocked ? (
                            <span>Equip</span>
                          ) : (
                            <>
                              <Lock className="w-3.5 h-3.5" />
                              <span className="font-mono-tabular">
                                Unlock · {ship.cost.toLocaleString()} CR
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}

              {/* TAB 2: UPGRADES */}
              {tab === 'upgrades' &&
                UPGRADES.map((upg) => {
                  const lvl = getUpgradeLevel(saveData, upg.key);
                  const isMax = lvl >= 4;
                  const cost = isMax ? 0 : upg.costs[lvl];
                  const canAfford = !isMax && saveData.credits >= cost;

                  return (
                    <div
                      key={upg.key}
                      className="p-4 rounded-lg border border-white/10 bg-[#0E1422]/80 flex items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="font-display text-sm font-bold text-white">
                            {upg.name}
                          </span>
                          <span className="text-xs font-mono-tabular text-amber-400">
                            Level {lvl} / 4
                          </span>
                        </div>
                        <p className="text-xs text-slate-300">{upg.summary}</p>
                        <div className="text-xs text-slate-400">{upg.effectPerLevel}</div>
                        <div className="flex gap-1.5 pt-1">
                          {[0, 1, 2, 3].map((step) => (
                            <div
                              key={step}
                              className={`h-1.5 flex-1 rounded-sm ${
                                step < lvl ? 'bg-amber-400' : 'bg-slate-800'
                              }`}
                            />
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onPurchaseUpgrade(upg.key)}
                        disabled={isMax || !canAfford}
                        className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          isMax
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 cursor-default'
                            : canAfford
                              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {isMax ? 'Maxed' : `Upgrade · ${cost} CR`}
                      </button>
                    </div>
                  );
                })}

              {/* TAB 3: HULL FINISH / LIVERY */}
              {tab === 'livery' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {SHIP_LIVERIES.map((liv) => {
                    const active = saveData.equippedLivery === liv.id;
                    return (
                      <button
                        key={liv.id}
                        type="button"
                        onClick={() => onEquipLivery(liv.id)}
                        className={`p-4 rounded-lg border text-left transition-colors ${
                          active
                            ? 'bg-slate-800/80 border-amber-400'
                            : 'bg-[#0E1422]/80 border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-3">
                          <span className="font-display text-sm font-bold text-white">
                            {liv.name}
                          </span>
                          {active && <Check className="w-4 h-4 text-amber-400" />}
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className="h-5 w-12 rounded-sm border border-white/15"
                            style={{ backgroundColor: liv.primaryHex }}
                          />
                          <span
                            className="h-5 w-6 rounded-sm border border-white/15"
                            style={{ backgroundColor: liv.accentHex }}
                          />
                          <span className="text-xs text-slate-400 ml-auto">
                            {active ? 'Equipped' : 'Select'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* TAB 4: PILOT RECORD & ACHIEVEMENTS */}
              {tab === 'record' && (
                <div className="space-y-5">
                  {/* Career Summary */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: 'Missions', value: saveData.stats.totalRuns },
                      { label: 'Distance', value: `${saveData.stats.totalDistance.toLocaleString()} m` },
                      { label: 'Solar Cores', value: saveData.stats.totalCores },
                      { label: 'Mines Cleared', value: saveData.stats.totalMinesDestroyed },
                    ].map((s) => (
                      <div
                        key={s.label}
                        className="p-3 rounded-lg bg-[#0E1422] border border-white/10"
                      >
                        <div className="text-xs text-slate-400">{s.label}</div>
                        <div className="font-display text-lg font-bold text-white font-mono-tabular mt-1">
                          {s.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Sector High Scores */}
                  <div>
                    <h3 className="text-xs font-semibold text-slate-300 mb-2">
                      Personal Best Scores
                    </h3>
                    <div className="divide-y divide-white/10 border border-white/10 rounded-lg bg-[#0E1422]">
                      {SECTORS.map((sec) => {
                        const arc = saveData.highScores[getHighScoreKey(sec.id, 'arcade')] ?? 0;
                        const tt = saveData.highScores[getHighScoreKey(sec.id, 'timetrial')] ?? 0;
                        return (
                          <div
                            key={sec.id}
                            className="px-4 py-2.5 flex items-center justify-between text-xs"
                          >
                            <span className="font-medium text-white">{sec.name}</span>
                            <div className="flex items-center gap-5 font-mono-tabular">
                              <span className="text-slate-300">
                                Arcade: <strong className="text-amber-300">{arc.toLocaleString()}</strong>
                              </span>
                              <span className="text-slate-300">
                                Time Trial: <strong className="text-cyan-300">{tt.toLocaleString()}</strong>
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Achievements */}
                  <div>
                    <h3 className="text-xs font-semibold text-slate-300 mb-2">
                      Pilot Achievements ({saveData.unlockedAchievements.length} / {ACHIEVEMENTS.length})
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {ACHIEVEMENTS.map((ach) => {
                        const unlocked = saveData.unlockedAchievements.includes(ach.id);
                        return (
                          <div
                            key={ach.id}
                            className={`p-3 rounded-lg border ${
                              unlocked
                                ? 'bg-amber-500/10 border-amber-400/35'
                                : 'bg-[#0E1422]/60 border-white/10 opacity-65'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <Award
                                  className={`w-4 h-4 ${
                                    unlocked ? 'text-amber-400' : 'text-slate-500'
                                  }`}
                                />
                                <span className="text-xs font-semibold text-white">
                                  {ach.title}
                                </span>
                              </div>
                              <span className="text-xs font-mono-tabular text-amber-300">
                                +{ach.rewardCredits} CR
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 mt-1">{ach.description}</p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
