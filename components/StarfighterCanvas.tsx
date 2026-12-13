import React, { useEffect, useRef } from 'react';
import { FULLSCREEN_VERTEX_SHADER, STARFIGHTER_FRAGMENT_SHADER } from '../game/shaders';
import { getChassisById, getLiveryById } from '../game/data';
import { LiveRenderState, ShipChassisId, ShipLiveryId } from '../game/types';

interface StarfighterCanvasProps {
  chassisId: ShipChassisId;
  liveryId: ShipLiveryId;
  liveStateRef?: React.MutableRefObject<LiveRenderState>;
  shieldRatio?: number;
  showcaseMode?: boolean;
  className?: string;
}

const mat4 = {
  identity: (out: Float32Array) => {
    out.fill(0);
    out[0] = 1;
    out[5] = 1;
    out[10] = 1;
    out[15] = 1;
  },
  rotateX: (out: Float32Array, a: Float32Array, rad: number) => {
    const s = Math.sin(rad),
      c = Math.cos(rad);
    const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    out.set(a);
    out[4] = a10 * c + a20 * s;
    out[5] = a11 * c + a21 * s;
    out[6] = a12 * c + a22 * s;
    out[7] = a13 * c + a23 * s;
    out[8] = a20 * c - a10 * s;
    out[9] = a21 * c - a11 * s;
    out[10] = a22 * c - a12 * s;
    out[11] = a23 * c - a13 * s;
  },
  rotateY: (out: Float32Array, a: Float32Array, rad: number) => {
    const s = Math.sin(rad),
      c = Math.cos(rad);
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    out.set(a);
    out[0] = a00 * c - a20 * s;
    out[1] = a01 * c - a21 * s;
    out[2] = a02 * c - a22 * s;
    out[3] = a03 * c - a23 * s;
    out[8] = a00 * s + a20 * c;
    out[9] = a01 * s + a21 * c;
    out[10] = a02 * s + a22 * c;
    out[11] = a03 * s + a23 * c;
  },
  rotateZ: (out: Float32Array, a: Float32Array, rad: number) => {
    const s = Math.sin(rad),
      c = Math.cos(rad);
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    out.set(a);
    out[0] = a00 * c + a10 * s;
    out[1] = a01 * c + a11 * s;
    out[2] = a02 * c + a12 * s;
    out[3] = a03 * c + a13 * s;
    out[4] = a10 * c - a00 * s;
    out[5] = a11 * c - a01 * s;
    out[6] = a12 * c - a02 * s;
    out[7] = a13 * c - a03 * s;
  },
};

export const StarfighterCanvas: React.FC<StarfighterCanvasProps> = React.memo(
  ({ chassisId, liveryId, liveStateRef, shieldRatio = 1, showcaseMode = false, className }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const chassisRef = useRef(chassisId);
    chassisRef.current = chassisId;
    const liveryRef = useRef(liveryId);
    liveryRef.current = liveryId;
    const shieldRef = useRef(shieldRatio);
    shieldRef.current = shieldRatio;

    // Interactive orbit drag state for Hangar 3D studio inspection
    const orbitRef = useRef({
      dragging: false,
      lastX: 0,
      lastY: 0,
      yaw: 0.55,
      pitch: -0.06,
      autoRotate: true,
    });

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const gl = canvas.getContext('webgl2', {
        alpha: true,
        depth: false,
        antialias: false,
        powerPreference: 'high-performance',
      });
      if (!gl) return;

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      const compile = (type: number, src: string) => {
        const s = gl.createShader(type);
        if (!s) return null;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
          console.error('Starfighter shader error:', gl.getShaderInfoLog(s));
          gl.deleteShader(s);
          return null;
        }
        return s;
      };

      const vs = compile(gl.VERTEX_SHADER, FULLSCREEN_VERTEX_SHADER);
      const fs = compile(gl.FRAGMENT_SHADER, STARFIGHTER_FRAGMENT_SHADER);
      if (!vs || !fs) return;

      const program = gl.createProgram();
      if (!program) return;
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);

      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW
      );
      const posLoc = gl.getAttribLocation(program, 'a_position');
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      const locs = {
        uRes: gl.getUniformLocation(program, 'u_resolution'),
        uTime: gl.getUniformLocation(program, 'u_time'),
        uShipRot: gl.getUniformLocation(program, 'u_shipRot'),
        uChassis: gl.getUniformLocation(program, 'u_chassisStyle'),
        uPrimary: gl.getUniformLocation(program, 'u_primaryCol'),
        uSecondary: gl.getUniformLocation(program, 'u_secondaryCol'),
        uAccent: gl.getUniformLocation(program, 'u_accentCol'),
        uThrust: gl.getUniformLocation(program, 'u_thrust'),
        uBoost: gl.getUniformLocation(program, 'u_boost'),
        uBrake: gl.getUniformLocation(program, 'u_brake'),
        uShieldAlpha: gl.getUniformLocation(program, 'u_shieldAlpha'),
        uShieldFlash: gl.getUniformLocation(program, 'u_shieldFlash'),
        uDamageFlash: gl.getUniformLocation(program, 'u_damageFlash'),
        uMuzzleFlash: gl.getUniformLocation(program, 'u_muzzleFlash'),
        uShowcase: gl.getUniformLocation(program, 'u_showcaseMode'),
      };

      const rotMat = new Float32Array(16);
      const smooth = { yaw: 0, pitch: 0, roll: 0 };
      let lastTime = performance.now();
      let animId = 0;

      const render = (now: number) => {
        const dt = Math.min((now - lastTime) / 1000, 0.1);
        lastTime = now;
        const tSec = now * 0.001;

        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const w = Math.max(120, Math.floor(canvas.clientWidth * dpr));
        const h = Math.max(120, Math.floor(canvas.clientHeight * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
          gl.viewport(0, 0, w, h);
        }

        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        const chassis = getChassisById(chassisRef.current);
        const livery = getLiveryById(liveryRef.current);
        const live = liveStateRef?.current;

        mat4.identity(rotMat);
        if (showcaseMode) {
          const orb = orbitRef.current;
          if (!orb.dragging && orb.autoRotate) {
            orb.yaw += dt * 0.55;
          }
          mat4.rotateY(rotMat, rotMat, orb.yaw);
          mat4.rotateX(rotMat, rotMat, orb.pitch + Math.sin(tSec * 0.9) * 0.04);
          mat4.rotateZ(rotMat, rotMat, Math.cos(orb.yaw) * 0.06);
        } else if (live) {
          const targetYaw = -live.angularVelocity[1] * 0.34;
          const targetPitch = -live.angularVelocity[0] * 0.36;
          const targetRoll = -live.camera.roll * 1.48 - live.angularVelocity[1] * 0.4;

          smooth.yaw += (targetYaw - smooth.yaw) * Math.min(1, 7.2 * dt);
          smooth.pitch += (targetPitch - smooth.pitch) * Math.min(1, 7.2 * dt);
          smooth.roll += (targetRoll - smooth.roll) * Math.min(1, 6.8 * dt);

          const hoverBob = Math.sin(tSec * 3.1) * 0.028;
          mat4.rotateY(rotMat, rotMat, smooth.yaw);
          mat4.rotateX(rotMat, rotMat, smooth.pitch + hoverBob);
          mat4.rotateZ(rotMat, rotMat, smooth.roll + live.barrelRollAngle);
        }

        gl.useProgram(program);
        gl.uniform2f(locs.uRes, w, h);
        gl.uniform1f(locs.uTime, tSec);
        gl.uniformMatrix4fv(locs.uShipRot, false, rotMat);
        gl.uniform1i(locs.uChassis, chassis.shaderStyle);
        gl.uniform3fv(locs.uPrimary, livery.primaryRgb);
        gl.uniform3fv(locs.uSecondary, livery.secondaryRgb);
        gl.uniform3fv(locs.uAccent, livery.accentRgb);

        gl.uniform1f(locs.uThrust, showcaseMode ? 0.65 : live?.thrustLevel ?? 0.6);
        gl.uniform1f(locs.uBoost, showcaseMode ? 0.4 : live?.boostLevel ?? 0);
        gl.uniform1f(locs.uBrake, showcaseMode ? 0 : live?.brakeLevel ?? 0);
        gl.uniform1f(locs.uShieldAlpha, showcaseMode ? 0 : shieldRef.current);
        gl.uniform1f(locs.uShieldFlash, showcaseMode ? 0 : live?.shieldFlash ?? 0);
        gl.uniform1f(locs.uDamageFlash, showcaseMode ? 0 : live?.damageFlash ?? 0);
        gl.uniform1f(locs.uMuzzleFlash, showcaseMode ? 0 : live?.muzzleFlash ?? 0);
        gl.uniform1f(locs.uShowcase, showcaseMode ? 1.0 : 0.0);

        gl.bindVertexArray(vao);
        gl.drawArrays(gl.TRIANGLES, 0, 6);

        animId = requestAnimationFrame(render);
      };

      animId = requestAnimationFrame(render);

      return () => {
        cancelAnimationFrame(animId);
        gl.deleteProgram(program);
        gl.deleteBuffer(vbo);
        gl.deleteVertexArray(vao);
      };
    }, [liveStateRef, showcaseMode]);

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!showcaseMode) return;
      orbitRef.current.dragging = true;
      orbitRef.current.autoRotate = false;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      e.currentTarget.setPointerCapture(e.pointerId);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!showcaseMode || !orbitRef.current.dragging) return;
      const dx = e.clientX - orbitRef.current.lastX;
      const dy = e.clientY - orbitRef.current.lastY;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      orbitRef.current.yaw += dx * 0.012;
      orbitRef.current.pitch = Math.max(-0.55, Math.min(0.45, orbitRef.current.pitch + dy * 0.008));
    };

    const handlePointerUp = () => {
      if (!showcaseMode) return;
      orbitRef.current.dragging = false;
    };

    return (
      <canvas
        ref={canvasRef}
        onPointerDown={showcaseMode ? handlePointerDown : undefined}
        onPointerMove={showcaseMode ? handlePointerMove : undefined}
        onPointerUp={showcaseMode ? handlePointerUp : undefined}
        onPointerCancel={showcaseMode ? handlePointerUp : undefined}
        className={
          className ??
          (showcaseMode
            ? 'w-full h-full block cursor-grab active:cursor-grabbing'
            : 'absolute inset-0 w-full h-full pointer-events-none z-10')
        }
      />
    );
  }
);
