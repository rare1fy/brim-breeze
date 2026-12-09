// Animal Crossing: New Horizons (动森) Dynamic Time-of-Day & Weather Atmosphere Presets.
// 4 clean, matte, zero-grease island moods that cross-fade smoothly across sky, clouds, sun/moon/stars,
// ocean, directional sun shadow angle, hemisphere bounce, post-FX grade, and live 3D weather particles!

import * as THREE from 'three';

export type WeatherId = 'sunny' | 'sakura_sunset' | 'rainy_mint' | 'starry_breeze';

export const WEATHER_ORDER: readonly WeatherId[] = [
  'sunny',
  'sakura_sunset',
  'rainy_mint',
  'starry_breeze',
];

export interface WeatherPreset {
  id: WeatherId;
  label: string;
  toast: string;
  // Vista sky & ocean colors (sRGB hex)
  clearHex: number;
  skyTop: number;
  skyMid: number;
  skyLow: number;
  cloudTop: number;
  cloudShade: number;
  cloudCover: number; // 0.7..1.45
  seaFar: number;
  seaMid: number;
  seaNear: number;
  foamColor: number;
  sandColor: number;
  sunStrength: number; // 0..1 visible glowing sun disc
  sunColor: number;
  sunX: number; // normalized horizon x (-0.4..0.4)
  sunY: number; // height above horizon (0.04..0.38)
  moonStrength: number; // 0..1 crescent moon + moonpath
  starStrength: number; // 0..1 twinkling stars + shooting stars
  rainStrength: number; // 0..1 slanted rain + sea ripples
  petalStrength: number; // 0..1 drifting cherry blossom petals
  fireflyStrength: number; // 0..1 warm glowing fireflies
  // Vista 3D tree/awning lighting
  vistaHemiSky: number;
  vistaHemiGround: number;
  vistaHemiInt: number;
  vistaSunColor: number;
  vistaSunInt: number;
  // Main 3D bar & board studio lighting (sun literally sweeps across the counter!)
  keyPos: [number, number, number];
  keyColor: number;
  keyIntensity: number;
  fillPos: [number, number, number];
  fillColor: number;
  fillIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  // Post-FX daylight filmic grade
  exposure: number;
  vignette: number;
  saturation: number;
  highTint: [number, number, number];
  lowTint: [number, number, number];
  // Outer desktop page CSS gradient
  pageGradient: string;
}

export const WEATHER_PRESETS: Record<WeatherId, WeatherPreset> = {
  sunny: {
    id: 'sunny',
    label: '晴朗午后',
    toast: '晴朗午后 · 海岛微风',
    clearHex: 0x8ad8fb,
    skyTop: 0x2ea4f6,
    skyMid: 0x6ed2fd,
    skyLow: 0xcdf5ff,
    cloudTop: 0xffffff,
    cloudShade: 0xc2e2fa,
    cloudCover: 1.0,
    seaFar: 0x16accb,
    seaMid: 0x26ced4,
    seaNear: 0x74f0e6,
    foamColor: 0xffffff,
    sandColor: 0xffe4aa,
    sunStrength: 0.24,
    sunColor: 0xfff8dc,
    sunX: -0.26,
    sunY: 0.36,
    moonStrength: 0.0,
    starStrength: 0.0,
    rainStrength: 0.0,
    petalStrength: 0.0,
    fireflyStrength: 0.0,
    vistaHemiSky: 0xffffff,
    vistaHemiGround: 0xe6dac4,
    vistaHemiInt: 1.24,
    vistaSunColor: 0xfff8e8,
    vistaSunInt: 1.30,
    keyPos: [-4.8, 8.6, 3.6],
    keyColor: 0xfffbf4,
    keyIntensity: 1.66,
    fillPos: [4.6, 6.6, 5.8],
    fillColor: 0xeef8ff,
    fillIntensity: 0.36,
    hemiSky: 0xf8feff,
    hemiGround: 0xe2d0c0,
    hemiIntensity: 0.62,
    exposure: 0.99,
    vignette: 0.04,
    saturation: 1.04,
    highTint: [1.012, 1.002, 0.996],
    lowTint: [0.974, 0.992, 1.028],
    pageGradient: 'radial-gradient(ellipse at 50% 18%, #7ed5fc 0%, #c6f3ef 56%, #fff1d4 100%)',
  },

  sakura_sunset: {
    id: 'sakura_sunset',
    label: '橘粉黄昏',
    toast: '橘粉黄昏 · 樱花微风',
    clearHex: 0xfec4ce,
    skyTop: 0x628cd8,
    skyMid: 0xf79cb8,
    skyLow: 0xffd699,
    cloudTop: 0xfff2e4,
    cloudShade: 0xe29eb8,
    cloudCover: 1.08,
    seaFar: 0x5c84c4,
    seaMid: 0x74b8c8,
    seaNear: 0xf4c4a2,
    foamColor: 0xfff5ec,
    sandColor: 0xf5cfa2,
    sunStrength: 0.94,
    sunColor: 0xffe896,
    sunX: -0.14,
    sunY: 0.11,
    moonStrength: 0.0,
    starStrength: 0.08,
    rainStrength: 0.0,
    petalStrength: 1.0,
    fireflyStrength: 0.0,
    vistaHemiSky: 0xffeae0,
    vistaHemiGround: 0xe0c4cc,
    vistaHemiInt: 1.20,
    vistaSunColor: 0xffd2a8,
    vistaSunInt: 1.28,
    // Low raking sunset sun casts warm cozy long diagonal shadows (vibrant ACNH peach-sakura sunset!)
    keyPos: [-7.4, 5.2, 1.6],
    keyColor: 0xffd8b2,
    keyIntensity: 1.68,
    fillPos: [4.8, 6.4, 5.4],
    fillColor: 0xfcecf4,
    fillIntensity: 0.36,
    hemiSky: 0xffe8dc,
    hemiGround: 0xd6b4bc,
    hemiIntensity: 0.60,
    exposure: 0.98,
    vignette: 0.05,
    saturation: 1.05,
    highTint: [1.036, 0.998, 0.962],
    lowTint: [0.985, 0.975, 1.034],
    pageGradient: 'radial-gradient(ellipse at 50% 18%, #f9acc4 0%, #ffe0b8 55%, #fff2dc 100%)',
  },

  rainy_mint: {
    id: 'rainy_mint',
    label: '薄荷阵雨',
    toast: '薄荷阵雨 · 治愈听雨',
    clearHex: 0x9ad4e2,
    skyTop: 0x5aa4cc,
    skyMid: 0x90cee2,
    skyLow: 0xc8eef0,
    cloudTop: 0xf0fafc,
    cloudShade: 0x9bc2d4,
    cloudCover: 1.48,
    seaFar: 0x2c9ab8,
    seaMid: 0x4cc4c6,
    seaNear: 0x92eee6,
    foamColor: 0xf2fcfb,
    sandColor: 0xf0dab6,
    sunStrength: 0.0,
    sunColor: 0xe8f6fa,
    sunX: 0.0,
    sunY: 0.34,
    moonStrength: 0.0,
    starStrength: 0.0,
    rainStrength: 1.0,
    petalStrength: 0.0,
    fireflyStrength: 0.0,
    vistaHemiSky: 0xf2fbfe,
    vistaHemiGround: 0xc4dce0,
    vistaHemiInt: 1.22,
    vistaSunColor: 0xf4fcff,
    vistaSunInt: 0.96,
    // Fresh airy ACNH coastal rain shower!
    keyPos: [-2.2, 9.6, 4.2],
    keyColor: 0xf2faff,
    keyIntensity: 1.38,
    fillPos: [4.2, 7.0, 5.6],
    fillColor: 0xe4f5fa,
    fillIntensity: 0.44,
    hemiSky: 0xecf9fc,
    hemiGround: 0xbed4da,
    hemiIntensity: 0.70,
    exposure: 0.96,
    vignette: 0.05,
    saturation: 1.01,
    highTint: [0.986, 1.006, 1.022],
    lowTint: [0.962, 0.996, 1.034],
    pageGradient: 'radial-gradient(ellipse at 50% 18%, #88c8de 0%, #bfe8ea 55%, #eaf4ef 100%)',
  },

  starry_breeze: {
    id: 'starry_breeze',
    label: '星月晚风',
    toast: '星月晚风 · 萤火晚安',
    clearHex: 0x3664b0,
    skyTop: 0x1c3e88,
    skyMid: 0x3866b8,
    skyLow: 0x76b0e4,
    cloudTop: 0xaccaf2,
    cloudShade: 0x5072b0,
    cloudCover: 0.78,
    seaFar: 0x1c4e92,
    seaMid: 0x2a7ab6,
    seaNear: 0x6cb8dc,
    foamColor: 0xdcf2ff,
    sandColor: 0xd0c2aa,
    sunStrength: 0.0,
    sunColor: 0xfff6d2,
    sunX: -0.22,
    sunY: 0.29,
    moonStrength: 1.0,
    starStrength: 1.0,
    rainStrength: 0.0,
    petalStrength: 0.0,
    fireflyStrength: 1.0,
    vistaHemiSky: 0xbadcff,
    vistaHemiGround: 0x7e9ec2,
    vistaHemiInt: 1.14,
    vistaSunColor: 0xe6f4ff,
    vistaSunInt: 1.08,
    // Magical ACNH moonlit meteor night with warm cafe lamp glow sweeping cleanly to the left!
    keyPos: [5.4, 8.0, 3.2],
    keyColor: 0xffecc6,
    keyIntensity: 1.56,
    fillPos: [-4.8, 6.4, 4.8],
    fillColor: 0xb8daf8,
    fillIntensity: 0.40,
    hemiSky: 0xb6d6f6,
    hemiGround: 0x7e98ba,
    hemiIntensity: 0.60,
    exposure: 0.96,
    vignette: 0.07,
    saturation: 1.05,
    highTint: [1.028, 1.004, 0.972],
    lowTint: [0.925, 0.974, 1.055],
    pageGradient: 'radial-gradient(ellipse at 50% 18%, #4878c0 0%, #7aaee0 55%, #c4d8ec 100%)',
  },
};

/** Default signature island weather across all 100 levels (player can override anytime with 1 tap!). */
export function defaultWeatherForLevel(levelId: number): WeatherId {
  if (levelId === 1 || levelId === 2) return 'sunny';
  if (levelId === 999) return 'sakura_sunset';
  const pos = (levelId - 1) % 5;
  const chapter = Math.floor((levelId - 1) / 5);
  // Every 5th Super Hard Boss level alternates dramatic Sakura Sunset & Starry Breeze!
  if (pos === 4) {
    return chapter % 2 === 0 ? 'sakura_sunset' : 'starry_breeze';
  }
  const cycle: WeatherId[] = ['sunny', 'sunny', 'sakura_sunset', 'rainy_mint', 'sunny', 'starry_breeze', 'rainy_mint', 'sakura_sunset'];
  return cycle[(levelId - 1) % cycle.length];
}

export interface BlendedWeather {
  clearColor: THREE.Color;
  skyTop: THREE.Color;
  skyMid: THREE.Color;
  skyLow: THREE.Color;
  cloudTop: THREE.Color;
  cloudShade: THREE.Color;
  cloudCover: number;
  seaFar: THREE.Color;
  seaMid: THREE.Color;
  seaNear: THREE.Color;
  foamColor: THREE.Color;
  sandColor: THREE.Color;
  sunStrength: number;
  sunColor: THREE.Color;
  sunX: number;
  sunY: number;
  moonStrength: number;
  starStrength: number;
  rainStrength: number;
  petalStrength: number;
  fireflyStrength: number;
  vistaHemiSky: THREE.Color;
  vistaHemiGround: THREE.Color;
  vistaHemiInt: number;
  vistaSunColor: THREE.Color;
  vistaSunInt: number;
  keyPos: THREE.Vector3;
  keyColor: THREE.Color;
  keyIntensity: number;
  fillPos: THREE.Vector3;
  fillColor: THREE.Color;
  fillIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  exposure: number;
  vignette: number;
  saturation: number;
  highTint: THREE.Vector3;
  lowTint: THREE.Vector3;
}

export function createBlendedWeather(initId: WeatherId = 'sunny'): BlendedWeather {
  const p = WEATHER_PRESETS[initId];
  return {
    clearColor: new THREE.Color(p.clearHex),
    skyTop: new THREE.Color(p.skyTop),
    skyMid: new THREE.Color(p.skyMid),
    skyLow: new THREE.Color(p.skyLow),
    cloudTop: new THREE.Color(p.cloudTop),
    cloudShade: new THREE.Color(p.cloudShade),
    cloudCover: p.cloudCover,
    seaFar: new THREE.Color(p.seaFar),
    seaMid: new THREE.Color(p.seaMid),
    seaNear: new THREE.Color(p.seaNear),
    foamColor: new THREE.Color(p.foamColor),
    sandColor: new THREE.Color(p.sandColor),
    sunStrength: p.sunStrength,
    sunColor: new THREE.Color(p.sunColor),
    sunX: p.sunX,
    sunY: p.sunY,
    moonStrength: p.moonStrength,
    starStrength: p.starStrength,
    rainStrength: p.rainStrength,
    petalStrength: p.petalStrength,
    fireflyStrength: p.fireflyStrength,
    vistaHemiSky: new THREE.Color(p.vistaHemiSky),
    vistaHemiGround: new THREE.Color(p.vistaHemiGround),
    vistaHemiInt: p.vistaHemiInt,
    vistaSunColor: new THREE.Color(p.vistaSunColor),
    vistaSunInt: p.vistaSunInt,
    keyPos: new THREE.Vector3(...p.keyPos),
    keyColor: new THREE.Color(p.keyColor),
    keyIntensity: p.keyIntensity,
    fillPos: new THREE.Vector3(...p.fillPos),
    fillColor: new THREE.Color(p.fillColor),
    fillIntensity: p.fillIntensity,
    hemiSky: new THREE.Color(p.hemiSky),
    hemiGround: new THREE.Color(p.hemiGround),
    hemiIntensity: p.hemiIntensity,
    exposure: p.exposure,
    vignette: p.vignette,
    saturation: p.saturation,
    highTint: new THREE.Vector3(...p.highTint),
    lowTint: new THREE.Vector3(...p.lowTint),
  };
}

const tmpColorA = new THREE.Color();
const tmpColorB = new THREE.Color();
const tmpVecA = new THREE.Vector3();
const tmpVecB = new THREE.Vector3();

/** Natural real-time island day cycle order: Sunny Afternoon -> Sakura Sunset -> Starry Night -> Mint Morning Rain -> Sunny! */
export const DAY_CYCLE_ORDER: readonly WeatherId[] = [
  'sunny',
  'sakura_sunset',
  'starry_breeze',
  'rainy_mint',
];

export function phaseForWeather(id: WeatherId): number {
  const idx = DAY_CYCLE_ORDER.indexOf(id);
  return idx >= 0 ? idx : 0;
}

export function dominantWeatherForPhase(phase: number): WeatherId {
  const wrapped = ((phase % 4) + 4) % 4;
  return DAY_CYCLE_ORDER[Math.round(wrapped) % 4];
}

function lerpHexPair(dst: THREE.Color, hexA: number, hexB: number, t: number): void {
  tmpColorA.setHex(hexA);
  tmpColorB.setHex(hexB);
  dst.copy(tmpColorA).lerp(tmpColorB, t);
}

/**
 * Samples a continuous, butter-smooth real-time island time-of-day state at `phase` in [0, 4):
 * - 0.0 = Sunny Afternoon, 1.0 = Sakura Sunset, 2.0 = Starry Breeze Night, 3.0 = Mint Rainy Morning
 * - Smoothly sweeps sky, sea, clouds, sun/moon/stars, rain/petals/fireflies, studio shadow arc & post-FX grade!
 */
export function sampleContinuousWeather(state: BlendedWeather, phase: number): void {
  const wrapped = ((phase % 4) + 4) % 4;
  const idxA = Math.floor(wrapped) % 4;
  const idxB = (idxA + 1) % 4;
  const rawT = wrapped - Math.floor(wrapped);
  // Smooth Hermite S-curve ease so each mood lingers peacefully then glides silkily into the next!
  const t = rawT * rawT * (3 - 2 * rawT);

  const a = WEATHER_PRESETS[DAY_CYCLE_ORDER[idxA]];
  const b = WEATHER_PRESETS[DAY_CYCLE_ORDER[idxB]];

  lerpHexPair(state.clearColor, a.clearHex, b.clearHex, t);
  lerpHexPair(state.skyTop, a.skyTop, b.skyTop, t);
  lerpHexPair(state.skyMid, a.skyMid, b.skyMid, t);
  lerpHexPair(state.skyLow, a.skyLow, b.skyLow, t);
  lerpHexPair(state.cloudTop, a.cloudTop, b.cloudTop, t);
  lerpHexPair(state.cloudShade, a.cloudShade, b.cloudShade, t);
  state.cloudCover = THREE.MathUtils.lerp(a.cloudCover, b.cloudCover, t);

  lerpHexPair(state.seaFar, a.seaFar, b.seaFar, t);
  lerpHexPair(state.seaMid, a.seaMid, b.seaMid, t);
  lerpHexPair(state.seaNear, a.seaNear, b.seaNear, t);
  lerpHexPair(state.foamColor, a.foamColor, b.foamColor, t);
  lerpHexPair(state.sandColor, a.sandColor, b.sandColor, t);

  state.sunStrength = THREE.MathUtils.lerp(a.sunStrength, b.sunStrength, t);
  lerpHexPair(state.sunColor, a.sunColor, b.sunColor, t);
  state.sunX = THREE.MathUtils.lerp(a.sunX, b.sunX, t);
  state.sunY = THREE.MathUtils.lerp(a.sunY, b.sunY, t);
  state.moonStrength = THREE.MathUtils.lerp(a.moonStrength, b.moonStrength, t);
  state.starStrength = THREE.MathUtils.lerp(a.starStrength, b.starStrength, t);
  state.rainStrength = THREE.MathUtils.lerp(a.rainStrength, b.rainStrength, t);
  state.petalStrength = THREE.MathUtils.lerp(a.petalStrength, b.petalStrength, t);
  state.fireflyStrength = THREE.MathUtils.lerp(a.fireflyStrength, b.fireflyStrength, t);

  lerpHexPair(state.vistaHemiSky, a.vistaHemiSky, b.vistaHemiSky, t);
  lerpHexPair(state.vistaHemiGround, a.vistaHemiGround, b.vistaHemiGround, t);
  state.vistaHemiInt = THREE.MathUtils.lerp(a.vistaHemiInt, b.vistaHemiInt, t);
  lerpHexPair(state.vistaSunColor, a.vistaSunColor, b.vistaSunColor, t);
  state.vistaSunInt = THREE.MathUtils.lerp(a.vistaSunInt, b.vistaSunInt, t);

  // Continuous gentle orbital sun/moon shadow sweep across the blonde wood counter!
  tmpVecA.set(...a.keyPos);
  tmpVecB.set(...b.keyPos);
  state.keyPos.copy(tmpVecA).lerp(tmpVecB, t);
  const microArc = Math.sin(wrapped * Math.PI * 0.5) * 0.85;
  state.keyPos.x += Math.cos(wrapped * Math.PI * 0.5) * 0.45;
  state.keyPos.z += microArc * 0.35;

  lerpHexPair(state.keyColor, a.keyColor, b.keyColor, t);
  state.keyIntensity = THREE.MathUtils.lerp(a.keyIntensity, b.keyIntensity, t);

  tmpVecA.set(...a.fillPos);
  tmpVecB.set(...b.fillPos);
  state.fillPos.copy(tmpVecA).lerp(tmpVecB, t);
  lerpHexPair(state.fillColor, a.fillColor, b.fillColor, t);
  state.fillIntensity = THREE.MathUtils.lerp(a.fillIntensity, b.fillIntensity, t);

  lerpHexPair(state.hemiSky, a.hemiSky, b.hemiSky, t);
  lerpHexPair(state.hemiGround, a.hemiGround, b.hemiGround, t);
  state.hemiIntensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, t);

  state.exposure = THREE.MathUtils.lerp(a.exposure, b.exposure, t);
  state.vignette = THREE.MathUtils.lerp(a.vignette, b.vignette, t);
  state.saturation = THREE.MathUtils.lerp(a.saturation, b.saturation, t);

  tmpVecA.set(...a.highTint);
  tmpVecB.set(...b.highTint);
  state.highTint.copy(tmpVecA).lerp(tmpVecB, t);
  tmpVecA.set(...a.lowTint);
  tmpVecB.set(...b.lowTint);
  state.lowTint.copy(tmpVecA).lerp(tmpVecB, t);
}

/** Generates a matching smooth CSS radial backdrop gradient for the desktop outer frame at any day phase! */
export function sampleBackdropCss(state: BlendedWeather): string {
  const cTop = `#${state.skyMid.getHexString()}`;
  const cMid = `#${state.skyLow.getHexString()}`;
  const cBot = `#${state.sandColor.getHexString()}`;
  return `radial-gradient(ellipse at 50% 18%, ${cTop} 0%, ${cMid} 56%, ${cBot} 100%)`;
}

/** Exponentially eases `state` toward target preset `targetId` (or snaps immediately when `alpha >= 1`). */
export function blendWeatherToward(state: BlendedWeather, targetId: WeatherId, alpha: number): void {
  if (alpha >= 0.999) {
    sampleContinuousWeather(state, phaseForWeather(targetId));
    return;
  }
  const target = createBlendedWeather(targetId);
  const k = Math.max(0, Math.min(1, alpha));
  state.clearColor.lerp(target.clearColor, k);
  state.skyTop.lerp(target.skyTop, k);
  state.skyMid.lerp(target.skyMid, k);
  state.skyLow.lerp(target.skyLow, k);
  state.cloudTop.lerp(target.cloudTop, k);
  state.cloudShade.lerp(target.cloudShade, k);
  state.cloudCover = THREE.MathUtils.lerp(state.cloudCover, target.cloudCover, k);
  state.seaFar.lerp(target.seaFar, k);
  state.seaMid.lerp(target.seaMid, k);
  state.seaNear.lerp(target.seaNear, k);
  state.foamColor.lerp(target.foamColor, k);
  state.sandColor.lerp(target.sandColor, k);
  state.sunStrength = THREE.MathUtils.lerp(state.sunStrength, target.sunStrength, k);
  state.sunColor.lerp(target.sunColor, k);
  state.sunX = THREE.MathUtils.lerp(state.sunX, target.sunX, k);
  state.sunY = THREE.MathUtils.lerp(state.sunY, target.sunY, k);
  state.moonStrength = THREE.MathUtils.lerp(state.moonStrength, target.moonStrength, k);
  state.starStrength = THREE.MathUtils.lerp(state.starStrength, target.starStrength, k);
  state.rainStrength = THREE.MathUtils.lerp(state.rainStrength, target.rainStrength, k);
  state.petalStrength = THREE.MathUtils.lerp(state.petalStrength, target.petalStrength, k);
  state.fireflyStrength = THREE.MathUtils.lerp(state.fireflyStrength, target.fireflyStrength, k);
  state.vistaHemiSky.lerp(target.vistaHemiSky, k);
  state.vistaHemiGround.lerp(target.vistaHemiGround, k);
  state.vistaHemiInt = THREE.MathUtils.lerp(state.vistaHemiInt, target.vistaHemiInt, k);
  state.vistaSunColor.lerp(target.vistaSunColor, k);
  state.vistaSunInt = THREE.MathUtils.lerp(state.vistaSunInt, target.vistaSunInt, k);
  state.keyPos.lerp(target.keyPos, k);
  state.keyColor.lerp(target.keyColor, k);
  state.keyIntensity = THREE.MathUtils.lerp(state.keyIntensity, target.keyIntensity, k);
  state.fillPos.lerp(target.fillPos, k);
  state.fillColor.lerp(target.fillColor, k);
  state.fillIntensity = THREE.MathUtils.lerp(state.fillIntensity, target.fillIntensity, k);
  state.hemiSky.lerp(target.hemiSky, k);
  state.hemiGround.lerp(target.hemiGround, k);
  state.hemiIntensity = THREE.MathUtils.lerp(state.hemiIntensity, target.hemiIntensity, k);
  state.exposure = THREE.MathUtils.lerp(state.exposure, target.exposure, k);
  state.vignette = THREE.MathUtils.lerp(state.vignette, target.vignette, k);
  state.saturation = THREE.MathUtils.lerp(state.saturation, target.saturation, k);
  state.highTint.lerp(target.highTint, k);
  state.lowTint.lerp(target.lowTint, k);
}
