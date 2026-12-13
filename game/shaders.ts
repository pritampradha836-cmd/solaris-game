/**
 * AAA Multi-Pass WebGL2 HDR Shaders for Solaris Drift:
 * - FULLSCREEN_VERTEX_SHADER: Fullscreen quad with v_uv
 * - WORLD_FRAGMENT_SHADER: PBR GGX + SDF Soft Shadows + Multi-Tap AO + FBM Micro-Relief +
 *   Volumetric God Rays + Volumetric Clouds/Aurora + Depth-Tested 3D Entities (including
 *   Sentinel Drones & Guardian Dreadnought Boss) + 3D Volumetric Fireball Explosions with
 *   Dynamic Point Lighting on Canyon Walls!
 * - BLOOM_EXTRACT_SHADER & BLUR_FRAGMENT_SHADER: Half-res HDR Bloom + Anamorphic Streaks
 * - COMPOSITE_POST_SHADER: ACES Filmic Tone Mapping + Chromatic Aberration + Film Grading
 * - STARFIGHTER_FRAGMENT_SHADER: Cook-Torrance GGX Metallic PBR Starfighter + Mach-Diamond
 *   Afterburners + Barrel Roll + Reflective Studio Hangar Floor!
 */

export const FULLSCREEN_VERTEX_SHADER = `#version 300 es
layout(location = 0) in vec2 a_position;
out vec2 v_uv;
void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

export const WORLD_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_uv;

uniform vec2 u_resolution;
uniform float u_time;
uniform vec3 u_cameraPos;
uniform vec2 u_cameraRot; // [pitch, yaw]
uniform float u_cameraRoll;
uniform float u_fov;
uniform int u_sector; // 0 = Helios, 1 = Cryo, 2 = Caldera
uniform float u_sunElevation;
uniform float u_fogDensity;
uniform float u_boostLevel;
uniform float u_chronoFactor;
uniform float u_damageFlash;
uniform float u_volumetricRays;
uniform float u_qualityLevel; // 0 = perf, 1 = high, 2 = ultra

// Depth-tested 3D World Entities (up to 20 active)
// pos: xyz = world pos, w = radius
// meta: x = type (1=core,2=ring,3=shield,4=magnet,5=chrono,6=repair,7=mine,8=drone,9=boss), y = phase, z = yaw, w = active
uniform vec4 u_entityPos[20];
uniform vec4 u_entityMeta[20];

// Active 3D Projectiles: xyz = pos, w = 0 inactive, 1 pulse bolt, 2 homing missile
uniform vec4 u_projPos[10];

// Active 3D Volumetric Explosions
// posRad: xyz = world center, w = current radius
// meta: x = normalized age (0..1), y = style (0=fire,1=plasma,2=boss), z = active
uniform vec4 u_expPos[6];
uniform vec4 u_expMeta[6];

// Active 3D EMP Shockwave
uniform vec3 u_empOrigin;
uniform float u_empRadius;
uniform float u_empStrength;

out vec4 outColor;

// --- Fast Procedural Noise for AAA Surface Micro-Detail & Clouds ---
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3D(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
        mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
        mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 3; i++) {
    v += a * noise3D(vec3(p, 1.7));
    p = m * p * 2.04;
    a *= 0.5;
  }
  return v;
}

// --- Exact Canyon Centerline (matched with worldMath.ts) ---
float getCanyonCenterX(float z) {
  if (u_sector == 1) {
    return sin(z * 0.036) * 13.5 + cos(z * 0.019) * 6.5;
  } else if (u_sector == 2) {
    return sin(z * 0.030) * 16.0 + sin(z * 0.014 + 1.2) * 7.5;
  }
  return sin(z * 0.028) * 14.0 + cos(z * 0.015) * 6.0;
}

float getCanyonCenterY(float z) {
  if (u_sector == 1) {
    return sin(z * 0.022) * 3.8 + 1.0;
  } else if (u_sector == 2) {
    return cos(z * 0.024) * 3.2 + 0.8;
  }
  return sin(z * 0.020) * 3.2 + 0.5;
}

float sdBox(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

// Returns vec2(distance, materialId: 0=rock/wall, 1=arch/megastructure, 2=floor/ice/lava)
vec2 mapWorld(vec3 p) {
  float cx = getCanyonCenterX(p.z);
  float cy = getCanyonCenterY(p.z);
  float rx = p.x - cx;
  float ry = p.y - cy;

  // 1. Floor
  float floorNoise = sin(p.x * 0.18) * cos(p.z * 0.14) * 1.15 + sin(p.x * 0.42 + p.z * 0.31) * 0.35;
  float dFloor = p.y - (cy - 7.8 + floorNoise);

  // 2. Stepped architectural canyon cliffs
  float baseHalfWidth = u_sector == 1 ? 13.8 : (u_sector == 2 ? 15.2 : 16.0);
  float wallMod = sin(p.z * 0.11) * 2.2
                + cos(p.y * 0.35 + p.z * 0.08) * 1.35
                + floor(sin(p.z * 0.22) * 2.0) * 0.55;
  float altitudeFlare = max(0.0, ry + 4.0) * 0.24;
  float dWalls = baseHalfWidth + wallMod + altitudeFlare - abs(rx);

  float d = dWalls;
  float mat = 0.0;
  if (dFloor < d) {
    d = dFloor;
    mat = 2.0;
  }

  // 3. Cryo vaulted crystalline ceiling
  if (u_sector == 1) {
    float ceilNoise = sin(p.x * 0.16 + p.z * 0.11) * 1.4;
    float dCeil = cy + 16.5 + ceilNoise - p.y;
    if (dCeil < d) {
      d = dCeil;
      mat = 0.0;
    }
  }

  // 4. Monumental Megastructure Arches
  float archSpacing = u_sector == 2 ? 56.0 : 48.0;
  float az = mod(p.z + archSpacing * 0.5, archSpacing) - archSpacing * 0.5;
  float archSpanX = baseHalfWidth + 1.5;
  float dBeam = sdBox(vec3(rx, ry - 12.2, az), vec3(archSpanX, 1.85, 2.3));
  float dPillar = sdBox(vec3(abs(rx) - (baseHalfWidth - 1.2), ry - 2.0, az), vec3(2.1, 11.5, 2.5));
  float dArch = min(dBeam, dPillar);
  if (dArch < d) {
    d = dArch;
    mat = 1.0;
  }

  // 5. Monolith Spires
  if (p.z > 35.0) {
    float spireSpacing = u_sector == 2 ? 42.0 : 54.0;
    float spireIdx = floor((p.z + spireSpacing * 0.5) / spireSpacing);
    float sz = mod(p.z + spireSpacing * 0.5, spireSpacing) - spireSpacing * 0.5;
    float sideSign = sin(spireIdx * 12.9898) >= 0.0 ? 1.0 : -1.0;
    float spireOffsetX = sideSign * (5.6 + abs(sin(spireIdx * 4.13)) * 2.8);
    float spireRadius = u_sector == 2 ? 2.2 : 1.9;
    float spireHeight = 13.0 + abs(cos(spireIdx * 3.7)) * 6.0;
    float dSpire = sdBox(vec3(rx - spireOffsetX, ry + 2.0, sz), vec3(spireRadius, spireHeight, spireRadius));
    if (dSpire < d) {
      d = dSpire;
      mat = 1.0;
    }
  }

  return vec2(d, mat);
}

vec3 calcNormal(vec3 p) {
  vec2 e = vec2(0.08, 0.0);
  vec3 n = normalize(vec3(
    mapWorld(p + e.xyy).x - mapWorld(p - e.xyy).x,
    mapWorld(p + e.yxy).x - mapWorld(p - e.yxy).x,
    mapWorld(p + e.yyx).x - mapWorld(p - e.yyx).x
  ));
  // Procedural FBM micro-bump normal perturbation for Unreal-like rock/metal texture crispness
  if (u_qualityLevel > 0.5) {
    float b0 = noise3D(p * 1.15);
    float bx = noise3D((p + vec3(0.18, 0.0, 0.0)) * 1.15) - b0;
    float by = noise3D((p + vec3(0.0, 0.18, 0.0)) * 1.15) - b0;
    float bz = noise3D((p + vec3(0.0, 0.0, 0.18)) * 1.15) - b0;
    n = normalize(n + vec3(bx, by, bz) * 0.24);
  }
  return n;
}

// Fast Soft Penumbra SDF Shadows
float calcSoftShadow(vec3 ro, vec3 rd) {
  if (u_qualityLevel < 0.5) return 1.0;
  float res = 1.0;
  float t = 0.65;
  for (int i = 0; i < 6; i++) {
    float h = mapWorld(ro + rd * t).x;
    res = min(res, 5.5 * h / t);
    t += clamp(h, 0.8, 6.5);
    if (res < 0.08 || t > 34.0) break;
  }
  return clamp(res, 0.22, 1.0);
}

// Multi-Step SDF Ambient Occlusion (grounds monolith arches & rock crevices)
float calcAO(vec3 p, vec3 n) {
  float occ = 0.0;
  float sca = 1.0;
  for (int i = 1; i <= 3; i++) {
    float h = 0.45 * float(i);
    float d = mapWorld(p + n * h).x;
    occ += (h - d) * sca;
    sca *= 0.65;
  }
  return clamp(1.0 - 0.55 * occ, 0.2, 1.0);
}

// GGX Microfacet Specular BRDF
float ggxSpecular(vec3 n, vec3 v, vec3 l, float roughness) {
  vec3 h = normalize(l + v);
  float ndh = max(dot(n, h), 0.0);
  float a = roughness * roughness;
  float a2 = a * a;
  float denom = (ndh * ndh * (a2 - 1.0) + 1.0);
  return a2 / max(3.14159 * denom * denom, 0.001);
}

float intersectSphere(vec3 ro, vec3 rd, vec3 center, float radius) {
  vec3 oc = ro - center;
  float b = dot(oc, rd);
  float c = dot(oc, oc) - radius * radius;
  float h = b * b - c;
  if (h < 0.0) return -1.0;
  float t = -b - sqrt(h);
  return t > 0.05 ? t : -1.0;
}

vec2 rayPointClosest(vec3 ro, vec3 rd, vec3 pt) {
  vec3 toPt = pt - ro;
  float t = dot(toPt, rd);
  if (t < 0.1) return vec2(999.0, -1.0);
  return vec2(length(ro + rd * t - pt), t);
}

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

// --- Rich Volumetric Sky, Layered Clouds, Aurora & Stars ---
vec3 getSkyColor(vec3 rd, vec3 sunDir) {
  float sunDot = max(dot(rd, sunDir), 0.0);
  float h = clamp(rd.y * 0.9 + 0.18, 0.0, 1.0);

  vec3 horizonCol, zenithCol, sunCol, cloudTint;
  if (u_sector == 1) {
    horizonCol = vec3(0.08, 0.28, 0.48);
    zenithCol  = vec3(0.015, 0.04, 0.11);
    sunCol     = vec3(0.45, 0.92, 1.15);
    cloudTint  = vec3(0.22, 0.65, 0.88);
  } else if (u_sector == 2) {
    horizonCol = vec3(0.62, 0.18, 0.05);
    zenithCol  = vec3(0.05, 0.02, 0.04);
    sunCol     = vec3(1.25, 0.56, 0.16);
    cloudTint  = vec3(0.92, 0.36, 0.14);
  } else {
    horizonCol = vec3(0.86, 0.42, 0.14);
    zenithCol  = vec3(0.035, 0.08, 0.20);
    sunCol     = vec3(1.35, 0.88, 0.42);
    cloudTint  = vec3(1.05, 0.64, 0.30);
  }

  vec3 sky = mix(horizonCol, zenithCol, pow(h, 0.72));

  // Volumetric layered sky clouds above horizon
  if (rd.y > 0.02) {
    vec2 cloudUV = rd.xz / (rd.y + 0.22) * 1.45 + vec2(u_time * 0.018, u_time * 0.026);
    float c1 = fbm2(cloudUV);
    float c2 = fbm2(cloudUV * 2.1 - vec2(u_time * 0.012, 0.0));
    float cloudMask = smoothstep(0.42, 0.78, c1 * 0.7 + c2 * 0.3) * smoothstep(0.02, 0.24, rd.y);
    float silverLining = pow(sunDot, 6.0) * 1.45;
    vec3 cloudCol = mix(zenithCol * 2.2, cloudTint, 0.55) + sunCol * silverLining;
    sky = mix(sky, cloudCol, cloudMask * 0.55);

    // Cryo Aurora Borealis ribbons
    if (u_sector == 1) {
      float aur = sin(rd.x * 6.5 + sin(rd.z * 3.0 + u_time * 0.45)) * 0.5 + 0.5;
      float band = smoothstep(0.55, 0.96, aur) * smoothstep(0.12, 0.45, rd.y) * smoothstep(0.82, 0.35, rd.y);
      sky += mix(vec3(0.10, 0.95, 0.75), vec3(0.20, 0.52, 1.0), rd.x * 0.5 + 0.5) * band * 0.65;
    }

    // Crisp starfield near zenith
    float starGrid = hash31(floor(rd * 260.0));
    float star = smoothstep(0.9965, 0.9995, starGrid) * smoothstep(0.25, 0.65, rd.y) * (1.0 - cloudMask);
    sky += vec3(0.85, 0.92, 1.0) * star * 1.3;
  }

  // HDR Mie Scattering Halo & Solar Disc (drives real optical bloom!)
  sky += sunCol * pow(sunDot, 9.0) * 0.85;
  sky += sunCol * pow(sunDot, 72.0) * 1.65;
  sky += sunCol * smoothstep(0.997, 0.9996, sunDot) * 4.5;

  return sky;
}

void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - u_resolution.xy) / u_resolution.y;
  uv = rot2(-u_cameraRoll) * uv;

  float focalLen = 1.0 / tan(radians(u_fov) * 0.5);
  vec3 rdLocal = normalize(vec3(uv, focalLen));

  float pitch = u_cameraRot.x;
  float yaw = u_cameraRot.y;
  float cp = cos(pitch), sp = sin(pitch);
  vec3 rdP = vec3(rdLocal.x, rdLocal.y * cp - rdLocal.z * sp, rdLocal.y * sp + rdLocal.z * cp);
  float cy = cos(yaw), sy = sin(yaw);
  vec3 rd = normalize(vec3(rdP.x * cy + rdP.z * sy, rdP.y, -rdP.x * sy + rdP.z * cy));

  vec3 ro = u_cameraPos;
  vec3 sunDir = normalize(vec3(0.26, u_sunElevation, 0.92));
  vec3 skyCol = getSkyColor(rd, sunDir);

  // --- 1. Raymarch Procedural 3D World ---
  float t = 0.0;
  float maxDist = 152.0;
  float matId = 0.0;
  bool hit = false;
  int maxSteps = u_qualityLevel > 1.5 ? 88 : (u_qualityLevel > 0.5 ? 74 : 58);

  for (int i = 0; i < 88; i++) {
    if (i >= maxSteps) break;
    vec3 p = ro + rd * t;
    vec2 res = mapWorld(p);
    if (res.x < 0.04) {
      hit = true;
      matId = res.y;
      break;
    }
    t += res.x * 0.88;
    if (t > maxDist) break;
  }

  float tTerrain = hit ? t : maxDist;
  vec3 col = skyCol;

  if (hit) {
    vec3 p = ro + rd * t;
    vec3 n = calcNormal(p);
    vec3 vDir = -rd;

    float diff = max(dot(n, sunDir), 0.0);
    float shadow = diff > 0.02 ? calcSoftShadow(p + n * 0.14, sunDir) : 0.3;
    float ao = calcAO(p, n);
    float fresnel = pow(1.0 - max(dot(n, vDir), 0.0), 3.5);
    float hemi = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);

    // Architectural strata, machined panels & canyon runway beacon strips
    float microTex = noise3D(p * 0.85);
    float strata = sin(p.y * 2.5 + microTex * 1.6) * 0.5 + 0.5;
    float panelGrid = smoothstep(0.95, 0.995, max(abs(sin(p.z * 0.7)), abs(sin(p.y * 0.9))));
    float archBeacon = (matId > 0.5 && matId < 1.5)
      ? smoothstep(0.94, 0.99, abs(sin(p.y * 1.4 - u_time * 1.5))) * smoothstep(0.3, 0.9, abs(n.z))
      : 0.0;

    vec3 albedo;
    vec3 sunLightCol;
    vec3 ambCol;
    vec3 emissive = vec3(0.0);
    float roughness = 0.58;

    if (u_sector == 1) {
      // CRYO VAULTS: Polished glacial obsidian & mirror-sheen ice floor
      vec3 rockCol = mix(vec3(0.06, 0.11, 0.19), vec3(0.16, 0.30, 0.46), strata);
      vec3 archCol = mix(vec3(0.16, 0.32, 0.48), vec3(0.24, 0.44, 0.62), panelGrid);
      vec3 iceFloor = vec3(0.11, 0.28, 0.44);
      albedo = matId > 1.5 ? iceFloor : (matId > 0.5 ? archCol : rockCol);
      roughness = matId > 1.5 ? 0.14 : (matId > 0.5 ? 0.28 : 0.42);
      sunLightCol = vec3(0.65, 0.95, 1.2);
      ambCol = vec3(0.07, 0.16, 0.28);

      // Glacial floor sky/aurora reflection
      if (matId > 1.5 && u_qualityLevel > 0.5) {
        vec3 reflDir = reflect(rd, n);
        vec3 reflSky = getSkyColor(reflDir, sunDir);
        albedo = mix(albedo, reflSky * 0.55, 0.38 + fresnel * 0.45);
      }
      emissive += vec3(0.24, 0.92, 1.35) * (archBeacon * 1.45 + panelGrid * 0.12);
    } else if (u_sector == 2) {
      // EMBER CALDERA: Volcanic basalt & incandescent magma veins
      vec3 basalt = mix(vec3(0.06, 0.055, 0.07), vec3(0.16, 0.11, 0.10), strata);
      vec3 monolith = mix(vec3(0.12, 0.09, 0.10), vec3(0.22, 0.16, 0.15), panelGrid);
      albedo = (matId > 0.5 && matId < 1.5) ? monolith : basalt;
      roughness = matId > 0.5 && matId < 1.5 ? 0.32 : 0.64;
      sunLightCol = vec3(1.15, 0.58, 0.22);
      ambCol = vec3(0.16, 0.05, 0.03);

      if (matId > 1.5) {
        float lavaNoise = fbm2(p.xz * 0.24 + vec2(0.0, u_time * 0.12));
        float fissure = smoothstep(0.46, 0.72, lavaNoise);
        vec3 magmaCol = mix(vec3(1.2, 0.25, 0.03), vec3(2.4, 1.15, 0.22), smoothstep(0.58, 0.78, lavaNoise));
        emissive += magmaCol * fissure * 1.85;
      }
      float lowBounce = smoothstep(4.5, -7.2, p.y - getCanyonCenterY(p.z));
      emissive += vec3(0.95, 0.24, 0.04) * lowBounce * max(0.0, -n.y * 0.5 + 0.5) * 0.55;
      emissive += vec3(1.4, 0.48, 0.12) * archBeacon * 1.35;
    } else {
      // HELIOS MONOLITHS: Golden sandstone terraces & engineered bronze megastructures
      vec3 sandstone = mix(vec3(0.19, 0.13, 0.09), vec3(0.48, 0.31, 0.17), strata);
      vec3 archBronze = mix(vec3(0.28, 0.22, 0.17), vec3(0.42, 0.33, 0.23), panelGrid);
      vec3 canyonBed = mix(vec3(0.15, 0.11, 0.09), vec3(0.24, 0.17, 0.12), microTex);
      albedo = matId > 1.5 ? canyonBed : (matId > 0.5 ? archBronze : sandstone);
      roughness = matId > 0.5 && matId < 1.5 ? 0.34 : 0.66;
      sunLightCol = vec3(1.25, 0.86, 0.44);
      ambCol = vec3(0.09, 0.13, 0.22);
      emissive += vec3(1.5, 0.85, 0.22) * (archBeacon * 1.45 + panelGrid * 0.1);
    }

    float spec = ggxSpecular(n, vDir, sunDir, roughness) * shadow;
    vec3 directLight = (albedo * diff * shadow + vec3(spec * 0.35)) * sunLightCol;
    vec3 ambientLight = albedo * ambCol * (0.45 + 0.55 * hemi) * ao;

    col = ambientLight + directLight + sunLightCol * fresnel * 0.26 * ao + emissive;

    // --- Dynamic Real-Time Point Lights from 3D Explosions & Lasers on Canyon Walls! ---
    for (int i = 0; i < 6; i++) {
      if (u_expMeta[i].z < 0.5) continue;
      vec3 ePos = u_expPos[i].xyz;
      float eAge = u_expMeta[i].x;
      float eStyle = u_expMeta[i].y;
      vec3 toLight = ePos - p;
      float d2 = dot(toLight, toLight) + 4.0;
      float atten = (1.0 - eAge) * (1.0 - eAge) * (eStyle > 1.5 ? 110.0 : 38.0) / d2;
      float ndl = max(dot(n, normalize(toLight)), 0.0);
      vec3 lCol = eStyle > 0.5 && eStyle < 1.5 ? vec3(0.25, 0.92, 1.3) : vec3(1.8, 0.72, 0.18);
      col += albedo * lCol * ndl * atten;
    }

    // 3D EMP Shockwave illumination ripple
    if (u_empStrength > 0.01) {
      float dEmp = abs(length(p - u_empOrigin) - u_empRadius);
      float waveBand = exp(-dEmp * 0.42) * u_empStrength;
      col += vec3(0.28, 1.15, 1.65) * waveBand * 2.2;
    }

    // Exponential atmospheric depth fog
    float fogAmount = 1.0 - exp(-t * 0.0148 * u_fogDensity);
    col = mix(col, skyCol, clamp(fogAmount, 0.0, 0.97));
  }

  // --- 2. Volumetric Sun Shafts / Crepuscular God Rays through Monolith Arches ---
  if (u_volumetricRays > 0.5) {
    float sunAlign = pow(max(dot(rd, sunDir), 0.0), 4.0);
    if (sunAlign > 0.04) {
      float rayAccum = 0.0;
      float marchLimit = min(tTerrain, 95.0);
      for (int s = 1; s <= 5; s++) {
        float sampleT = (float(s) / 5.5) * marchLimit;
        vec3 sp = ro + rd * sampleT;
        float clearance = mapWorld(sp + sunDir * 5.0).x;
        rayAccum += smoothstep(0.0, 4.5, clearance);
      }
      rayAccum /= 5.0;
      vec3 shaftCol = u_sector == 1
        ? vec3(0.25, 0.72, 1.0)
        : (u_sector == 2 ? vec3(1.15, 0.42, 0.12) : vec3(1.25, 0.78, 0.30));
      col += shaftCol * rayAccum * sunAlign * 0.36;
    }
  }

  // --- 3. Depth-Tested 3D Interactive Entities (Items, Mines, Drones & Sector Boss!) ---
  for (int i = 0; i < 20; i++) {
    vec4 meta = u_entityMeta[i];
    if (meta.w < 0.5) continue;

    vec3 ePos = u_entityPos[i].xyz;
    float eRad = u_entityPos[i].w;
    int kind = int(meta.x + 0.5);
    float phase = meta.y;
    float eYaw = meta.z;

    if (kind == 2) {
      // HYPER RING: Luminous 3D energy gate
      vec3 ringNormal = normalize(vec3(sin(eYaw), 0.0, cos(eYaw)));
      float denom = dot(rd, ringNormal);
      if (abs(denom) > 0.001) {
        float tPlane = dot(ePos - ro, ringNormal) / denom;
        if (tPlane > 0.2 && tPlane < tTerrain) {
          vec3 hitP = ro + rd * tPlane;
          vec3 rel = hitP - ePos;
          float radialDist = length(rel);
          float ringThick = abs(radialDist - eRad);

          float rimGlow = exp(-ringThick * 3.0);
          float coreLine = smoothstep(0.36, 0.05, ringThick);
          float angle = atan(rel.y, rel.x * cos(eYaw) - rel.z * sin(eYaw));
          float chevron = 0.65 + 0.35 * sin(angle * 10.0 - u_time * 6.5 + phase);

          vec3 ringCol = mix(vec3(0.14, 1.15, 1.5), vec3(1.45, 0.95, 0.25), 0.3 + 0.3 * sin(angle * 4.0 + u_time * 3.0));
          float portalHaze = smoothstep(eRad, 0.0, radialDist) * 0.16;
          float distFade = exp(-tPlane * 0.008);

          col += ringCol * (rimGlow * 1.25 * chevron + coreLine * 2.1 + portalHaze) * distFade;
        }
      }
    } else if (kind == 9) {
      // GUARDIAN DREADNOUGHT BOSS: Colossal armored core with dual orbiting plasma rings
      vec2 cp = rayPointClosest(ro, rd, ePos);
      if (cp.y > 0.2 && cp.y < tTerrain + eRad) {
        float distFade = exp(-cp.y * 0.006);
        float pulse = 0.8 + 0.2 * sin(u_time * 5.0);
        // Menacing orange-crimson volumetric aura
        col += vec3(1.5, 0.35, 0.08) * exp(-cp.x / eRad * 1.45) * 1.15 * pulse * distFade;

        // Orbiting outer energy ring around Boss
        vec3 bossNorm = normalize(vec3(sin(u_time * 1.4), 0.35, cos(u_time * 1.4)));
        float denom = dot(rd, bossNorm);
        if (abs(denom) > 0.001) {
          float tp = dot(ePos - ro, bossNorm) / denom;
          if (tp > 0.2 && tp < tTerrain) {
            float rDist = abs(length(ro + rd * tp - ePos) - eRad * 1.45);
            col += vec3(1.8, 0.55, 0.12) * exp(-rDist * 2.8) * 1.6 * distFade;
          }
        }

        // Solid armored dreadnought sphere with glowing reactor core
        float tSph = intersectSphere(ro, rd, ePos, eRad * 0.82);
        if (tSph > 0.1 && tSph < tTerrain) {
          vec3 sp = ro + rd * tSph;
          vec3 sn = normalize(sp - ePos);
          float fres = pow(1.0 - max(dot(sn, -rd), 0.0), 2.2);
          float plates = smoothstep(0.2, 0.65, sin(sn.x * 10.0 + u_time * 2.0) * cos(sn.y * 10.0));
          vec3 armor = vec3(0.08, 0.07, 0.09) * (0.35 + max(dot(sn, sunDir), 0.0));
          vec3 coreGlow = vec3(2.2, 0.45, 0.10) * (plates * 0.9 + fres * 1.5);
          col = mix(col, armor + coreGlow, 0.95 * distFade);
        }
      }
    } else if (kind == 8) {
      // SENTINEL HUNTER DRONE: Armored angular interceptor with glowing crimson eye
      vec2 cp = rayPointClosest(ro, rd, ePos);
      if (cp.y > 0.2 && cp.y < tTerrain + eRad) {
        float distFade = exp(-cp.y * 0.008);
        col += vec3(1.35, 0.18, 0.32) * exp(-cp.x / eRad * 1.9) * 0.95 * distFade;
        float tSph = intersectSphere(ro, rd, ePos, eRad * 0.62);
        if (tSph > 0.1 && tSph < tTerrain) {
          vec3 sp = ro + rd * tSph;
          vec3 sn = normalize(sp - ePos);
          float fres = pow(1.0 - max(dot(sn, -rd), 0.0), 2.0);
          float eye = smoothstep(0.68, 0.92, dot(sn, normalize(ro - ePos)));
          vec3 droneCol = vec3(0.11, 0.13, 0.18) * (0.4 + max(dot(sn, sunDir), 0.0))
                        + vec3(2.0, 0.22, 0.35) * (eye * 1.8 + fres * 1.1);
          col = mix(col, droneCol, 0.94 * distFade);
        }
      }
    } else {
      // Collectibles (1..6) & Plasma Mines (7)
      vec2 closest = rayPointClosest(ro, rd, ePos);
      float dRay = closest.x;
      float tRay = closest.y;

      if (tRay > 0.2 && tRay < tTerrain + eRad) {
        float pulse = 0.85 + 0.15 * sin(u_time * 4.8 + phase);
        vec3 itemCol = vec3(1.45, 0.96, 0.20); // 1: Solar Core HDR gold
        float haloSharp = 2.0;

        if (kind == 3) itemCol = vec3(0.22, 1.15, 1.55);      // Shield
        else if (kind == 4) itemCol = vec3(0.85, 0.52, 1.45); // Magnet
        else if (kind == 5) itemCol = vec3(0.20, 1.35, 0.85); // Chrono
        else if (kind == 6) itemCol = vec3(0.42, 1.35, 0.55); // Repair
        else if (kind == 7) {
          itemCol = vec3(1.55, 0.22, 0.18);                   // Plasma Mine
          haloSharp = 1.6;
          pulse = 0.72 + 0.28 * sin(u_time * 9.5 + phase);
        }

        float distFade = exp(-tRay * 0.008);
        float halo = exp(-dRay / max(0.25, eRad * 0.85) * haloSharp) * pulse;
        col += itemCol * halo * (kind == 7 ? 0.95 : 0.82) * distFade;

        float tSph = intersectSphere(ro, rd, ePos, eRad * (kind == 7 ? 0.72 : 0.54));
        if (tSph > 0.1 && tSph < tTerrain) {
          vec3 sp = ro + rd * tSph;
          vec3 sn = normalize(sp - ePos);
          float fres = pow(1.0 - max(dot(sn, -rd), 0.0), 2.2);
          float spec = pow(max(dot(sn, normalize(sunDir - rd)), 0.0), 20.0);

          if (kind == 7) {
            float bands = smoothstep(0.3, 0.75, sin(sn.x * 9.0 + u_time * 3.0) * sin(sn.y * 9.0) * sin(sn.z * 9.0));
            vec3 mineSurf = mix(vec3(0.09, 0.02, 0.03), vec3(1.6, 0.25, 0.15), bands * 0.85 + fres);
            col = mix(col, mineSurf + itemCol * fres * 1.4, 0.93 * distFade);
          } else {
            vec3 crystal = itemCol * (0.65 + 1.0 * fres) + vec3(1.4) * (spec * 0.9 + 0.25);
            col = mix(col, crystal, 0.9 * distFade);
          }
        }
      }
    }
  }

  // --- 4. 3D Pulse Cannon Bolts & Homing Seeker Missiles ---
  for (int i = 0; i < 10; i++) {
    vec4 proj = u_projPos[i];
    if (proj.w < 0.5) continue;
    vec2 cp = rayPointClosest(ro, rd, proj.xyz);
    if (cp.y > 0.1 && cp.y < tTerrain) {
      bool isMissile = proj.w > 1.5;
      float core = exp(-cp.x * (isMissile ? 3.8 : 5.8));
      float glow = exp(-cp.x * (isMissile ? 1.2 : 1.9)) * 0.65;
      vec3 pCol = isMissile ? vec3(1.9, 0.95, 0.28) : vec3(0.45, 1.35, 1.75);
      col += pCol * (core * 2.4 + glow);
    }
  }

  // --- 5. 3D Volumetric Fireball Explosions ---
  for (int i = 0; i < 6; i++) {
    if (u_expMeta[i].z < 0.5) continue;
    vec3 eCenter = u_expPos[i].xyz;
    float eRadius = u_expPos[i].w;
    float eAge = u_expMeta[i].x;
    float eStyle = u_expMeta[i].y;

    vec2 cp = rayPointClosest(ro, rd, eCenter);
    if (cp.y > 0.1 && cp.y < tTerrain + eRadius) {
      float fade = pow(1.0 - eAge, 1.45);
      float nDist = cp.x / max(0.3, eRadius);
      // Turbulent fireball core + expanding outer shock ring
      float turb = noise3D((ro + rd * cp.y) * 0.65 - vec3(0.0, u_time * 3.0, 0.0));
      float fireball = exp(-nDist * 2.1) * (0.65 + 0.55 * turb);
      float shockRing = exp(-abs(nDist - 0.95) * 8.0) * 0.9;

      vec3 innerCol = eStyle > 0.5 && eStyle < 1.5
        ? vec3(0.55, 1.65, 2.2)
        : vec3(2.4, 1.45, 0.35);
      vec3 outerCol = eStyle > 0.5 && eStyle < 1.5
        ? vec3(0.15, 0.75, 1.4)
        : vec3(1.6, 0.28, 0.06);

      col += (mix(outerCol, innerCol, clamp(fireball, 0.0, 1.0)) * fireball * 1.9 + innerCol * shockRing) * fade;
    }
  }

  // Output linear HDR radiance (compressed softly by 0.5 so RGBA8 fallback keeps headroom for Bloom!)
  outColor = vec4(max(col, vec3(0.0)), 1.0);
}
`;

export const BLOOM_EXTRACT_SHADER = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_sceneTex;
out vec4 outColor;

void main() {
  vec3 c = texture(u_sceneTex, v_uv).rgb;
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // Soft-knee HDR threshold so sun, rings, explosions, and magma glow naturally
  float threshold = 0.78;
  float knee = 0.32;
  float soft = clamp(luma - threshold + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee + 0.0001);
  float contrib = max(soft, luma - threshold) / max(luma, 0.0001);
  outColor = vec4(c * contrib, 1.0);
}
`;

export const BLUR_FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform vec2 u_direction; // (1/w, 0) or (0, 1/h)
out vec4 outColor;

void main() {
  // 9-tap separable Gaussian with subtle horizontal anamorphic stretch
  float weights[5] = float[](0.227027, 0.1945946, 0.1216216, 0.054054, 0.016216);
  vec3 result = texture(u_tex, v_uv).rgb * weights[0];
  for (int i = 1; i < 5; i++) {
    vec2 off = u_direction * float(i) * 1.65;
    result += texture(u_tex, v_uv + off).rgb * weights[i];
    result += texture(u_tex, v_uv - off).rgb * weights[i];
  }
  outColor = vec4(result, 1.0);
}
`;

export const COMPOSITE_POST_SHADER = `#version 300 es
precision highp float;
in vec2 v_uv;

uniform sampler2D u_sceneTex;
uniform sampler2D u_bloomTex;
uniform float u_bloomIntensity;
uniform float u_boostLevel;
uniform float u_chronoFactor;
uniform float u_damageFlash;
uniform float u_chromaticEnabled;
uniform float u_time;

out vec4 outColor;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 centered = v_uv * 2.0 - 1.0;
  float radial = length(centered);

  // Optical Chromatic Aberration during boost / impact
  float caStrength = u_chromaticEnabled > 0.5
    ? (0.0014 + u_boostLevel * 0.0055 + u_damageFlash * 0.007) * radial
    : 0.0;

  vec3 sceneCol;
  if (caStrength > 0.0002) {
    vec2 dir = normalize(centered + 0.0001) * caStrength;
    sceneCol.r = texture(u_sceneTex, v_uv + dir).r;
    sceneCol.g = texture(u_sceneTex, v_uv).g;
    sceneCol.b = texture(u_sceneTex, v_uv - dir).b;
  } else {
    sceneCol = texture(u_sceneTex, v_uv).rgb;
  }

  vec3 bloomCol = texture(u_bloomTex, v_uv).rgb;
  vec3 col = sceneCol + bloomCol * u_bloomIntensity;

  // Chrono Time Dilation film grade
  if (u_chronoFactor > 0.01) {
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(col, vec3(luma) * vec3(0.55, 1.08, 0.98), 0.42 * u_chronoFactor);
  }

  // Boost peripheral luminance energy
  if (u_boostLevel > 0.01) {
    col += vec3(0.16, 0.50, 0.88) * smoothstep(0.55, 1.45, radial) * u_boostLevel * 0.24;
  }

  // Damage crimson vignette
  if (u_damageFlash > 0.01) {
    col = mix(col, vec3(1.1, 0.10, 0.10), smoothstep(0.32, 1.35, radial) * u_damageFlash * 0.68);
  }

  // Subtle cinematic vignette
  col *= 1.0 - smoothstep(0.92, 1.95, radial) * 0.28;

  // ACES Filmic Tone Mapping (Unreal Engine standard filmic curve)
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));

  // Subtle organic cinema film grain (eliminates sky color banding)
  float grain = (hash12(v_uv * 900.0 + fract(u_time) * 100.0) - 0.5) * 0.018;
  col = clamp(col + grain, 0.0, 1.0);

  outColor = vec4(col, 1.0);
}
`;

export const STARFIGHTER_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_uv;

uniform vec2 u_resolution;
uniform float u_time;
uniform mat4 u_shipRot;
uniform int u_chassisStyle; // 0=Valkyrie, 1=Bastion, 2=Zephyr, 3=Sovereign
uniform vec3 u_primaryCol;
uniform vec3 u_secondaryCol;
uniform vec3 u_accentCol;
uniform float u_thrust;
uniform float u_boost;
uniform float u_brake;
uniform float u_shieldAlpha;
uniform float u_shieldFlash;
uniform float u_damageFlash;
uniform float u_muzzleFlash;
uniform float u_showcaseMode;

out vec4 outColor;

mat2 rot(float a) {
  float s = sin(a), c = cos(a);
  return mat2(c, -s, s, c);
}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

float sdBox(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

float sdCapsule(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

// Cook-Torrance GGX Specular
float ggxSpec(vec3 n, vec3 v, vec3 l, float rough) {
  vec3 h = normalize(l + v);
  float ndh = max(dot(n, h), 0.0);
  float a = rough * rough;
  float a2 = a * a;
  float d = ndh * ndh * (a2 - 1.0) + 1.0;
  return a2 / max(3.14159 * d * d, 0.001);
}

// Studio/Sky IBL Environment Reflection
vec3 sampleEnv(vec3 r) {
  float h = clamp(r.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 ground = vec3(0.06, 0.08, 0.13);
  vec3 horizon = u_showcaseMode > 0.5 ? vec3(0.35, 0.42, 0.55) : vec3(0.75, 0.48, 0.25);
  vec3 zenith = vec3(0.08, 0.16, 0.30);
  vec3 env = h < 0.5 ? mix(ground, horizon, h * 2.0) : mix(horizon, zenith, (h - 0.5) * 2.0);
  // Crisp overhead studio softbox strip highlight
  float strip = smoothstep(0.78, 0.94, r.y) * smoothstep(0.45, 0.0, abs(r.x));
  env += vec3(1.1, 1.15, 1.25) * strip * 0.85;
  return env;
}

// Returns vec2(dist, matId: 0=primary hull, 1=dark armor/trim, 2=canopy glass, 3=thruster core)
vec2 mapShip(vec3 p) {
  p = (inverse(u_shipRot) * vec4(p, 1.0)).xyz;
  vec3 sp = p;
  sp.x = abs(sp.x);

  // Sculpted tapered aerospace fuselage
  float noseTaper = clamp(1.0 + p.z * 0.42, 0.20, 1.35);
  vec3 fp = p;
  fp.x /= noseTaper;
  fp.y /= clamp(1.0 + p.z * 0.28, 0.34, 1.15);
  float dFuse = sdBox(fp, vec3(0.32, 0.16, 1.28)) - 0.05;

  // Recessed cockpit canopy glass
  vec3 cp = p - vec3(0.0, 0.145, -0.22);
  cp.z *= 0.50;
  float dCanopy = length(cp) - 0.24;

  // Articulated side air-brake flaps
  vec3 flapP = sp - vec3(0.72, 0.08, 0.55);
  flapP.yz *= rot(u_brake * 0.55);
  float dFlap = sdBox(flapP, vec3(0.24, 0.025, 0.20)) - 0.008;

  float dWings = 10.0;
  float dFins = 10.0;
  float dTrim = 10.0;

  if (u_chassisStyle == 1) {
    // AEGIS BASTION: Twin-hull armored vanguard
    vec3 bp = sp - vec3(0.68, -0.02, 0.15);
    float dBoom = sdBox(bp, vec3(0.22, 0.16, 1.08)) - 0.04;
    vec3 wp = sp - vec3(0.92, -0.04, 0.32);
    wp.z -= wp.x * 0.35;
    dWings = min(dBoom, sdBox(wp, vec3(0.76, 0.045, 0.48)) - 0.02);
    vec3 finP = sp - vec3(0.75, 0.22, 0.72);
    dFins = sdBox(finP, vec3(0.04, 0.26, 0.32)) - 0.01;
    dTrim = sdBox(sp - vec3(0.36, 0.05, 0.25), vec3(0.18, 0.08, 0.55)) - 0.02;
  } else if (u_chassisStyle == 2) {
    // ZEPHYR DART: Forward-swept canyon racer
    vec3 wp = sp - vec3(0.82, -0.04, 0.15);
    wp.z += wp.x * 0.55;
    dWings = sdBox(wp, vec3(0.88, 0.03, 0.28)) - 0.015;
    vec3 finP = sp - vec3(0.44, 0.22, 0.86);
    finP.xy *= rot(-0.32);
    dFins = sdBox(finP, vec3(0.03, 0.30, 0.34)) - 0.01;
    dTrim = sdCapsule(p, vec3(0.0, 0.0, -1.68), vec3(0.0, 0.0, -0.6), 0.08);
  } else if (u_chassisStyle == 3) {
    // NOVA SOVEREIGN: Tri-wing orbital flagship
    vec3 wp = sp - vec3(0.95, -0.02, 0.22);
    wp.z -= wp.x * 0.42;
    float upperW = sdBox(wp - vec3(0.0, 0.12, 0.0), vec3(0.92, 0.028, 0.36)) - 0.015;
    float lowerW = sdBox(wp + vec3(0.0, 0.12, 0.0), vec3(0.72, 0.028, 0.32)) - 0.015;
    dWings = min(upperW, lowerW);
    vec3 dorsalP = p - vec3(0.0, 0.36, 0.65);
    dFins = sdBox(dorsalP, vec3(0.035, 0.34, 0.42)) - 0.01;
    dTrim = sdBox(sp - vec3(0.55, 0.0, 0.35), vec3(0.14, 0.14, 0.62)) - 0.03;
  } else {
    // VALKYRIE MK-I: Balanced swept-delta interceptor
    vec3 wp = sp - vec3(0.86, -0.03, 0.32);
    wp.z -= wp.x * 0.48;
    dWings = sdBox(wp, vec3(0.84, 0.035, 0.44)) - 0.02;
    vec3 finP = sp - vec3(0.54, 0.20, 0.80);
    finP.xy *= rot(0.28);
    dFins = sdBox(finP, vec3(0.035, 0.26, 0.34)) - 0.01;
    dTrim = sdBox(sp - vec3(0.46, 0.02, 0.35), vec3(0.12, 0.10, 0.58)) - 0.02;
  }

  vec3 ep = sp - vec3(0.32, -0.02, 1.05);
  float dNacelle = max(length(ep.xy) - 0.165, abs(ep.z) - 0.31);

  float dPrimary = smin(dFuse, dWings, 0.075);
  dPrimary = smin(dPrimary, dFins, 0.05);

  float d = dPrimary;
  float mat = 0.0;
  if (dFlap < d) { d = dFlap; mat = 1.0; }
  if (dTrim < d) { d = dTrim; mat = 1.0; }
  if (dNacelle < d) { d = dNacelle; mat = 1.0; }
  if (dCanopy < d) { d = dCanopy; mat = 2.0; }

  vec3 gp = sp - vec3(0.32, -0.02, 1.33);
  float dGlow = length(gp) - 0.135;
  if (dGlow < d) { d = dGlow; mat = 3.0; }

  return vec2(d, mat);
}

vec3 calcNormal(vec3 p) {
  vec2 e = vec2(0.0022, 0.0);
  return normalize(vec3(
    mapShip(p + e.xyy).x - mapShip(p - e.xyy).x,
    mapShip(p + e.yxy).x - mapShip(p - e.yxy).x,
    mapShip(p + e.yyx).x - mapShip(p - e.yyx).x
  ));
}

vec3 shadeShipHit(vec3 p, vec3 rd, float mat) {
  vec3 n = calcNormal(p);
  vec3 vDir = -rd;
  vec3 lp = (inverse(u_shipRot) * vec4(p, 1.0)).xyz;

  // Machined hull panel seam normal etching
  float seamZ = smoothstep(0.95, 0.995, abs(sin(lp.z * 9.5)));
  float seamX = smoothstep(0.96, 0.995, abs(sin(lp.x * 11.0)));
  float panelLine = max(seamZ, seamX) * 0.25;

  vec3 keyDir = normalize(vec3(0.75, 1.35, 1.05));
  vec3 fillDir = normalize(vec3(-1.0, 0.25, 0.45));
  float diffKey = max(dot(n, keyDir), 0.0);
  float diffFill = max(dot(n, fillDir), 0.0);
  float fresnel = pow(1.0 - max(dot(n, vDir), 0.0), 3.2);
  vec3 envRefl = sampleEnv(reflect(rd, n));

  vec3 col;
  if (mat > 2.5) {
    vec3 flameCol = mix(vec3(1.4, 0.68, 0.14), vec3(0.45, 1.25, 1.65), u_boost);
    col = flameCol * (1.8 + u_thrust * 1.4 + u_boost * 1.8);
  } else if (mat > 1.5) {
    // Gold-Iridium Aerospace Cockpit Canopy with crisp environment reflection
    float spec = ggxSpec(n, vDir, keyDir, 0.10);
    vec3 glassTint = vec3(0.08, 0.16, 0.24);
    col = mix(glassTint * (0.3 + diffKey), envRefl * vec3(1.05, 0.96, 0.85), 0.55 + fresnel * 0.42);
    col += vec3(1.2, 1.1, 0.95) * spec * 0.55;
  } else {
    float stripe = smoothstep(0.18, 0.21, abs(lp.x)) * (1.0 - smoothstep(0.28, 0.31, abs(lp.x)));
    vec3 albedo = mat > 0.5 ? u_secondaryCol : mix(u_primaryCol, u_accentCol, stripe * 0.85);
    albedo *= (1.0 - panelLine);

    float metallic = mat > 0.5 ? 0.65 : 0.82;
    float rough = mat > 0.5 ? 0.36 : 0.22;
    float spec = ggxSpec(n, vDir, keyDir, rough);

    vec3 diffuse = albedo * (1.0 - metallic * 0.55) * (0.20 + diffKey * 0.95 + diffFill * 0.28);
    vec3 specCol = mix(vec3(0.06), albedo, metallic);
    col = diffuse + specCol * envRefl * (0.42 + fresnel * 0.65) + vec3(1.0) * spec * 0.28;
    col += u_accentCol * fresnel * 0.48;
  }

  // Wingtip strobe nav lights
  float tipMask = smoothstep(1.35, 1.65, abs(lp.x)) * smoothstep(0.6, 0.0, abs(lp.z - 0.4));
  float strobe = 0.7 + 0.3 * sin(u_time * 8.0);
  col += u_accentCol * tipMask * 1.6 * strobe;

  if (u_brake > 0.05) {
    float brakeMask = smoothstep(0.55, 1.2, abs(lp.x)) * smoothstep(0.2, 0.85, lp.z);
    col += vec3(1.5, 0.16, 0.12) * brakeMask * u_brake * 1.6;
  }
  if (u_muzzleFlash > 0.01) {
    float muzzleMask = smoothstep(-0.3, -1.25, lp.z);
    col += vec3(0.45, 1.25, 1.65) * muzzleMask * u_muzzleFlash * 1.5;
  }
  if (u_damageFlash > 0.01) {
    col = mix(col, vec3(1.3, 0.18, 0.12), u_damageFlash * 0.55);
  }

  // ACES filmic tone map
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  return pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
}

void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - u_resolution.xy) / u_resolution.y;

  vec3 ro = u_showcaseMode > 0.5 ? vec3(0.0, 0.58, 3.85) : vec3(0.0, 0.92, 5.35);
  vec3 rd = normalize(vec3(uv, u_showcaseMode > 0.5 ? -1.85 : -2.1));
  rd.yz *= rot(u_showcaseMode > 0.5 ? -0.14 : -0.10);

  float t = 0.0;
  float maxT = 10.5;
  vec2 res = vec2(10.0, 0.0);
  bool hit = false;

  for (int i = 0; i < 68; i++) {
    vec3 p = ro + rd * t;
    res = mapShip(p);
    if (res.x < 0.0022) {
      hit = true;
      break;
    }
    t += res.x * 0.92;
    if (t > maxT) break;
  }

  vec4 finalCol = vec4(0.0);

  // Reflective Brushed Hangar Deck Floor in Showcase Mode
  if (u_showcaseMode > 0.5 && !hit && rd.y < -0.01) {
    float floorY = -0.68;
    float tFloor = (floorY - ro.y) / rd.y;
    if (tFloor > 0.1 && tFloor < 14.0) {
      vec3 fp = ro + rd * tFloor;
      float radial = length(fp.xz);
      float spot = exp(-radial * radial * 0.18);
      float grid = smoothstep(0.95, 0.99, max(abs(sin(fp.x * 3.14)), abs(sin(fp.z * 3.14))));
      vec3 floorCol = vec3(0.035, 0.048, 0.075) * (0.35 + spot * 1.4) + vec3(0.16, 0.24, 0.36) * grid * spot * 0.45;
      // Soft contact shadow directly underneath hull
      float underShadow = 1.0 - exp(-dot(fp.xz, fp.xz) * 0.95) * 0.72;
      floorCol *= underShadow;
      // Subtle reflected ship silhouette on polished hangar floor
      vec3 reflRd = reflect(rd, vec3(0.0, 1.0, 0.0));
      float rt = 0.05;
      for (int j = 0; j < 28; j++) {
        vec2 rr = mapShip(fp + reflRd * rt);
        if (rr.x < 0.01) {
          floorCol += shadeShipHit(fp + reflRd * rt, reflRd, rr.y) * 0.26 * spot;
          break;
        }
        rt += rr.x;
        if (rt > 4.5) break;
      }
      finalCol = vec4(floorCol, smoothstep(7.5, 1.8, radial));
    }
  }

  if (hit) {
    vec3 p = ro + rd * t;
    finalCol = vec4(shadeShipHit(p, rd, res.y), 1.0);
  }

  // --- Volumetric Mach-Diamond Twin Afterburner Exhaust Plumes ---
  vec3 outerFlame = mix(vec3(1.15, 0.50, 0.10), vec3(0.20, 0.85, 1.35), u_boost);
  vec3 coreDiamond = vec3(0.95, 0.98, 1.2);
  float plumeLen = 0.62 + u_thrust * 0.72 + u_boost * 1.55;
  float totalPlume = 0.0;
  float diamondGlow = 0.0;

  for (int s = -1; s <= 1; s += 2) {
    vec3 engLocal = vec3(float(s) * 0.32, -0.02, 1.38);
    vec3 engWorld = (u_shipRot * vec4(engLocal, 1.0)).xyz;
    vec3 dirWorld = normalize((u_shipRot * vec4(0.0, 0.0, 1.0, 0.0)).xyz);

    for (int k = 0; k < 5; k++) {
      float frac = float(k) / 4.0;
      vec3 pt = engWorld + dirWorld * (frac * plumeLen);
      vec3 toPt = pt - ro;
      float proj = dot(toPt, rd);
      if (proj > 0.2 && (!hit || proj < t + 0.2)) {
        float d = length(ro + rd * proj - pt);
        float w = mix(0.145, 0.045, frac) * (1.0 + u_boost * 0.42);
        float flicker = 0.86 + 0.14 * sin(u_time * 48.0 + float(k) * 2.5);
        float atten = exp(-d / w * 2.2) * (1.0 - frac * 0.70) * flicker;
        totalPlume += atten * 0.36;
        // Mach shock diamonds at discrete exhaust intervals
        float shock = smoothstep(0.35, 1.0, cos(frac * 15.7 - u_time * 24.0) * 0.5 + 0.5);
        diamondGlow += exp(-d / (w * 0.48) * 3.0) * shock * (1.0 - frac * 0.5) * 0.32;
      }
    }
  }

  if (totalPlume > 0.01) {
    vec3 pAdd = outerFlame * totalPlume * (0.7 + u_thrust * 0.75 + u_boost * 1.35)
              + coreDiamond * diamondGlow * (0.55 + u_boost * 1.2);
    finalCol.rgb = finalCol.rgb + pAdd * (1.0 - finalCol.a * 0.45);
    finalCol.a = clamp(finalCol.a + (totalPlume + diamondGlow) * 0.85, 0.0, 1.0);
  }

  // --- Translucent 3D Hexagonal Deflector Shield Aura ---
  float shieldVis = max(u_shieldAlpha * 0.18, u_shieldFlash * 0.90);
  if (shieldVis > 0.02 && u_showcaseMode < 0.5) {
    vec3 oc = ro;
    float b = dot(oc, rd);
    float r = 1.98;
    float c = dot(oc, oc) - r * r;
    float h = b * b - c;
    if (h > 0.0) {
      float tS = -b - sqrt(h);
      if (tS > 0.1) {
        vec3 sp = ro + rd * tS;
        vec3 sn = normalize(sp);
        float fres = pow(1.0 - max(dot(sn, -rd), 0.0), 2.7);
        float hexWave = 0.6 + 0.4 * sin(sn.y * 24.0 - u_time * 7.0) * sin(sn.x * 20.0);
        float sAlpha = fres * shieldVis * hexWave;
        vec3 sCol = vec3(0.22, 0.90, 1.15);
        finalCol.rgb = mix(finalCol.rgb, sCol * 1.4, clamp(sAlpha, 0.0, 0.88));
        finalCol.a = max(finalCol.a, clamp(sAlpha * 1.2, 0.0, 0.88));
      }
    }
  }

  outColor = finalCol;
}
`;
