import React, { useEffect, useRef, useState } from 'react';
import {
  BLOOM_EXTRACT_SHADER,
  BLUR_FRAGMENT_SHADER,
  COMPOSITE_POST_SHADER,
  FULLSCREEN_VERTEX_SHADER,
  WORLD_FRAGMENT_SHADER,
} from '../game/shaders';
import { ENTITY_TYPE_ID, LiveRenderState, RenderSettings, SectorId } from '../game/types';
import { getSectorById } from '../game/data';
import { sectorIdToIndex } from '../game/worldMath';

interface WorldCanvasProps {
  liveStateRef: React.MutableRefObject<LiveRenderState>;
  sectorId: SectorId;
  settings: RenderSettings;
  isPlaying: boolean;
}

const MAX_SHADER_ENTITIES = 20;
const MAX_SHADER_PROJECTILES = 10;
const MAX_SHADER_EXPLOSIONS = 6;

const compileShader = (
  gl: WebGL2RenderingContext,
  type: number,
  source: string
): WebGLShader | null => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('Shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
};

const linkProgram = (
  gl: WebGL2RenderingContext,
  vsSrc: string,
  fsSrc: string
): WebGLProgram | null => {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('Program link error:', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  return program;
};

interface FboTarget {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

const createFboTarget = (
  gl: WebGL2RenderingContext,
  w: number,
  h: number,
  useHalfFloat: boolean
): FboTarget | null => {
  const tex = gl.createTexture();
  const fbo = gl.createFramebuffer();
  if (!tex || !fbo) return null;

  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const internalFormat = useHalfFloat ? gl.RGBA16F : gl.RGBA8;
  const texType = useHalfFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, gl.RGBA, texType, null);

  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);

  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    gl.deleteTexture(tex);
    gl.deleteFramebuffer(fbo);
    return null;
  }
  return { fbo, tex, w, h };
};

const destroyFboTarget = (gl: WebGL2RenderingContext, target: FboTarget | null) => {
  if (!target) return;
  gl.deleteTexture(target.tex);
  gl.deleteFramebuffer(target.fbo);
};

export const WorldCanvas: React.FC<WorldCanvasProps> = React.memo(
  ({ liveStateRef, sectorId, settings, isPlaying }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [webglUnavailable, setWebglUnavailable] = useState(false);

    const sectorRef = useRef(sectorId);
    sectorRef.current = sectorId;
    const settingsRef = useRef(settings);
    settingsRef.current = settings;
    const isPlayingRef = useRef(isPlaying);
    isPlayingRef.current = isPlaying;

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });

      if (!gl) {
        setWebglUnavailable(true);
        return;
      }

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setWebglUnavailable(true);
      };
      const handleContextRestored = () => {
        setWebglUnavailable(false);
      };
      canvas.addEventListener('webglcontextlost', handleContextLost);
      canvas.addEventListener('webglcontextrestored', handleContextRestored);

      // Enable genuine HDR Half-Float render targets if supported by GPU
      const hasFloatColorBuffer = Boolean(
        gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
      );

      const worldProg = linkProgram(gl, FULLSCREEN_VERTEX_SHADER, WORLD_FRAGMENT_SHADER);
      const extractProg = linkProgram(gl, FULLSCREEN_VERTEX_SHADER, BLOOM_EXTRACT_SHADER);
      const blurProg = linkProgram(gl, FULLSCREEN_VERTEX_SHADER, BLUR_FRAGMENT_SHADER);
      const compositeProg = linkProgram(gl, FULLSCREEN_VERTEX_SHADER, COMPOSITE_POST_SHADER);

      if (!worldProg || !extractProg || !blurProg || !compositeProg) {
        setWebglUnavailable(true);
        return () => {
          canvas.removeEventListener('webglcontextlost', handleContextLost);
          canvas.removeEventListener('webglcontextrestored', handleContextRestored);
        };
      }

      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW
      );
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      const wLocs = {
        uRes: gl.getUniformLocation(worldProg, 'u_resolution'),
        uTime: gl.getUniformLocation(worldProg, 'u_time'),
        uCamPos: gl.getUniformLocation(worldProg, 'u_cameraPos'),
        uCamRot: gl.getUniformLocation(worldProg, 'u_cameraRot'),
        uCamRoll: gl.getUniformLocation(worldProg, 'u_cameraRoll'),
        uFov: gl.getUniformLocation(worldProg, 'u_fov'),
        uSector: gl.getUniformLocation(worldProg, 'u_sector'),
        uSunElev: gl.getUniformLocation(worldProg, 'u_sunElevation'),
        uFogDens: gl.getUniformLocation(worldProg, 'u_fogDensity'),
        uBoost: gl.getUniformLocation(worldProg, 'u_boostLevel'),
        uChrono: gl.getUniformLocation(worldProg, 'u_chronoFactor'),
        uDamage: gl.getUniformLocation(worldProg, 'u_damageFlash'),
        uVolRays: gl.getUniformLocation(worldProg, 'u_volumetricRays'),
        uQuality: gl.getUniformLocation(worldProg, 'u_qualityLevel'),
        uEntityPos: gl.getUniformLocation(worldProg, 'u_entityPos[0]'),
        uEntityMeta: gl.getUniformLocation(worldProg, 'u_entityMeta[0]'),
        uProjPos: gl.getUniformLocation(worldProg, 'u_projPos[0]'),
        uExpPos: gl.getUniformLocation(worldProg, 'u_expPos[0]'),
        uExpMeta: gl.getUniformLocation(worldProg, 'u_expMeta[0]'),
        uEmpOrigin: gl.getUniformLocation(worldProg, 'u_empOrigin'),
        uEmpRadius: gl.getUniformLocation(worldProg, 'u_empRadius'),
        uEmpStrength: gl.getUniformLocation(worldProg, 'u_empStrength'),
      };

      const exLocs = {
        uScene: gl.getUniformLocation(extractProg, 'u_sceneTex'),
      };
      const blLocs = {
        uTex: gl.getUniformLocation(blurProg, 'u_tex'),
        uDir: gl.getUniformLocation(blurProg, 'u_direction'),
      };
      const cpLocs = {
        uScene: gl.getUniformLocation(compositeProg, 'u_sceneTex'),
        uBloom: gl.getUniformLocation(compositeProg, 'u_bloomTex'),
        uBloomInt: gl.getUniformLocation(compositeProg, 'u_bloomIntensity'),
        uBoost: gl.getUniformLocation(compositeProg, 'u_boostLevel'),
        uChrono: gl.getUniformLocation(compositeProg, 'u_chronoFactor'),
        uDamage: gl.getUniformLocation(compositeProg, 'u_damageFlash'),
        uChromatic: gl.getUniformLocation(compositeProg, 'u_chromaticEnabled'),
        uTime: gl.getUniformLocation(compositeProg, 'u_time'),
      };

      let sceneFbo: FboTarget | null = null;
      let bloomFboA: FboTarget | null = null;
      let bloomFboB: FboTarget | null = null;

      const ensureTargets = (w: number, h: number) => {
        if (sceneFbo && sceneFbo.w === w && sceneFbo.h === h) return;
        destroyFboTarget(gl, sceneFbo);
        destroyFboTarget(gl, bloomFboA);
        destroyFboTarget(gl, bloomFboB);

        const bw = Math.max(160, Math.floor(w * 0.5));
        const bh = Math.max(90, Math.floor(h * 0.5));

        sceneFbo = createFboTarget(gl, w, h, hasFloatColorBuffer) || createFboTarget(gl, w, h, false);
        bloomFboA = createFboTarget(gl, bw, bh, hasFloatColorBuffer) || createFboTarget(gl, bw, bh, false);
        bloomFboB = createFboTarget(gl, bw, bh, hasFloatColorBuffer) || createFboTarget(gl, bw, bh, false);
      };

      const entityPosArray = new Float32Array(MAX_SHADER_ENTITIES * 4);
      const entityMetaArray = new Float32Array(MAX_SHADER_ENTITIES * 4);
      const projPosArray = new Float32Array(MAX_SHADER_PROJECTILES * 4);
      const expPosArray = new Float32Array(MAX_SHADER_EXPLOSIONS * 4);
      const expMetaArray = new Float32Array(MAX_SHADER_EXPLOSIONS * 4);
      const shakenRot = new Float32Array(2);

      let animId = 0;
      const startTime = performance.now();
      let lastFrameTime = startTime;
      let fpsFrames = 0;
      let fpsWindowStart = startTime;

      const render = (now: number) => {
        const dtMs = now - lastFrameTime;
        lastFrameTime = now;
        const tSec = (now - startTime) * 0.001;

        const state = liveStateRef.current;
        const cfg = settingsRef.current;

        fpsFrames++;
        if (now - fpsWindowStart >= 450) {
          state.fps = Math.round((fpsFrames * 1000) / (now - fpsWindowStart));
          state.frameTimeMs = Number(((now - fpsWindowStart) / fpsFrames).toFixed(1));
          fpsFrames = 0;
          fpsWindowStart = now;
        } else if (dtMs > 0 && state.fps === 0) {
          state.fps = Math.round(1000 / dtMs);
          state.frameTimeMs = Number(dtMs.toFixed(1));
        }

        const scale = cfg.resolutionScale;
        const targetW = Math.max(320, Math.floor(canvas.clientWidth * scale));
        const targetH = Math.max(180, Math.floor(canvas.clientHeight * scale));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        ensureTargets(targetW, targetH);

        // Apply crisp damped camera trauma shake on explosions / impacts
        const shakeAmt = state.cameraShake * state.cameraShake * 0.028;
        shakenRot[0] = state.camera.rotation[0] + Math.sin(now * 0.065) * shakeAmt;
        shakenRot[1] = state.camera.rotation[1] + Math.cos(now * 0.078) * shakeAmt;

        const qualityNum =
          cfg.graphicsPreset === 'ultra' ? 2.0 : cfg.graphicsPreset === 'high' ? 1.0 : 0.0;

        // Pack active forward entities
        entityPosArray.fill(0);
        entityMetaArray.fill(0);
        const camZ = state.camera.position[2];
        let packed = 0;
        for (let i = 0; i < state.entities.length && packed < MAX_SHADER_ENTITIES; i++) {
          const e = state.entities[i];
          if (!e.active) continue;
          const dz = e.pos[2] - camZ;
          if (dz < -6 || dz > 142) continue;
          const base = packed * 4;
          entityPosArray[base] = e.pos[0];
          entityPosArray[base + 1] = e.pos[1];
          entityPosArray[base + 2] = e.pos[2];
          entityPosArray[base + 3] = e.radius;
          entityMetaArray[base] = ENTITY_TYPE_ID[e.kind];
          entityMetaArray[base + 1] = e.phase;
          entityMetaArray[base + 2] = e.yaw;
          entityMetaArray[base + 3] = 1.0;
          packed++;
        }

        // Pack active Pulse Bolts & Homing Missiles
        projPosArray.fill(0);
        let pPacked = 0;
        for (let i = 0; i < state.projectiles.length && pPacked < MAX_SHADER_PROJECTILES; i++) {
          const p = state.projectiles[i];
          if (!p.active) continue;
          const base = pPacked * 4;
          projPosArray[base] = p.pos[0];
          projPosArray[base + 1] = p.pos[1];
          projPosArray[base + 2] = p.pos[2];
          projPosArray[base + 3] = p.isMissile ? 2.0 : 1.0;
          pPacked++;
        }

        // Pack 3D Volumetric Fireball Explosions
        expPosArray.fill(0);
        expMetaArray.fill(0);
        let ePacked = 0;
        for (let i = 0; i < state.explosions.length && ePacked < MAX_SHADER_EXPLOSIONS; i++) {
          const ex = state.explosions[i];
          const normAge = Math.min(1, ex.age / Math.max(0.01, ex.maxAge));
          const curRad = ex.maxRadius * (0.25 + 0.75 * Math.pow(normAge, 0.55));
          const base = ePacked * 4;
          expPosArray[base] = ex.pos[0];
          expPosArray[base + 1] = ex.pos[1];
          expPosArray[base + 2] = ex.pos[2];
          expPosArray[base + 3] = curRad;
          expMetaArray[base] = normAge;
          expMetaArray[base + 1] = ex.style;
          expMetaArray[base + 2] = 1.0;
          expMetaArray[base + 3] = 0.0;
          ePacked++;
        }

        gl.bindVertexArray(vao);

        // --- PASS 1: Render HDR 3D World Scene to Offscreen FBO ---
        if (sceneFbo && bloomFboA && bloomFboB) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFbo.fbo);
          gl.viewport(0, 0, sceneFbo.w, sceneFbo.h);
        } else {
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.viewport(0, 0, targetW, targetH);
        }

        gl.useProgram(worldProg);
        gl.uniform2f(wLocs.uRes, targetW, targetH);
        gl.uniform1f(wLocs.uTime, tSec);
        gl.uniform3fv(wLocs.uCamPos, state.camera.position);
        gl.uniform2fv(wLocs.uCamRot, shakenRot);
        gl.uniform1f(wLocs.uCamRoll, state.camera.roll);
        gl.uniform1f(wLocs.uFov, state.camera.fov);
        gl.uniform1i(wLocs.uSector, sectorIdToIndex(sectorRef.current));
        gl.uniform1f(wLocs.uSunElev, cfg.sunElevation);
        gl.uniform1f(wLocs.uFogDens, cfg.fogDensity);
        gl.uniform1f(wLocs.uBoost, state.boostLevel);
        gl.uniform1f(wLocs.uChrono, state.chronoFactor);
        gl.uniform1f(wLocs.uDamage, state.damageFlash);
        gl.uniform1f(wLocs.uVolRays, cfg.volumetricRays ? 1.0 : 0.0);
        gl.uniform1f(wLocs.uQuality, qualityNum);
        gl.uniform4fv(wLocs.uEntityPos, entityPosArray);
        gl.uniform4fv(wLocs.uEntityMeta, entityMetaArray);
        gl.uniform4fv(wLocs.uProjPos, projPosArray);
        gl.uniform4fv(wLocs.uExpPos, expPosArray);
        gl.uniform4fv(wLocs.uExpMeta, expMetaArray);
        gl.uniform3fv(wLocs.uEmpOrigin, state.empOrigin);
        gl.uniform1f(wLocs.uEmpRadius, state.empRadius);
        gl.uniform1f(wLocs.uEmpStrength, state.empStrength);
        gl.drawArrays(gl.TRIANGLES, 0, 6);

        if (sceneFbo && bloomFboA && bloomFboB) {
          // --- PASS 2: Extract Bright HDR Highlights ---
          gl.bindFramebuffer(gl.FRAMEBUFFER, bloomFboA.fbo);
          gl.viewport(0, 0, bloomFboA.w, bloomFboA.h);
          gl.useProgram(extractProg);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, sceneFbo.tex);
          gl.uniform1i(exLocs.uScene, 0);
          gl.drawArrays(gl.TRIANGLES, 0, 6);

          // --- PASS 3: Horizontal Separable Blur (with subtle anamorphic width) ---
          gl.bindFramebuffer(gl.FRAMEBUFFER, bloomFboB.fbo);
          gl.viewport(0, 0, bloomFboB.w, bloomFboB.h);
          gl.useProgram(blurProg);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, bloomFboA.tex);
          gl.uniform1i(blLocs.uTex, 0);
          gl.uniform2f(blLocs.uDir, 1.45 / bloomFboA.w, 0.0);
          gl.drawArrays(gl.TRIANGLES, 0, 6);

          // --- PASS 4: Vertical Separable Blur ---
          gl.bindFramebuffer(gl.FRAMEBUFFER, bloomFboA.fbo);
          gl.viewport(0, 0, bloomFboA.w, bloomFboA.h);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, bloomFboB.tex);
          gl.uniform1i(blLocs.uTex, 0);
          gl.uniform2f(blLocs.uDir, 0.0, 1.0 / bloomFboB.h);
          gl.drawArrays(gl.TRIANGLES, 0, 6);

          // --- PASS 5: Final HDR Bloom + ACES Filmic + Chromatic Aberration Composite ---
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.viewport(0, 0, targetW, targetH);
          gl.useProgram(compositeProg);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, sceneFbo.tex);
          gl.uniform1i(cpLocs.uScene, 0);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, bloomFboA.tex);
          gl.uniform1i(cpLocs.uBloom, 1);
          gl.uniform1f(cpLocs.uBloomInt, cfg.bloomIntensity);
          gl.uniform1f(cpLocs.uBoost, state.boostLevel);
          gl.uniform1f(cpLocs.uChrono, state.chronoFactor);
          gl.uniform1f(cpLocs.uDamage, state.damageFlash);
          gl.uniform1f(cpLocs.uChromatic, cfg.chromaticAberration ? 1.0 : 0.0);
          gl.uniform1f(cpLocs.uTime, tSec);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        }

        animId = requestAnimationFrame(render);
      };

      animId = requestAnimationFrame(render);

      return () => {
        cancelAnimationFrame(animId);
        canvas.removeEventListener('webglcontextlost', handleContextLost);
        canvas.removeEventListener('webglcontextrestored', handleContextRestored);
        destroyFboTarget(gl, sceneFbo);
        destroyFboTarget(gl, bloomFboA);
        destroyFboTarget(gl, bloomFboB);
        gl.deleteProgram(worldProg);
        gl.deleteProgram(extractProg);
        gl.deleteProgram(blurProg);
        gl.deleteProgram(compositeProg);
        gl.deleteBuffer(buffer);
        gl.deleteVertexArray(vao);
      };
    }, [liveStateRef]);

    const sector = getSectorById(sectorId);

    if (webglUnavailable) {
      return (
        <div className="absolute inset-0 bg-[#06080E] overflow-hidden">
          <img
            src={sector.image}
            alt={sector.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-70"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#06080E] via-[#06080E]/50 to-transparent" />
          <div className="absolute bottom-6 left-6 text-sm text-slate-300 bg-[#0B0F19]/80 border border-white/10 px-4 py-2 rounded-lg">
            WebGL2 HDR renderer paused — displaying sector artwork.
          </div>
        </div>
      );
    }

    return (
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full block"
        aria-label="Solaris Drift 3D WebGL2 HDR Canyon Viewport"
      />
    );
  }
);
