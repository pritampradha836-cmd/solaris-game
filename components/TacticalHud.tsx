import React, { useEffect, useRef } from 'react';
import {
  Camera,
  Crosshair,
  Eye,
  Pause,
  RotateCw,
  SlidersHorizontal,
  Target,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  FloatingCallout,
  GameMode,
  LiveRenderState,
  RenderSettings,
  RunTelemetry,
  SectorId,
  ViewMode,
} from '../game/types';
import { getSectorById } from '../game/data';

interface TacticalHudProps {
  liveStateRef: React.MutableRefObject<LiveRenderState>;
  telemetry: RunTelemetry;
  callouts: FloatingCallout[];
  sectorId: SectorId;
  mode: GameMode;
  viewMode: ViewMode;
  photoMode: boolean;
  settings: RenderSettings;
  onToggleViewMode: () => void;
  onTogglePhotoMode: () => void;
  onToggleSound: () => void;
  onToggleInspector: () => void;
  onPause: () => void;
  onFire: () => void;
  onFireMissile: () => void;
  onBarrelRoll: () => void;
  onEmp: () => void;
  onVirtualInput: (
    patch: Partial<{ pitch: number; yaw: number; boost: boolean; fire: boolean }>
  ) => void;
}

const CALLOUT_TONES: Record<FloatingCallout['tone'], string> = {
  amber: 'text-amber-300',
  cyan: 'text-cyan-300',
  emerald: 'text-emerald-300',
  crimson: 'text-red-400',
  violet: 'text-violet-300',
};

export const TacticalHud: React.FC<TacticalHudProps> = ({
  liveStateRef,
  telemetry,
  callouts,
  sectorId,
  mode,
  viewMode,
  photoMode,
  settings,
  onToggleViewMode,
  onTogglePhotoMode,
  onToggleSound,
  onToggleInspector,
  onPause,
  onFire,
  onFireMissile,
  onBarrelRoll,
  onEmp,
  onVirtualInput,
}) => {
  const vectorCanvasRef = useRef<HTMLCanvasElement>(null);
  const viewModeRef = useRef(viewMode);
  viewModeRef.current = viewMode;
  const photoModeRef = useRef(photoMode);
  photoModeRef.current = photoMode;
  const proximityRef = useRef(telemetry.proximity);
  proximityRef.current = telemetry.proximity;

  // High-frequency 60fps 2D vector canvas: 3D target lock-on brackets, dust motes, boost streaks, cockpit horizon
  useEffect(() => {
    const canvas = vectorCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Lightweight 3D atmospheric dust / snow / ember streak seeds
    const motes = Array.from({ length: 28 }, (_, i) => ({
      angle: (i / 28) * Math.PI * 2 + i * 0.37,
      radiusOffset: 0.12 + ((i * 0.19) % 0.72),
      speed: 0.45 + ((i * 0.23) % 0.85),
    }));

    let animId = 0;

    const projectWorldToScreen = (
      wx: number,
      wy: number,
      wz: number,
      camPos: [number, number, number],
      pitch: number,
      yaw: number,
      roll: number,
      fovDeg: number,
      w: number,
      h: number
    ) => {
      const rx = wx - camPos[0];
      const ry = wy - camPos[1];
      const rz = wz - camPos[2];

      const cp = Math.cos(pitch),
        sp = Math.sin(pitch);
      const cy = Math.cos(yaw),
        sy = Math.sin(yaw);

      const fwdX = cp * sy,
        fwdY = -sp,
        fwdZ = cp * cy;
      const rightX = cy,
        rightY = 0,
        rightZ = -sy;
      const upX = sp * sy,
        upY = cp,
        upZ = sp * cy;

      const cz = rx * fwdX + ry * fwdY + rz * fwdZ;
      if (cz <= 0.6) return null;

      const cx = rx * rightX + ry * rightY + rz * rightZ;
      const cUp = rx * upX + ry * upY + rz * upZ;

      const focal = 1.0 / Math.tan(((fovDeg * Math.PI) / 180) * 0.5);
      const ux = (cx / cz) * focal;
      const uy = (cUp / cz) * focal;

      const cr = Math.cos(roll),
        sr = Math.sin(roll);
      const sxNorm = ux * cr - uy * sr;
      const syNorm = ux * sr + uy * cr;

      return {
        x: w * 0.5 + sxNorm * (h * 0.5),
        y: h * 0.5 - syNorm * (h * 0.5),
        dist: cz,
      };
    };

    const render = (now: number) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      ctx.clearRect(0, 0, w, h);
      if (photoModeRef.current) {
        animId = requestAnimationFrame(render);
        return;
      }

      const live = liveStateRef.current;
      const cam = live.camera;
      const cx = w * 0.5;
      const cy = h * 0.5;

      // 1. Subtle parallax atmospheric flight motes (speed sensation)
      const speedNorm = Math.min(
        1.5,
        Math.hypot(live.velocity[0], live.velocity[1], live.velocity[2]) / 32
      );
      ctx.save();
      ctx.strokeStyle = `rgba(255, 240, 215, ${0.12 + live.boostLevel * 0.16})`;
      ctx.lineWidth = 1.1;
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        const phase = ((now * 0.00055 * m.speed * (1 + speedNorm) + m.radiusOffset) % 1.0);
        const r1 = phase * phase * Math.max(w, h) * 0.65;
        const r2 = r1 + (10 + live.boostLevel * 32) * phase;
        const a = m.angle - cam.roll;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
        ctx.stroke();
      }
      ctx.restore();

      // 2. Afterburner optical speed streaks
      if (live.boostLevel > 0.08) {
        const lineCount = 16;
        ctx.save();
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.28 * live.boostLevel})`;
        ctx.lineWidth = 1.5;
        for (let i = 0; i < lineCount; i++) {
          const angle = (i / lineCount) * Math.PI * 2 + Math.sin(now * 0.002 + i) * 0.08;
          const rStart = Math.min(w, h) * (0.36 + ((now * 0.0018 + i * 0.17) % 0.14));
          const rEnd = Math.max(w, h) * 0.72;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(angle) * rStart, cy + Math.sin(angle) * rStart);
          ctx.lineTo(cx + Math.cos(angle) * rEnd, cy + Math.sin(angle) * rEnd);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3. Projected 3D Target Brackets & Animated Seeker Missile Lock-On Reticle
      for (const e of live.entities) {
        if (!e.active) continue;
        const proj = projectWorldToScreen(
          e.pos[0],
          e.pos[1],
          e.pos[2],
          cam.position,
          cam.rotation[0],
          cam.rotation[1],
          cam.roll,
          cam.fov,
          w,
          h
        );
        if (!proj || proj.dist > 125) continue;
        if (proj.x < -70 || proj.x > w + 70 || proj.y < -70 || proj.y > h + 70) continue;

        if (live.magnetActive && e.kind !== 'mine' && e.kind !== 'drone' && e.kind !== 'boss' && e.kind !== 'ring' && proj.dist < 34) {
          ctx.save();
          ctx.strokeStyle = 'rgba(167, 139, 250, 0.38)';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(cx, cy + h * 0.16);
          ctx.lineTo(proj.x, proj.y);
          ctx.stroke();
          ctx.restore();
        }

        const isLocked = live.lockedTargetId === e.id;

        if (e.kind === 'ring' && proj.dist > 10 && proj.dist < 95) {
          const sz = Math.max(12, Math.min(40, (240 / proj.dist) * 0.9));
          ctx.save();
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
          ctx.lineWidth = 1.5;
          const b = sz * 0.32;
          ctx.beginPath();
          ctx.moveTo(proj.x - sz, proj.y - sz + b);
          ctx.lineTo(proj.x - sz, proj.y - sz);
          ctx.lineTo(proj.x - sz + b, proj.y - sz);
          ctx.moveTo(proj.x + sz - b, proj.y - sz);
          ctx.lineTo(proj.x + sz, proj.y - sz);
          ctx.lineTo(proj.x + sz, proj.y - sz + b);
          ctx.moveTo(proj.x - sz, proj.y + sz - b);
          ctx.lineTo(proj.x - sz, proj.y + sz);
          ctx.lineTo(proj.x - sz + b, proj.y + sz);
          ctx.moveTo(proj.x + sz - b, proj.y + sz);
          ctx.lineTo(proj.x + sz, proj.y + sz);
          ctx.lineTo(proj.x + sz, proj.y + sz - b);
          ctx.stroke();
          ctx.restore();
        } else if (e.kind === 'mine' || e.kind === 'drone' || e.kind === 'boss') {
          const baseSz = e.kind === 'boss' ? 360 : e.kind === 'drone' ? 215 : 175;
          const sz = Math.max(11, Math.min(44, baseSz / proj.dist));
          ctx.save();
          ctx.translate(proj.x, proj.y);

          if (isLocked) {
            // Animated rotating amber-crimson seeker lock-on diamond!
            const rotAngle = (now * 0.0028) % (Math.PI * 2);
            ctx.save();
            ctx.rotate(rotAngle);
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.92)';
            ctx.lineWidth = 2;
            const s = sz * 1.25;
            ctx.beginPath();
            ctx.moveTo(0, -s);
            ctx.lineTo(s, 0);
            ctx.lineTo(0, s);
            ctx.lineTo(-s, 0);
            ctx.closePath();
            ctx.stroke();
            ctx.restore();

            ctx.fillStyle = 'rgba(251, 191, 36, 0.95)';
            ctx.font = '600 10px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`LOCK · ${Math.round(proj.dist)}m`, 0, -sz * 1.45 - 5);
          } else {
            ctx.strokeStyle =
              e.kind === 'boss'
                ? 'rgba(249, 115, 22, 0.85)'
                : e.kind === 'drone'
                  ? 'rgba(251, 113, 133, 0.78)'
                  : 'rgba(239, 68, 68, 0.68)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(0, -sz);
            ctx.lineTo(sz, 0);
            ctx.lineTo(0, sz);
            ctx.lineTo(-sz, 0);
            ctx.closePath();
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // 4. Center Aiming Crosshair & Cockpit Horizon
      const prox = proximityRef.current;
      const reticleCol =
        prox === 'critical'
          ? 'rgba(239, 68, 68, 0.88)'
          : prox === 'near'
            ? 'rgba(245, 158, 11, 0.88)'
            : 'rgba(226, 232, 240, 0.58)';

      ctx.save();
      ctx.strokeStyle = reticleCol;
      ctx.lineWidth = 1.5;
      const gap = 8;
      const len = 17;
      ctx.beginPath();
      ctx.moveTo(cx - len, cy);
      ctx.lineTo(cx - gap, cy);
      ctx.moveTo(cx + gap, cy);
      ctx.lineTo(cx + len, cy);
      ctx.moveTo(cx, cy - len);
      ctx.lineTo(cx, cy - gap);
      ctx.moveTo(cx, cy + gap);
      ctx.lineTo(cx, cy + len);
      ctx.stroke();
      ctx.fillStyle = reticleCol;
      ctx.beginPath();
      ctx.arc(cx, cy, 1.8, 0, Math.PI * 2);
      ctx.fill();

      if (viewModeRef.current === 'cockpit') {
        const pitchPx = (cam.rotation[0] / (Math.PI * 0.45)) * (h * 0.42);
        ctx.translate(cx, cy - pitchPx);
        ctx.rotate(-cam.roll);
        ctx.strokeStyle =
          prox === 'critical' ? 'rgba(239, 68, 68, 0.65)' : 'rgba(34, 211, 238, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-180, 0);
        ctx.lineTo(-56, 0);
        ctx.lineTo(-56, 8);
        ctx.moveTo(180, 0);
        ctx.lineTo(56, 0);
        ctx.lineTo(56, 8);
        ctx.stroke();
        for (const offset of [-80, 80]) {
          ctx.beginPath();
          ctx.moveTo(-90, offset);
          ctx.lineTo(-56, offset);
          ctx.moveTo(56, offset);
          ctx.lineTo(90, offset);
          ctx.stroke();
        }
      }
      ctx.restore();

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [liveStateRef]);

  const sector = getSectorById(sectorId);
  const hullPct = Math.max(0, Math.min(100, (telemetry.hull / telemetry.maxHull) * 100));
  const shieldPct = Math.max(0, Math.min(100, (telemetry.shield / telemetry.maxShield) * 100));
  const empReady = telemetry.overdrive >= 50;
  const rollReady = telemetry.barrelRollCooldown <= 0.01;

  // Clean Photo Mode Banner (hides full HUD so the AAA WebGL2 HDR shot shines)
  if (photoMode) {
    return (
      <div className="fixed inset-0 z-30 pointer-events-none flex items-end justify-center pb-6">
        <div
          className="pointer-events-auto flex items-center gap-4 bg-[#0B0F19]/80 backdrop-blur-md border border-white/15 rounded-lg px-4 py-2.5 text-xs text-slate-200"
          data-ui-control="true"
        >
          <span>Photo Mode Active · Action Frozen</span>
          <button
            type="button"
            onClick={onTogglePhotoMode}
            className="px-3 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold transition-colors"
          >
            Exit Photo Mode (H)
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none">
      <canvas ref={vectorCanvasRef} className="absolute inset-0 w-full h-full" />

      {/* TOP BAR HUD */}
      <div className="relative flex items-start justify-between p-4 sm:p-5 gap-4">
        {/* Top Left: Shield, Hull & Active Buffs */}
        <div className="w-56 sm:w-64 bg-[#0B0F19]/78 backdrop-blur-md border border-white/10 rounded-lg p-3.5 space-y-2.5">
          {mode !== 'freeflight' ? (
            <>
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-slate-300 font-medium">Shield</span>
                  <span className="font-mono-tabular text-cyan-300">
                    {Math.round(telemetry.shield)} / {telemetry.maxShield}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-slate-800/90 rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-cyan-400 transition-all duration-100"
                    style={{ width: `${shieldPct}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-slate-300 font-medium">Hull Integrity</span>
                  <span
                    className={`font-mono-tabular ${
                      hullPct < 30 ? 'text-red-400 font-semibold' : 'text-slate-200'
                    }`}
                  >
                    {Math.round(telemetry.hull)} / {telemetry.maxHull}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-slate-800/90 rounded-sm overflow-hidden">
                  <div
                    className={`h-full transition-all duration-100 ${
                      hullPct < 30 ? 'bg-red-500' : 'bg-amber-400'
                    }`}
                    style={{ width: `${hullPct}%` }}
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-300">
              <div className="font-display text-sm font-semibold text-white">{sector.name}</div>
              <div className="text-slate-400 mt-0.5">Free Flight · Damage Disabled</div>
            </div>
          )}

          {/* Homing Seeker Missiles Rack */}
          <div className="pt-2 border-t border-white/10">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-slate-300">
                Seeker Missiles {telemetry.lockedTargetId ? '· Locked' : ''}
              </span>
              <span className="font-mono-tabular text-amber-300">
                {telemetry.missiles} / {telemetry.maxMissiles}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {Array.from({ length: telemetry.maxMissiles }, (_, idx) => {
                const loaded = idx < telemetry.missiles;
                const recharging = idx === telemetry.missiles;
                return (
                  <div key={idx} className="h-1.5 bg-slate-800 rounded-sm overflow-hidden">
                    <div
                      className={`h-full ${loaded ? 'bg-amber-400' : 'bg-amber-500/50'}`}
                      style={{
                        width: loaded
                          ? '100%'
                          : recharging
                            ? `${Math.round(telemetry.missileRecharge * 100)}%`
                            : '0%',
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {(telemetry.magnetTime > 0 || telemetry.chronoTime > 0 || telemetry.surgeTime > 0) && (
            <div className="pt-2 border-t border-white/10 space-y-1 text-xs">
              {telemetry.magnetTime > 0 && (
                <div className="flex justify-between text-violet-300">
                  <span>Flux Magnet</span>
                  <span className="font-mono-tabular">{telemetry.magnetTime.toFixed(1)}s</span>
                </div>
              )}
              {telemetry.chronoTime > 0 && (
                <div className="flex justify-between text-emerald-300">
                  <span>Chrono Dilation</span>
                  <span className="font-mono-tabular">{telemetry.chronoTime.toFixed(1)}s</span>
                </div>
              )}
              {telemetry.surgeTime > 0 && (
                <div className="flex justify-between text-cyan-300">
                  <span>Velocity Surge</span>
                  <span className="font-mono-tabular">{telemetry.surgeTime.toFixed(1)}s</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Top Center: Score, Combo & Active Boss Health Bar */}
        <div className="flex flex-col items-center gap-2.5">
          <div className="bg-[#0B0F19]/78 backdrop-blur-md border border-white/10 rounded-lg px-5 py-3 text-center min-w-[190px] sm:min-w-[240px]">
            <div className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white font-mono-tabular">
              {Math.floor(telemetry.score).toLocaleString()}
            </div>
            <div className="flex items-center justify-center gap-2.5 text-xs text-slate-300 mt-0.5">
              <span className="font-mono-tabular text-amber-400 font-semibold">
                {telemetry.combo}× Combo
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              {mode === 'timetrial' ? (
                <span
                  className={`font-mono-tabular font-semibold ${
                    telemetry.timeLeft <= 12 ? 'text-red-400' : 'text-cyan-300'
                  }`}
                >
                  {telemetry.timeLeft.toFixed(1)}s Left
                </span>
              ) : (
                <span className="font-mono-tabular text-slate-300">
                  {Math.floor(telemetry.distanceM)} m
                </span>
              )}
            </div>
            {telemetry.combo > 1 && (
              <div className="h-1 w-full bg-slate-800 rounded-sm overflow-hidden mt-2">
                <div
                  className="h-full bg-amber-400 transition-all duration-75"
                  style={{ width: `${Math.max(0, Math.min(100, telemetry.comboTimer * 100))}%` }}
                />
              </div>
            )}
          </div>

          {/* Sector Dreadnought Boss Health Bar */}
          {telemetry.activeBoss && (
            <div className="w-72 sm:w-96 bg-[#0B0F19]/88 backdrop-blur-md border border-orange-500/40 rounded-lg px-4 py-2.5">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-display font-bold text-orange-300 tracking-wide">
                  {telemetry.activeBoss.name}
                </span>
                <span className="font-mono-tabular text-slate-300">
                  {Math.round((telemetry.activeBoss.hp / telemetry.activeBoss.maxHp) * 100)}%
                </span>
              </div>
              <div className="h-2 w-full bg-slate-900 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-red-500 via-orange-400 to-amber-300 transition-all duration-150"
                  style={{
                    width: `${Math.max(
                      0,
                      Math.min(100, (telemetry.activeBoss.hp / telemetry.activeBoss.maxHp) * 100)
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Top Right: Quick Action Controls */}
        <div className="flex items-center gap-2 pointer-events-auto" data-ui-control="true">
          {settings.showFps && (
            <div className="hidden sm:block bg-[#0B0F19]/80 border border-white/10 rounded-lg px-2.5 py-2 text-xs font-mono-tabular text-slate-300">
              {liveStateRef.current.fps} FPS
            </div>
          )}
          <button
            type="button"
            onClick={onTogglePhotoMode}
            title="Photo Mode (H)"
            aria-label="Photo Mode"
            className="h-10 w-10 flex items-center justify-center rounded-lg bg-[#0B0F19]/80 hover:bg-slate-800/90 border border-white/10 text-slate-200 transition-colors shrink-0"
          >
            <Camera className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleViewMode}
            title="Switch Camera View (V)"
            aria-label="Switch Camera View"
            className="h-10 px-3 flex items-center gap-1.5 rounded-lg bg-[#0B0F19]/80 hover:bg-slate-800/90 border border-white/10 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Eye className="w-4 h-4 text-amber-400" />
            <span className="hidden sm:inline">{viewMode === 'chase' ? 'Chase' : 'Cockpit'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            title={settings.soundEnabled ? 'Mute Audio' : 'Unmute Audio'}
            aria-label={settings.soundEnabled ? 'Mute Audio' : 'Unmute Audio'}
            className="h-10 w-10 flex items-center justify-center rounded-lg bg-[#0B0F19]/80 hover:bg-slate-800/90 border border-white/10 text-slate-200 transition-colors shrink-0"
          >
            {settings.soundEnabled ? (
              <Volume2 className="w-4 h-4 text-slate-200" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-500" />
            )}
          </button>
          <button
            type="button"
            onClick={onToggleInspector}
            title="Graphics & Engine Settings"
            aria-label="Graphics Settings"
            className="h-10 w-10 flex items-center justify-center rounded-lg bg-[#0B0F19]/80 hover:bg-slate-800/90 border border-white/10 text-slate-200 transition-colors shrink-0"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onPause}
            title="Pause Mission (Esc)"
            aria-label="Pause Mission"
            className="h-10 w-10 flex items-center justify-center rounded-lg bg-[#0B0F19]/80 hover:bg-slate-800/90 border border-white/10 text-slate-200 transition-colors shrink-0"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* CENTER FLOATING EVENT CALLOUTS */}
      <div className="fixed left-1/2 top-[26%] z-30 pointer-events-none">
        {callouts.map((c) => (
          <div
            key={c.id}
            className="animate-callout absolute left-0 top-0 whitespace-nowrap text-center drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]"
          >
            <div
              className={`font-display text-lg sm:text-xl font-bold tracking-wide ${CALLOUT_TONES[c.tone]}`}
            >
              {c.text}
            </div>
            {c.subtext && <div className="text-xs text-slate-200 mt-0.5">{c.subtext}</div>}
          </div>
        ))}
      </div>

      {/* BOTTOM HUD */}
      <div className="fixed bottom-4 left-4 right-4 flex items-end justify-between gap-4">
        {/* Bottom Left: Speedometer, Boost & EMP */}
        <div className="w-60 sm:w-68 bg-[#0B0F19]/78 backdrop-blur-md border border-white/10 rounded-lg p-3.5 space-y-2.5">
          <div className="flex items-baseline justify-between">
            <div>
              <span className="font-display text-2xl font-bold text-white font-mono-tabular">
                {telemetry.speedKmh}
              </span>
              <span className="text-xs text-slate-400 ml-1.5">km/h</span>
            </div>
            <div className="text-xs text-slate-400 font-mono-tabular">
              Alt {telemetry.altitudeM} m
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-slate-300">Afterburner</span>
              <span className="font-mono-tabular text-slate-400">
                {Math.round(telemetry.boost)}%
              </span>
            </div>
            <div className="h-1.5 w-full bg-slate-800 rounded-sm overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all duration-75"
                style={{ width: `${telemetry.boost}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className={empReady ? 'text-cyan-300 font-medium' : 'text-slate-400'}>
                EMP Overdrive {empReady ? '· Ready (E)' : ''}
              </span>
              <span className="font-mono-tabular text-cyan-300">
                {Math.round(telemetry.overdrive)}%
              </span>
            </div>
            <div className="h-1.5 w-full bg-slate-800 rounded-sm overflow-hidden">
              <div
                className={`h-full transition-all duration-100 ${
                  empReady ? 'bg-cyan-400' : 'bg-cyan-700'
                }`}
                style={{ width: `${telemetry.overdrive}%` }}
              />
            </div>
          </div>
        </div>

        {/* Bottom Center: Subtle Single-Line Controls Reference */}
        <div className="hidden xl:flex items-center gap-3 bg-[#0B0F19]/65 backdrop-blur-sm border border-white/10 rounded-lg px-4 py-2 text-xs text-slate-300">
          <span>Mouse / Arrows: Steer</span>
          <span className="text-slate-600">·</span>
          <span>Click / F: Cannon</span>
          <span className="text-slate-600">·</span>
          <span>Right-Click / Q: Missile</span>
          <span className="text-slate-600">·</span>
          <span>R: Barrel Roll</span>
          <span className="text-slate-600">·</span>
          <span>E: EMP</span>
          <span className="text-slate-600">·</span>
          <span>H: Photo</span>
        </div>

        {/* Bottom Right: Combat & Flight Action Triggers */}
        <div className="flex items-center gap-2 pointer-events-auto" data-ui-control="true">
          <button
            type="button"
            onPointerDown={() => onVirtualInput({ boost: true })}
            onPointerUp={() => onVirtualInput({ boost: false })}
            onPointerLeave={() => onVirtualInput({ boost: false })}
            className="h-11 px-3 rounded-lg bg-[#0B0F19]/80 hover:bg-slate-800 border border-white/10 text-xs font-medium text-amber-300 transition-colors whitespace-nowrap shrink-0"
          >
            Boost
          </button>
          <button
            type="button"
            onClick={onBarrelRoll}
            disabled={!rollReady}
            title="Barrel Roll Dodge (R)"
            className={`h-11 px-3 flex items-center gap-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              rollReady
                ? 'bg-[#0B0F19]/80 hover:bg-slate-800 border-white/10 text-slate-200'
                : 'bg-[#0B0F19]/50 border-white/10 text-slate-500 cursor-not-allowed'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5 text-cyan-300" />
            <span className="hidden sm:inline">Roll</span>
          </button>
          <button
            type="button"
            onClick={onFire}
            title="Pulse Cannon (Left-Click / F)"
            className="h-11 px-3 flex items-center gap-1.5 rounded-lg bg-[#0B0F19]/80 hover:bg-slate-800 border border-white/10 text-xs font-medium text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            <Crosshair className="w-4 h-4 text-cyan-400" />
            <span>Fire</span>
          </button>
          <button
            type="button"
            onClick={onFireMissile}
            disabled={telemetry.missiles <= 0}
            title="Homing Seeker Missile (Right-Click / Q)"
            className={`h-11 px-3 flex items-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              telemetry.missiles > 0
                ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/50 text-amber-200'
                : 'bg-[#0B0F19]/60 border-white/10 text-slate-500 cursor-not-allowed'
            }`}
          >
            <Target className="w-4 h-4" />
            <span>Missile</span>
          </button>
          <button
            type="button"
            onClick={onEmp}
            disabled={!empReady}
            title="EMP Shockwave (E)"
            className={`h-11 px-3 flex items-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              empReady
                ? 'bg-cyan-500/20 hover:bg-cyan-500/30 border-cyan-400/50 text-cyan-200'
                : 'bg-[#0B0F19]/60 border-white/10 text-slate-500 cursor-not-allowed'
            }`}
          >
            <Zap className="w-4 h-4" />
            <span>EMP</span>
          </button>
        </div>
      </div>
    </div>
  );
};
