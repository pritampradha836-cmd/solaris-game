import React from 'react';
import { X } from 'lucide-react';
import { ITEM_CODEX } from '../game/data';

interface FieldGuideModalProps {
  onClose: () => void;
}

const CONTROL_ROWS = [
  { input: 'Mouse / Arrow Keys / A & D', action: 'Steer Pitch & Yaw through canyon corridors' },
  { input: 'W / S', action: 'Throttle Up / Air Brake (Auto-Cruise keeps smooth glide)' },
  { input: 'Space / C', action: 'Climb / Dive altitude adjustment' },
  { input: 'Shift', action: 'Engage Afterburner Boost (widens FOV & activates Mach warp)' },
  { input: 'Left Click / F', action: 'Fire Twin Pulse Cannons to shatter Mines, Drones & Boss armor' },
  { input: 'Right Click / Q', action: 'Launch Homing Seeker Missile at auto-locked hostile target' },
  { input: 'R / Double-Tap A or D', action: 'Execute 360° Barrel Roll Dodge with brief impact deflection' },
  { input: 'E', action: 'Release EMP Shockwave (50% Overdrive — clears nearby hostiles)' },
  { input: 'V', action: 'Switch between Chase Starfighter View & Cockpit HUD View' },
  { input: 'H', action: 'Toggle HUD-Free Photo Mode to inspect HDR lighting & shaders' },
  { input: 'Esc / P', action: 'Pause or resume mission' },
];

export const FieldGuideModal: React.FC<FieldGuideModalProps> = ({ onClose }) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#06080E]/82 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Flight Manual and Item Codex"
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col bg-[#0B0F19] border border-white/15 rounded-xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Flight Manual & Item Codex
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Controls, homing ordnance, power-ups, drones, and sector bosses
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Guide"
            className="h-9 w-9 flex items-center justify-center rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-7">
          {/* Controls Section */}
          <section>
            <h3 className="font-display text-sm font-semibold text-amber-400 mb-3">
              Flight & Combat Controls
            </h3>
            <div className="divide-y divide-white/10 border border-white/10 rounded-lg bg-[#0E1422]">
              {CONTROL_ROWS.map((row) => (
                <div
                  key={row.input}
                  className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                >
                  <span className="font-mono-tabular font-semibold text-white">{row.input}</span>
                  <span className="text-slate-300">{row.action}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Items & Hazards Codex */}
          <section>
            <h3 className="font-display text-sm font-semibold text-amber-400 mb-3">
              World Items, Power-Ups & Hostiles
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ITEM_CODEX.map((item) => (
                <div
                  key={item.kind}
                  className="p-4 rounded-lg border border-white/10 bg-[#0E1422] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0"
                        style={{ backgroundColor: item.colorHex }}
                      />
                      <span className="font-display text-sm font-bold text-white">
                        {item.name}
                      </span>
                    </div>
                    <span className="text-xs text-slate-400">{item.tag}</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{item.effect}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Scoring Tips */}
          <section className="p-4 rounded-lg border border-white/10 bg-[#0E1422] space-y-1.5">
            <h3 className="font-display text-sm font-semibold text-white">
              Tactical Tip: Dreadnought Bosses & Target Lock
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Your HUD automatically locks onto the nearest Sentinel Drone or Sector Guardian
              Dreadnought in your forward cone. Fire Homing Seeker Missiles (Right-Click or Q) for
              high-impact armor damage, trigger a 360° Barrel Roll (R) to deflect close-call
              impacts, and skim canyon monoliths to maintain a 10× Combo.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
