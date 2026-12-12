// Animal Crossing: New Horizons (动森) Dynamic Time-of-Day & Weather Atmosphere Presets.
// 6 cozy sunlit coastal moods that cross-fade smoothly across sky, clouds, sun/moon/stars,
// ocean, directional sun shadow angle, hemisphere bounce, post-FX grade, and live 3D weather particles!
// NOTE: Rainy Mint decouples outdoor misty rain ocean from indoor warm café awning bounce so the wooden tabletop
// stays appetizing honey-caramel (ZERO sickly olive-grey wood!).

import * as THREE from 'three';

export type WeatherId =
  | 'morning_dew'
  | 'sunny'
  | 'sakura_sunset'
  | 'lavender_dusk'
  | 'rainy_mint'
  | 'starry_breeze';

export const WEATHER_ORDER: readonly WeatherId[] = [
  'morning_dew',
  'sunny',
  'sakura_sunset',
  'lavender_dusk',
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
  // Vista 3D tree/island lighting
  vistaHemiSky: number;
  vistaHemiGround: number;
  vistaHemiInt: number;
  vistaSunColor: number;
  vistaSunInt: number;
  // Main 3D bar & board studio lighting (sun sweeps across counter; warm awning bounce keeps counter cozy!)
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
  morning_dew: {
    id: 'morning_dew',
    label: '晨光海盐',
    toast: '晨光海盐 · 朝霞微风',
    clearHex: 0x8cc9f8,
    skyTop: 0x62a8f0,
    skyMid: 0xa2d4fa,
    skyLow: 0xffe4bc,
    cloudTop: 0xfffaf0,
    cloudShade: 0xe6d4dc,
    cloudCover: 0.92,
    seaFar: 0x3492c8,
    seaMid: 0x42b4c8,
    seaNear: 0x6ad8ca,
    foamColor: 0xfffef8,
    sandColor: 0xfde0a4,
    sunStrength: 0.86,
    sunColor: 0xfff0b2,
    sunX: -0.26,
    sunY: 0.14,
    moonStrength: 0.0,
    starStrength: 0.0,
    rainStrength: 0.0,
    petalStrength: 0.0,
    fireflyStrength: 0.0,
    vistaHemiSky: 0xc6edff,
    vistaHemiGround: 0xf6e6cc,
    vistaHemiInt: 1.06,
    vistaSunColor: 0xfff1cc,
    vistaSunInt: 2.20,
    keyPos: [-6.6, 6.5, 2.7],
    keyColor: 0xfff0d9,
    keyIntensity: 2.46,
    fillPos: [4.4, 6.4, 7.0],
    fillColor: 0xc6e5ff,
    fillIntensity: 0.39,
    hemiSky: 0xbadfff,
    hemiGround: 0xffd8a8,
    hemiIntensity: 0.78,
    exposure: 0.96,
    vignette: 0.065,
    saturation: 1.04,
    highTint: [1.018, 1.004, 0.986],
    lowTint: [0.996, 1.002, 1.018],
    pageGradient: 'radial-gradient(ellipse at 50% 18%, #9cd8fc 0%, #d8f4ee 54%, #ffefd2 100%)',
  },

  sunny: {
    id: 'sunny',
    label: '晴朗午后',
    toast: '晴朗午后 · 海岛微风',
    clearHex: 0x7ab8fb,
    skyTop: 0x5292f4,
    skyMid: 0x78b8fc,
    skyLow: 0xb6e0fc,
    cloudTop: 0xffffff,
    cloudShade: 0xd2e0f6,
    cloudCover: 0.98,
    seaFar: 0x2e82d2,
    seaMid: 0x3ea0cc,
    seaNear: 0x54c8cc,
    foamColor: 0xffffff,
    sandColor: 0xfcdf9c,
    sunStrength: 0.34,
    sunColor: 0xfff8dc,
    sunX: -0.22,
    sunY: 0.34,
    moonStrength: 0.0,
    starStrength: 0.0,
    rainStrength: 0.0,
    petalStrength: 0.0,
    fireflyStrength: 0.0,
    vistaHemiSky: 0xbde5ff,
    vistaHemiGround: 0xf2e6ce,
    vistaHemiInt: 1.10,
    vistaSunColor: 0xfff9ec,
    vistaSunInt: 2.30,
    keyPos: [-5.9, 8.1, 2.9],
    keyColor: 0xfff5df,
    keyIntensity: 2.65,
    fillPos: [4.2, 6.2, 7.2],
    fillColor: 0xd3edff,
    fillIntensity: 0.34,
    hemiSky: 0xb7ddff,
    hemiGround: 0xffd5aa,
    hemiIntensity: 0.72,
    exposure: 0.96,
    vignette: 0.058,
    saturation: 1.04,
    highTint: [1.015, 1.004, 0.988],
    lowTint: [0.996, 1.002, 1.018],
    pageGradient: 'radial-gradient(ellipse at 50% 18%, #7ed5fc 0%, #c6f3ef 56%, #fff1d4 100%)',
  },

  sakura_sunset: {
    id: 'sakura_sunset',
    label: '蜜桃晚霞',
    toast: '蜜桃晚霞 · 樱花微风',
    clearHex: 0xf0b0a8,
    skyTop: 0x6a80bf,
    skyMid: 0xe99db0,
    skyLow: 0xffcb92,
    cloudTop: 0xffe8d4,
    cloudShade: 0xc88aa6,
    cloudCover: 1.06,
    seaFar: 0x6a7cb2,
    seaMid: 0x8c90b8,
    seaNear: 0xe3b49c,
    foamColor: 0xfff2e4,
    sandColor: 0xeabb86,
    sunStrength: 0.96,
    sunColor: 0xffe896,
    sunX: -0.06,
    sunY: 0.095,
    moonStrength: 0.0,
    starStrength: 0.08,
    rainStrength: 0.0,
    petalStrength: 1.0,
    fireflyStrength: 0.0,
    vistaHemiSky: 0xb1bffe,
    vistaHemiGround: 0xebd0d4,
    vistaHemiInt: 0.92,
    vistaSunColor: 0xffd8b2,
    vistaSunInt: 2.15,
    keyPos: [-7.0, 5.5, 2.1],
    keyColor: 0xffcca0,
    keyIntensity: 2.57,
    fillPos: [4.4, 6.4, 6.8],
    fillColor: 0xd3d4ff,
    fillIntensity: 0.39,
    hemiSky: 0xc2c8ff,
    hemiGround: 0xffb389,
    hemiIntensity: 0.9,
    exposure: 0.98,
    vignette: 0.08,
    saturation: 1.03,
    highTint: [1.024, 1.000, 0.974],
    lowTint: [0.998, 0.992, 1.022],
    pageGradient: 'radial-gradient(ellipse at 50% 18%, #f9acc4 0%, #ffe0b8 55%, #fff2dc 100%)',
  },

  lavender_dusk: {
    id: 'lavender_dusk',
    label: '紫霞微醺',
    toast: '紫霞微醺 · 晚风灯影',
    clearHex: 0x9c8ec8,
    skyTop: 0x565ba4,
    skyMid: 0xa689c6,
    skyLow: 0xf6b8c4,
    cloudTop: 0xffdce6,
    cloudShade: 0x8c78b4,
    cloudCover: 0.96,
    seaFar: 0x4b5d9a,
    seaMid: 0x6f7cb6,
    seaNear: 0xb69ec2,
    foamColor: 0xffeef2,
    sandColor: 0xdab89c,
    sunStrength: 0.22,
    sunColor: 0xffd0a8,
    sunX: 0.14,
    sunY: 0.04,
    moonStrength: 0.55,
    starStrength: 0.48,
    rainStrength: 0.0,
    petalStrength: 0.45,
    fireflyStrength: 0.42,
    vistaHemiSky: 0xb4aafa,
    vistaHemiGround: 0xdcc4d4,
    vistaHemiInt: 0.80,
    vistaSunColor: 0xffdcbe,
    vistaSunInt: 1.72,
    // Warm cozy beach-cafe overhead lantern glow paired with dreamy lilac-rose dusk sky!
    keyPos: [4.8, 7.0, 2.4],
    keyColor: 0xffd7bb,
    keyIntensity: 1.68,
    fillPos: [-4.2, 6.4, 6.6],
    fillColor: 0xc0bfff,
    fillIntensity: 0.3,
    hemiSky: 0xafadff,
    hemiGround: 0xe9ac97,
    hemiIntensity: 0.79,
    exposure: 0.93,
    vignette: 0.1,
    saturation: 1.05,
    highTint: [1.020, 1.000, 0.986],
    lowTint: [0.994, 0.990, 1.026],
    pageGradient: 'radial-gradient(ellipse at 50% 18%, #9b8ed6 0%, #e8b4d0 55%, #fae6dc 100%)',
  },

  rainy_mint: {
    id: 'rainy_mint',
    label: '暖棚听雨',
    toast: '暖棚听雨 · 治愈小雨',
    clearHex: 0x8fb4c2,
    skyTop: 0x648ca0,
    skyMid: 0x8cb4c2,
    skyLow: 0xbcd4d6,
    cloudTop: 0xe2ecee,
    cloudShade: 0x849ea8,
    cloudCover: 1.44,
    seaFar: 0x366e80,
    seaMid: 0x488890,
    seaNear: 0x74b2ae,
    foamColor: 0xedf5f4,
    sandColor: 0xdec89c,
    sunStrength: 0.0,
    sunColor: 0xe8f6fa,
    sunX: 0.0,
    sunY: 0.34,
    moonStrength: 0.0,
    starStrength: 0.0,
    rainStrength: 1.0,
    petalStrength: 0.0,
    fireflyStrength: 0.0,
    // Outdoor vista stays fresh misty coastal rain!
    vistaHemiSky: 0x99ceef,
    vistaHemiGround: 0xc2dce0,
    vistaHemiInt: 0.98,
    vistaSunColor: 0xf0fafd,
    vistaSunInt: 1.24,
    // Covered café countertop receives WARM HONEY AWNING / PENDANT LAMP BOUNCE -> zero muddy grey-olive wood!
    keyPos: [-3.1, 8.2, 4.3],
    keyColor: 0xe2eeff,
    keyIntensity: 1.02,
    fillPos: [4.2, 6.8, 6.8],
    fillColor: 0xd2e3ff,
    fillIntensity: 0.57,
    hemiSky: 0xc9e9ff,
    hemiGround: 0xffddcb,
    hemiIntensity: 1.05,
    exposure: 0.97,
    vignette: 0.06,
    saturation: 0.99,
    highTint: [1.018, 1.004, 0.984],
    lowTint: [1.006, 1.000, 0.996],
    pageGradient: 'radial-gradient(ellipse at 50% 18%, #82c4da 0%, #bce6e8 55%, #f5ece0 100%)',
  },

  starry_breeze: {
    id: 'starry_breeze',
    label: '星月萤火',
    toast: '星月萤火 · 晚风轻拂',
    clearHex: 0x1f3c78,
    skyTop: 0x0e2150,
    skyMid: 0x1f3c78,
    skyLow: 0x3d63a0,
    cloudTop: 0x8aa2cc,
    cloudShade: 0x3a4f80,
    cloudCover: 0.78,
    seaFar: 0x123a6a,
    seaMid: 0x1a4e80,
    seaNear: 0x3c769e,
    foamColor: 0xbcd4ee,
    sandColor: 0xa49c8c,
    sunStrength: 0.0,
    sunColor: 0xfff6d2,
    sunX: -0.22,
    sunY: 0.29,
    moonStrength: 1.0,
    starStrength: 1.0,
    rainStrength: 0.0,
    petalStrength: 0.0,
    fireflyStrength: 1.0,
    vistaHemiSky: 0x678eff,
    vistaHemiGround: 0x7e9ec2,
    vistaHemiInt: 0.66,
    vistaSunColor: 0xe6f4ff,
    vistaSunInt: 1.44,
    // Warm cozy beach-stall overhead lantern glow against deep starry sapphire bay!
    keyPos: [4.2, 8.6, 3.8],
    keyColor: 0xabc7ff,
    keyIntensity: 0.88,
    fillPos: [-4.4, 6.4, 6.4],
    fillColor: 0xb7ccff,
    fillIntensity: 0.26,
    hemiSky: 0x779fff,
    hemiGround: 0xffbe8a,
    hemiIntensity: 0.62,
    exposure: 0.9,
    vignette: 0.13,
    saturation: 1.08,
    highTint: [1.020, 1.005, 0.982],
    lowTint: [0.974, 0.990, 1.026],
    pageGradient: 'radial-gradient(ellipse at 50% 18%, #4878c0 0%, #7aaee0 55%, #c4d8ec 100%)',
  },
};

/** Default signature island weather across all 100 levels (cycles across all 6 cozy moods!). */
export function defaultWeatherForLevel(levelId: number): WeatherId {
  if (levelId === 1 || levelId === 2) return 'sunny';
  if (levelId === 3) return 'morning_dew';
  if (levelId === 999) return 'sakura_sunset';
  const pos = (levelId - 1) % 5;
  const chapter = Math.floor((levelId - 1) / 5);
  // Every 5th Super Hard Boss level alternates dramatic Peach Sunset, Lavender Dusk & Starry Night!
  if (pos === 4) {
    const bossMoods: WeatherId[] = ['sakura_sunset', 'lavender_dusk', 'starry_breeze'];
    return bossMoods[chapter % bossMoods.length];
  }
  const cycle: WeatherId[] = [
    'sunny',
    'morning_dew',
    'sakura_sunset',
    'rainy_mint',
    'sunny',
    'lavender_dusk',
    'morning_dew',
    'starry_breeze',
    'rainy_mint',
    'sakura_sunset',
  ];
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
  moonX: number;
  moonY: number;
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
    moonX: -0.04,
    moonY: initId === 'starry_breeze' ? 0.172 : initId === 'lavender_dusk' ? 0.11 : -0.15,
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

/** Natural 6-phase real-time island day cycle: Morning -> Sunny -> Peach Sunset -> Lavender Dusk -> Starry Night -> Cozy Rain! */
export const DAY_CYCLE_ORDER: readonly WeatherId[] = [
  'morning_dew',
  'sunny',
  'sakura_sunset',
  'lavender_dusk',
  'starry_breeze',
  'rainy_mint',
];
export const DAY_CYCLE_LEN = DAY_CYCLE_ORDER.length;

export function phaseForWeather(id: WeatherId): number {
  const idx = DAY_CYCLE_ORDER.indexOf(id);
  return idx >= 0 ? idx : 1;
}

export function dominantWeatherForPhase(phase: number): WeatherId {
  const wrapped = ((phase % DAY_CYCLE_LEN) + DAY_CYCLE_LEN) % DAY_CYCLE_LEN;
  return DAY_CYCLE_ORDER[Math.round(wrapped) % DAY_CYCLE_LEN];
}

function lerpHexPair(dst: THREE.Color, hexA: number, hexB: number, t: number): void {
  tmpColorA.setHex(hexA);
  tmpColorB.setHex(hexB);
  dst.copy(tmpColorA).lerp(tmpColorB, t);
}

/**
 * Samples a continuous, butter-smooth real-time island time-of-day state at `phase` in [0, 6):
 * - 0.0 Morning Dew, 1.0 Sunny Noon, 2.0 Peach Sunset, 3.0 Lavender Dusk, 4.0 Starry Night, 5.0 Cozy Café Rain
 */
export function sampleContinuousWeather(state: BlendedWeather, phase: number): void {
  const wrapped = ((phase % DAY_CYCLE_LEN) + DAY_CYCLE_LEN) % DAY_CYCLE_LEN;
  const idxA = Math.floor(wrapped) % DAY_CYCLE_LEN;
  const idxB = (idxA + 1) % DAY_CYCLE_LEN;
  const rawT = wrapped - Math.floor(wrapped);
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

  const smoothstep01 = (e0: number, e1: number, x: number) => {
    const u = THREE.MathUtils.clamp((x - e0) / Math.max(0.0001, e1 - e0), 0, 1);
    return u * u * (3 - 2 * u);
  };

  // True celestial sun arc across [5.30..6.0 -> 0.0 Morning -> 1.0 Sunny -> 2.0 Sunset -> 3.15 sets below horizon]
  if (wrapped <= 3.15) {
    if (wrapped <= 1.0) {
      const e = smoothstep01(0, 1, wrapped);
      state.sunX = THREE.MathUtils.lerp(-0.28, -0.20, e);
      state.sunY = THREE.MathUtils.lerp(0.135, 0.25, e) + Math.sin(wrapped * Math.PI) * 0.02;
      state.sunStrength = THREE.MathUtils.lerp(0.86, 0.64, e);
    } else if (wrapped <= 2.0) {
      const u = wrapped - 1.0;
      const e = smoothstep01(0, 1, u);
      state.sunX = THREE.MathUtils.lerp(-0.20, -0.02, e);
      state.sunY = THREE.MathUtils.lerp(0.25, 0.078, e) + Math.sin(u * Math.PI) * 0.028;
      state.sunStrength = THREE.MathUtils.lerp(0.64, 0.98, e);
    } else {
      const u = THREE.MathUtils.clamp((wrapped - 2.0) / 1.15, 0, 1);
      const e = smoothstep01(0, 1, u);
      state.sunX = THREE.MathUtils.lerp(-0.02, 0.18, e);
      state.sunY = THREE.MathUtils.lerp(0.078, -0.15, e);
      state.sunStrength = (1 - smoothstep01(0.45, 0.96, u)) * 0.98;
    }
  } else if (wrapped > 5.20) {
    const u = THREE.MathUtils.clamp((wrapped - 5.20) / 0.80, 0, 1);
    const e = smoothstep01(0, 1, u);
    state.sunX = THREE.MathUtils.lerp(-0.36, -0.28, e);
    state.sunY = THREE.MathUtils.lerp(-0.14, 0.135, e);
    state.sunStrength = smoothstep01(0.06, 0.65, u) * 0.86;
  } else {
    state.sunX = 0.20;
    state.sunY = -0.18;
    state.sunStrength = 0.0;
  }
  lerpHexPair(state.sunColor, a.sunColor, b.sunColor, t);

  // Crescent Moon rises cleanly during Lavender Dusk (2.4..3.0), crowns Starry Night (4.0), sets into Rainy dawn (4.9)
  if (wrapped >= 2.35 && wrapped <= 4.95) {
    if (wrapped <= 4.0) {
      const u = THREE.MathUtils.clamp((wrapped - 2.35) / 1.65, 0, 1);
      const e = smoothstep01(0, 1, u);
      state.moonX = THREE.MathUtils.lerp(0.24, -0.04, e);
      state.moonY = THREE.MathUtils.lerp(-0.14, 0.172, e) + Math.sin(u * Math.PI) * 0.022;
      state.moonStrength = smoothstep01(0.10, 0.52, u);
    } else {
      const u = THREE.MathUtils.clamp((wrapped - 4.0) / 0.95, 0, 1);
      const e = smoothstep01(0, 1, u);
      state.moonX = THREE.MathUtils.lerp(-0.04, -0.30, e);
      state.moonY = THREE.MathUtils.lerp(0.172, -0.15, e) + Math.sin(u * Math.PI) * 0.016;
      state.moonStrength = 1 - smoothstep01(0.45, 0.96, u);
    }
  } else {
    state.moonX = 0.26;
    state.moonY = -0.16;
    state.moonStrength = 0.0;
  }

  state.starStrength = THREE.MathUtils.lerp(a.starStrength, b.starStrength, t);
  state.rainStrength = THREE.MathUtils.lerp(a.rainStrength, b.rainStrength, t);
  state.petalStrength = THREE.MathUtils.lerp(a.petalStrength, b.petalStrength, t);
  state.fireflyStrength = THREE.MathUtils.lerp(a.fireflyStrength, b.fireflyStrength, t);

  lerpHexPair(state.vistaHemiSky, a.vistaHemiSky, b.vistaHemiSky, t);
  lerpHexPair(state.vistaHemiGround, a.vistaHemiGround, b.vistaHemiGround, t);
  state.vistaHemiInt = THREE.MathUtils.lerp(a.vistaHemiInt, b.vistaHemiInt, t);
  lerpHexPair(state.vistaSunColor, a.vistaSunColor, b.vistaSunColor, t);
  state.vistaSunInt = THREE.MathUtils.lerp(a.vistaSunInt, b.vistaSunInt, t);

  tmpVecA.set(...a.keyPos);
  tmpVecB.set(...b.keyPos);
  state.keyPos.copy(tmpVecA).lerp(tmpVecB, t);
  const arcAng = (wrapped / DAY_CYCLE_LEN) * Math.PI * 2;
  state.keyPos.x += Math.cos(arcAng) * 0.42;
  state.keyPos.z += Math.sin(arcAng) * 0.30;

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

/** Both endpoints use the same celestial orbit and light positions as the live cycle. */
function blendWeatherToward(state: BlendedWeather, target: BlendedWeather, k: number): void {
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
  state.moonX = THREE.MathUtils.lerp(state.moonX, target.moonX, k);
  state.moonY = THREE.MathUtils.lerp(state.moonY, target.moonY, k);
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

const FADE_SECONDS = 2.4;

/** The cycle clock pauses on the selected phase while the visible sky catches up.
 * A new selection always starts at the visible frame, even in the middle of a fade. */
export class WeatherCycle {
  readonly state = createBlendedWeather();
  private readonly target = createBlendedWeather();
  private elapsed = FADE_SECONDS;
  private cursor = phaseForWeather('sunny');
  speed = 1;

  constructor() {
    sampleContinuousWeather(this.state, this.cursor);
  }

  get phase(): number { return this.cursor; }
  get weather(): WeatherId { return dominantWeatherForPhase(this.cursor); }

  setPhaseInstant(phase: number): void {
    this.cursor = ((phase % DAY_CYCLE_LEN) + DAY_CYCLE_LEN) % DAY_CYCLE_LEN;
    this.elapsed = FADE_SECONDS;
    sampleContinuousWeather(this.state, this.cursor);
  }

  select(id: WeatherId): void {
    const phase = phaseForWeather(id);
    if (this.cursor === phase) return;
    // Advancing the clock to a preset just behind it would flash through
    // an entire day, e.g. re-entering a sunny level a few seconds after boot.
    this.cursor = phase;
    sampleContinuousWeather(this.target, phase);
    this.elapsed = 0;
  }

  update(dt: number): void {
    if (this.elapsed < FADE_SECONDS) {
      const prev = THREE.MathUtils.smoothstep(this.elapsed, 0, FADE_SECONDS);
      this.elapsed = Math.min(FADE_SECONDS, this.elapsed + dt);
      const next = THREE.MathUtils.smoothstep(this.elapsed, 0, FADE_SECONDS);
      // Interpolate the remaining distance, keeping the same smoothstep
      // envelope at any frame rate without allocating weather snapshots.
      if (next < 1) blendWeatherToward(this.state, this.target, (next - prev) / (1 - prev));
      else sampleContinuousWeather(this.state, this.cursor);
    } else if (this.speed > 0) {
      this.cursor = (this.cursor + dt * this.speed / 36) % DAY_CYCLE_LEN;
      sampleContinuousWeather(this.state, this.cursor);
    }
  }
}
