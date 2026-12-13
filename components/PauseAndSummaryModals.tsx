import React from 'react';
import { Award, Play, RotateCcw, Wrench } from 'lucide-react';
import { getSectorById } from '../game/data';
import { RunSummary } from '../game/types';

interface PauseOverlayProps {
  onResume: () => void;
  onRestart: () => void;
  onEndMission: () => void;
  onOpenGuide: () => void;
  onOpenInspector: () => void;
}

export const PauseOverlay: React.FC<PauseOverlayProps> = ({
  onResume,
  onRestart,
  onEndMission,
  onOpenGuide,
  onOpenInspector,
}) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#06080E]/78 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Mission Paused"
    >
      <div className="w-full max-w-sm bg-[#0B0F19] border border-white/15 rounded-xl p-6 space-y-5 shadow-2xl">
        <div className="text-center space-y-1">
          <h2 className="font-display text-2xl font-bold text-white">Mission Paused</h2>
          <p className="text-xs text-slate-400">Press Esc or click Resume to continue flying</p>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm transition-colors flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume Flight</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-medium transition-colors flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restart Run</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenGuide}
              className="py-2.5 px-3 rounded-lg bg-[#0E1422] hover:bg-slate-800 border border-white/10 text-slate-300 hover:text-white text-xs font-medium transition-colors"
            >
              Controls & Items
            </button>
            <button
              type="button"
              onClick={onOpenInspector}
              className="py-2.5 px-3 rounded-lg bg-[#0E1422] hover:bg-slate-800 border border-white/10 text-slate-300 hover:text-white text-xs font-medium transition-colors"
            >
              Settings
            </button>
          </div>

          <button
            type="button"
            onClick={onEndMission}
            className="w-full py-2.5 px-4 rounded-lg bg-transparent hover:bg-white/5 border border-white/10 text-slate-400 hover:text-slate-200 text-xs font-medium transition-colors"
          >
            End Mission & Bank Credits
          </button>
        </div>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  summary: RunSummary;
  onFlyAgain: () => void;
  onOpenHangar: () => void;
  onMainMenu: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  summary,
  onFlyAgain,
  onOpenHangar,
  onMainMenu,
}) => {
  const sector = getSectorById(summary.sectorId);
  const headline =
    summary.reason === 'timeup'
      ? 'Time Trial Complete'
      : summary.reason === 'ended'
        ? 'Mission Debrief'
        : 'Hull Breached';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#06080E]/82 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Mission Summary"
    >
      <div className="w-full max-w-lg bg-[#0B0F19] border border-white/15 rounded-xl p-6 sm:p-7 space-y-6 shadow-2xl">
        {/* Header */}
        <div className="text-center space-y-1.5">
          <div className="text-xs text-slate-400">
            {sector.name} ·{' '}
            {summary.mode === 'arcade'
              ? 'Arcade Run'
              : summary.mode === 'timetrial'
                ? 'Time Trial'
                : 'Free Flight'}
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">{headline}</h2>
          <div className="pt-2">
            <div className="font-display text-4xl font-extrabold text-amber-400 font-mono-tabular">
              {summary.score.toLocaleString()}
            </div>
            <div className="text-xs text-slate-300 mt-1">
              {summary.isNewBest
                ? 'New Personal Best Record'
                : summary.previousBest > 0
                  ? `Sector Best: ${summary.previousBest.toLocaleString()}`
                  : 'Mission Score'}
            </div>
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-3 gap-3 text-center">
          {[
            { label: 'Distance', value: `${summary.distanceM.toLocaleString()} m` },
            { label: 'Solar Cores', value: summary.coresCollected },
            { label: 'Hyper Rings', value: summary.ringsPassed },
            {
              label: 'Hostiles Cleared',
              value: summary.minesDestroyed + summary.dronesDestroyed + summary.bossesDestroyed,
            },
            { label: 'Near Misses', value: summary.nearMissCount },
            { label: 'Peak Combo', value: `${summary.bestCombo}×` },
          ].map((m) => (
            <div
              key={m.label}
              className="p-3 rounded-lg bg-[#0E1422] border border-white/10"
            >
              <div className="text-xs text-slate-400">{m.label}</div>
              <div className="font-display text-base font-bold text-white font-mono-tabular mt-0.5">
                {m.value}
              </div>
            </div>
          ))}
        </div>

        {/* Credits Earned + Boss Takedowns + Unlocked Achievements */}
        <div className="p-4 rounded-lg bg-[#0E1422] border border-amber-500/25 space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-200 font-medium">Solar Credits Earned</span>
            <span className="font-display font-bold text-amber-400 font-mono-tabular">
              +{summary.creditsEarned.toLocaleString()} CR
            </span>
          </div>

          {(summary.dronesDestroyed > 0 || summary.bossesDestroyed > 0) && (
            <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs text-slate-300">
              <span>Combat Breakdown</span>
              <span className="font-mono-tabular text-slate-200">
                {summary.minesDestroyed} Mines · {summary.dronesDestroyed} Drones
                {summary.bossesDestroyed > 0
                  ? ` · ${summary.bossesDestroyed} Dreadnought${summary.bossesDestroyed > 1 ? 's' : ''}`
                  : ''}
              </span>
            </div>
          )}

          {summary.newlyUnlockedAchievements.length > 0 && (
            <div className="pt-2.5 border-t border-white/10 space-y-1.5">
              <div className="text-xs font-medium text-amber-300">Achievements Unlocked</div>
              {summary.newlyUnlockedAchievements.map((ach) => (
                <div
                  key={ach.id}
                  className="flex items-center justify-between text-xs text-slate-200"
                >
                  <span className="flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-amber-400" />
                    {ach.title}
                  </span>
                  <span className="font-mono-tabular text-amber-300">+{ach.rewardCredits} CR</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={onFlyAgain}
            className="flex-1 py-3 px-5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Fly Again</span>
          </button>
          <button
            type="button"
            onClick={onOpenHangar}
            className="py-3 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-sm font-medium transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Wrench className="w-4 h-4 text-amber-400" />
            <span>Hangar</span>
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="py-3 px-4 rounded-lg bg-[#0E1422] hover:bg-slate-800 border border-white/10 text-slate-300 hover:text-white text-sm font-medium transition-colors whitespace-nowrap"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};
