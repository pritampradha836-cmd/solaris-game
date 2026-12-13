import React from 'react';
import { X } from 'lucide-react';
import { GraphicsPreset, LiveRenderState, RenderSettings } from '../game/types';

interface EngineInspectorDrawerProps {
  settings: RenderSettings;
  liveStateRef: React.MutableRefObject<LiveRenderState>;
  onUpdateSettings: (patch: Partial<RenderSettings>) => void;
  onApplyPreset: (preset: GraphicsPreset) => void;
  onClose: () => void;
}

export const EngineInspectorDrawer: React.FC<EngineInspectorDrawerProps> = ({
  settings,
  liveStateRef,
  onUpdateSettings,
  onApplyPreset,
  onClose,
}) => {
  const live = liveStateRef.current;

  return (
    <aside
      className="fixed top-0 right-0 bottom-0 z-50 w-full max-w-sm bg-[#0B0F19]/96 backdrop-blur-lg border-l border-white/15 flex flex-col shadow-2xl"
      aria-label="Engine and Flight Settings"
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
        <div>
          <h2 className="font-display text-base font-bold text-white">Engine & Flight Settings</h2>
          <div className="text-xs text-slate-400 font-mono-tabular mt-0.5">
            {live.fps} FPS · {live.frameTimeMs} ms frame
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Settings"
          className="h-9 w-9 flex items-center justify-center rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-6 text-xs">
        {/* Render Quality & HDR Post-Processing */}
        <section className="space-y-3">
          <h3 className="font-display text-xs font-semibold text-amber-400">
            HDR PBR Pipeline & Post-Processing
          </h3>

          <div>
            <div className="flex justify-between text-slate-300 mb-1.5">
              <span>Graphics Quality Preset</span>
              <span className="font-mono-tabular text-amber-300 uppercase">
                {settings.graphicsPreset === 'ultra'
                  ? 'Ultra HDR'
                  : settings.graphicsPreset === 'high'
                    ? 'High'
                    : 'Performance'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'performance', label: 'Performance' },
                  { id: 'high', label: 'High' },
                  { id: 'ultra', label: 'Ultra HDR' },
                ] as { id: GraphicsPreset; label: string }[]
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyPreset(preset.id)}
                  className={`py-2 px-2 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                    settings.graphicsPreset === preset.id
                      ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                      : 'bg-slate-900 border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex justify-between text-slate-300 mb-1">
              <span>Render Resolution Scale</span>
              <span className="font-mono-tabular text-white">
                {Math.round(settings.resolutionScale * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={1.0}
              step={0.05}
              value={settings.resolutionScale}
              onChange={(e) => onUpdateSettings({ resolutionScale: Number(e.target.value) })}
              className="w-full accent-amber-400"
            />
          </div>

          <div>
            <div className="flex justify-between text-slate-300 mb-1">
              <span>HDR Bloom Intensity</span>
              <span className="font-mono-tabular text-white">
                {Math.round(settings.bloomIntensity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.05}
              value={settings.bloomIntensity}
              onChange={(e) => onUpdateSettings({ bloomIntensity: Number(e.target.value) })}
              className="w-full accent-amber-400"
            />
          </div>

          <label className="flex items-center justify-between py-1 cursor-pointer">
            <span className="text-slate-300">Volumetric Sun Shafts (God Rays)</span>
            <input
              type="checkbox"
              checked={settings.volumetricRays}
              onChange={(e) => onUpdateSettings({ volumetricRays: e.target.checked })}
              className="w-4 h-4 accent-amber-400"
            />
          </label>

          <label className="flex items-center justify-between py-1 cursor-pointer">
            <span className="text-slate-300">Afterburner Chromatic Aberration</span>
            <input
              type="checkbox"
              checked={settings.chromaticAberration}
              onChange={(e) => onUpdateSettings({ chromaticAberration: e.target.checked })}
              className="w-4 h-4 accent-amber-400"
            />
          </label>

          <div>
            <div className="flex justify-between text-slate-300 mb-1">
              <span>Camera Field of View</span>
              <span className="font-mono-tabular text-white">{settings.fov}°</span>
            </div>
            <input
              type="range"
              min={64}
              max={96}
              step={1}
              value={settings.fov}
              onChange={(e) => onUpdateSettings({ fov: Number(e.target.value) })}
              className="w-full accent-amber-400"
            />
          </div>

          <div>
            <div className="flex justify-between text-slate-300 mb-1">
              <span>Sun Elevation</span>
              <span className="font-mono-tabular text-white">
                {settings.sunElevation.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0.05}
              max={0.85}
              step={0.01}
              value={settings.sunElevation}
              onChange={(e) => onUpdateSettings({ sunElevation: Number(e.target.value) })}
              className="w-full accent-amber-400"
            />
          </div>

          <div>
            <div className="flex justify-between text-slate-300 mb-1">
              <span>Atmospheric Fog Density</span>
              <span className="font-mono-tabular text-white">
                {settings.fogDensity.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0.35}
              max={1.75}
              step={0.05}
              value={settings.fogDensity}
              onChange={(e) => onUpdateSettings({ fogDensity: Number(e.target.value) })}
              className="w-full accent-amber-400"
            />
          </div>

          <label className="flex items-center justify-between py-1 cursor-pointer">
            <span className="text-slate-300">Show Live FPS Counter</span>
            <input
              type="checkbox"
              checked={settings.showFps}
              onChange={(e) => onUpdateSettings({ showFps: e.target.checked })}
              className="w-4 h-4 accent-amber-400"
            />
          </label>
        </section>

        {/* Flight Controls */}
        <section className="space-y-3 pt-4 border-t border-white/10">
          <h3 className="font-display text-xs font-semibold text-amber-400">Flight Controls</h3>

          <label className="flex items-center justify-between py-1 cursor-pointer">
            <span className="text-slate-300">Auto-Cruise Forward Thrust</span>
            <input
              type="checkbox"
              checked={settings.autoCruise}
              onChange={(e) => onUpdateSettings({ autoCruise: e.target.checked })}
              className="w-4 h-4 accent-amber-400"
            />
          </label>

          <label className="flex items-center justify-between py-1 cursor-pointer">
            <span className="text-slate-300">Cursor Flight Steering</span>
            <input
              type="checkbox"
              checked={settings.mouseSteer}
              onChange={(e) => onUpdateSettings({ mouseSteer: e.target.checked })}
              className="w-4 h-4 accent-amber-400"
            />
          </label>

          <label className="flex items-center justify-between py-1 cursor-pointer">
            <span className="text-slate-300">Invert Pitch Axis</span>
            <input
              type="checkbox"
              checked={settings.invertPitch}
              onChange={(e) => onUpdateSettings({ invertPitch: e.target.checked })}
              className="w-4 h-4 accent-amber-400"
            />
          </label>

          <div>
            <div className="flex justify-between text-slate-300 mb-1">
              <span>Steering Sensitivity</span>
              <span className="font-mono-tabular text-white">
                {settings.sensitivity.toFixed(2)}×
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={1.75}
              step={0.05}
              value={settings.sensitivity}
              onChange={(e) => onUpdateSettings({ sensitivity: Number(e.target.value) })}
              className="w-full accent-amber-400"
            />
          </div>
        </section>

        {/* Audio */}
        <section className="space-y-3 pt-4 border-t border-white/10">
          <h3 className="font-display text-xs font-semibold text-amber-400">Procedural Audio</h3>

          <label className="flex items-center justify-between py-1 cursor-pointer">
            <span className="text-slate-300">Enable Web Audio Synth</span>
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(e) => onUpdateSettings({ soundEnabled: e.target.checked })}
              className="w-4 h-4 accent-amber-400"
            />
          </label>

          <div>
            <div className="flex justify-between text-slate-300 mb-1">
              <span>Master Volume</span>
              <span className="font-mono-tabular text-white">
                {Math.round(settings.masterVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.masterVolume}
              onChange={(e) => onUpdateSettings({ masterVolume: Number(e.target.value) })}
              className="w-full accent-amber-400"
            />
          </div>
        </section>
      </div>
    </aside>
  );
};
