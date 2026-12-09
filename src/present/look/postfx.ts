// Cinema-Grade HDR Post-Processing Pipeline for the Miami Sunset Beach Bar:
// - Linear HalfFloat HDR offscreen scene target (supports both 2-pass Vista + Main 3D Scene!)
// - Selective UnrealBloomPass (blooms ONLY HDR neon tubes, flamingo lamp, fairy bulbs, setting sun & glossy glints)
// - Custom ACES Filmic + Golden-Hour Split-Toning + Editorial Soft Vignette + Exact sRGB ShaderPass
// - HUD renders AFTER this pipeline so all UI text & 3D goal portraits stay 100% razor-sharp!

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { BlendedWeather } from './weather';

/** Custom dual-scene render pass that draws the top SeasideVista band AND full-screen 3D Beach Bar into the HDR buffer. */
class DualBarScenePass extends Pass {
  private readonly getVistaScene: () => { scene: THREE.Scene; camera: THREE.Camera; frac: number };
  private readonly mainScene: THREE.Scene;
  private readonly mainCamera: THREE.Camera;
  clearColor = new THREE.Color(0xbfeaf7);
  lastCalls = 0;
  lastTris = 0;

  constructor(
    getVistaScene: () => { scene: THREE.Scene; camera: THREE.Camera; frac: number },
    mainScene: THREE.Scene,
    mainCamera: THREE.Camera,
  ) {
    super();
    this.getVistaScene = getVistaScene;
    this.mainScene = mainScene;
    this.mainCamera = mainCamera;
    this.needsSwap = false;
  }

  override render(
    renderer: THREE.WebGLRenderer,
    _writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
  ): void {
    const target = this.renderToScreen ? null : readBuffer;
    const rtW = target ? target.width : renderer.domElement.width;
    const rtH = target ? target.height : renderer.domElement.height;
    const dpr = renderer.getPixelRatio();

    if (target) {
      target.scissorTest = false;
      target.viewport.set(0, 0, rtW, rtH);
      renderer.setRenderTarget(target);
    } else {
      renderer.setRenderTarget(null);
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, rtW / dpr, rtH / dpr);
    }

    renderer.setClearColor(this.clearColor, 1);
    renderer.clear(true, true, true);

    // 1. Render sunset ocean, wooden awning, fairy string lights & lush 3D palms into top band
    const v = this.getVistaScene();
    const vistaPxH = Math.min(rtH, Math.max(48, Math.ceil(rtH * v.frac) + Math.ceil(26 * dpr)));
    if (target) {
      target.viewport.set(0, rtH - vistaPxH, rtW, vistaPxH);
      target.scissor.set(0, rtH - vistaPxH, rtW, vistaPxH);
      target.scissorTest = true;
      renderer.setRenderTarget(target);
    } else {
      const cssW = rtW / dpr;
      const cssH = rtH / dpr;
      const vistaCssH = vistaPxH / dpr;
      renderer.setViewport(0, cssH - vistaCssH, cssW, vistaCssH);
      renderer.setScissor(0, cssH - vistaCssH, cssW, vistaCssH);
      renderer.setScissorTest(true);
    }
    renderer.render(v.scene, v.camera);
    const vCalls = renderer.info.render.calls;
    const vTris = renderer.info.render.triangles;

    // 2. Render full-viewport 3D Miami Beach Bar, Back-Bar Props & Puzzle Board over the vista
    if (target) {
      target.scissorTest = false;
      target.viewport.set(0, 0, rtW, rtH);
      renderer.setRenderTarget(target);
    } else {
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, rtW / dpr, rtH / dpr);
    }
    renderer.clearDepth();
    renderer.render(this.mainScene, this.mainCamera);

    this.lastCalls = vCalls + renderer.info.render.calls;
    this.lastTris = vTris + renderer.info.render.triangles;
  }
}

/** Clean Airy Animal Crossing Dynamic Time-of-Day Daylight Filmic Grade + Crisp sRGB Output (Zero Grease!). */
const SunsetGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uExposure: { value: 0.95 },
    uVignette: { value: 0.07 },
    uSaturation: { value: 1.08 },
    uHighTint: { value: new THREE.Vector3(1.025, 1.012, 0.98) },
    uLowTint: { value: new THREE.Vector3(0.955, 0.995, 1.045) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uExposure;
    uniform float uVignette;
    uniform float uSaturation;
    uniform vec3 uHighTint;
    uniform vec3 uLowTint;
    varying vec2 vUv;

    // Clean Daylight Soft-Shoulder Tone Mapper (Nintendo Animal Crossing style!):
    // - ZERO black-toe subtraction (never muddies shadows, wood, or white walls!)
    // - Preserves clean crisp 3D depth in midtones (0.0..0.68) with zero chroma distortion
    // - Smooth exponential shoulder rolloff above 0.68 so milk-white porcelain & cream stay luminous, NEVER clipped dead-white!
    vec3 cleanDaylightToneMap(vec3 color) {
      float peak = max(color.r, max(color.g, color.b));
      if (peak <= 0.0001) return vec3(0.0);
      const float knee = 0.66;
      if (peak <= knee) return color;
      float headroom = 1.0 - knee;
      float compressed = knee + headroom * (1.0 - exp(-(peak - knee) / headroom));
      vec3 mapped = color * (compressed / peak);
      // Gentle natural highlight roll-off toward clean sunlit cream-white (prevents neon clipping)
      float blendW = smoothstep(knee, 2.4, peak) * 0.16;
      return mix(mapped, vec3(compressed), blendW);
    }

    vec3 linearToSrgb(vec3 c) {
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb * uExposure;

      // Subtle Time-of-Day Highlight / Shadow Tint (keeps shadows fresh & airy, never dirty gray!)
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col *= mix(uLowTint, uHighTint, smoothstep(0.06, 0.72, lum));

      // Selective Nintendo ACNH Vibrance: lifts cheerful pastels & jewel colors into lively candy clarity
      // while gently protecting already-vivid colors & neutral whites/wood from garish neon clipping!
      float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float maxC = max(col.r, max(col.g, col.b));
      float minC = min(col.r, min(col.g, col.b));
      float chroma = clamp((maxC - minC) / max(maxC, 0.001), 0.0, 1.0);
      float vibBoost = 1.0 + 0.18 * (1.0 - chroma) * smoothstep(0.08, 0.35, chroma);
      col = mix(vec3(l2), col, uSaturation * vibBoost);

      col = cleanDaylightToneMap(max(col, vec3(0.0)));

      // Crisp joyful sunlit clarity (gives glossy fruits & shadows crisp Nintendo snap without muddiness!)
      vec3 srgb = linearToSrgb(col);
      float y = dot(srgb, vec3(0.2126, 0.7152, 0.0722));
      float yCurve = y + 0.024 * sin(y * 6.2831853 - 3.1415926);
      float yScale = y > 0.001 ? clamp(yCurve / y, 0.90, 1.10) : 1.0;
      srgb = clamp(srgb * yScale, 0.0, 1.0);

      vec2 dc = (vUv - vec2(0.5, 0.48)) * vec2(1.12, 1.04);
      float vig = 1.0 - smoothstep(0.56, 1.18, length(dc)) * uVignette;
      srgb *= vig;

      gl_FragColor = vec4(srgb, 1.0);
    }
  `,
};

export class MiamiPostPipeline {
  readonly composer: EffectComposer;
  readonly scenePass: DualBarScenePass;
  readonly bloomPass: UnrealBloomPass;
  readonly gradePass: ShaderPass;

  constructor(
    renderer: THREE.WebGLRenderer,
    getVistaScene: () => { scene: THREE.Scene; camera: THREE.Camera; frac: number },
    mainScene: THREE.Scene,
    mainCamera: THREE.Camera,
    width: number,
    height: number,
    dpr: number,
  ) {
    // True Linear HDR HalfFloat RenderTarget with hardware MSAA (if WebGL2 supports it)
    const rt = new THREE.WebGLRenderTarget(
      Math.max(2, Math.round(width * dpr)),
      Math.max(2, Math.round(height * dpr)),
      {
        type: THREE.HalfFloatType,
        format: THREE.RGBAFormat,
        samples: renderer.capabilities.isWebGL2 ? 4 : 0,
      },
    );

    this.composer = new EffectComposer(renderer, rt);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);

    this.scenePass = new DualBarScenePass(getVistaScene, mainScene, mainCamera);
    this.composer.addPass(this.scenePass);

    // Crisp joyful sparkle bloom (highlights glossy strawberry glints, cocktail sparkles & 3D stars cleanly!)
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.11, 0.34, 1.60);
    this.composer.addPass(this.bloomPass);

    // Final ACES Filmic + Golden-Hour Split-Tone + Soft Vignette + Exact sRGB Output
    this.gradePass = new ShaderPass(SunsetGradeShader);
    this.gradePass.renderToScreen = true;
    this.composer.addPass(this.gradePass);
  }

  applyWeather(w: BlendedWeather): void {
    this.scenePass.clearColor.copy(w.clearColor);
    const u = this.gradePass.uniforms;
    u.uExposure.value = w.exposure;
    u.uVignette.value = w.vignette;
    u.uSaturation.value = w.saturation;
    (u.uHighTint.value as THREE.Vector3).copy(w.highTint);
    (u.uLowTint.value as THREE.Vector3).copy(w.lowTint);
  }

  resize(width: number, height: number, dpr: number): void {
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
  }

  render(): void {
    this.composer.render();
  }
}
