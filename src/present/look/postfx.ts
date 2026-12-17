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
  drawBackdrop?: (renderer: THREE.WebGLRenderer) => boolean;
  /** Backdrop softness in blur-target pixels (light ACNH-style distance softening so the sea sits behind the counter). */
  vistaBlur = 0.23;
  /** Resolution scale of the blurred backdrop target (1 = full res; lower adds extra softness). */
  vistaScale = 1.0;

  // Ping-pong targets + fullscreen quads for the vista blur & composite (A is multisampled: palm fronds stay clean)
  private readonly vistaRtA = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 });
  private readonly vistaRtB = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType });
  private readonly quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quadScene = new THREE.Scene();
  private readonly blurMat = new THREE.ShaderMaterial({
    uniforms: {
      tSrc: { value: null as THREE.Texture | null },
      uStep: { value: new THREE.Vector2() },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tSrc;
      uniform vec2 uStep;
      varying vec2 vUv;
      void main() {
        vec4 c = texture2D(tSrc, vUv) * 0.2270270270;
        c += texture2D(tSrc, vUv + uStep * 1.3846153846) * 0.3162162162;
        c += texture2D(tSrc, vUv - uStep * 1.3846153846) * 0.3162162162;
        c += texture2D(tSrc, vUv + uStep * 3.2307692308) * 0.0702702703;
        c += texture2D(tSrc, vUv - uStep * 3.2307692308) * 0.0702702703;
        gl_FragColor = c;
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
  /** Aerial perspective: the backdrop is lifted a touch toward the horizon sky colour so its darks sit well
   *  above the foreground's (depth from value, not from heavy blur). */
  readonly hazeColor = new THREE.Color(0xb6defa);
  hazeAmount = 0.024;
  private readonly copyMat = new THREE.ShaderMaterial({
    uniforms: {
      tSrc: { value: null as THREE.Texture | null },
      uHaze: { value: new THREE.Color() },
      uHazeAmt: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tSrc;
      uniform vec3 uHaze;
      uniform float uHazeAmt;
      varying vec2 vUv;
      void main() {
        vec4 c = texture2D(tSrc, vUv);
        gl_FragColor = vec4(mix(c.rgb, uHaze, uHazeAmt), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
  private readonly quad = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(new THREE.PlaneGeometry(2, 2), this.blurMat);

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
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
    this.quadCam.position.z = 0.5;
  }

  /** Renders the vista at vistaScale resolution, blurs it (two separable passes), leaves the result in vistaRtA. */
  private renderBlurredVista(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    w: number,
    h: number,
  ): void {
    const hw = Math.max(2, Math.round(w * this.vistaScale));
    const hh = Math.max(2, Math.round(h * this.vistaScale));
    if (this.vistaRtA.width !== hw || this.vistaRtA.height !== hh) {
      this.vistaRtA.setSize(hw, hh);
      this.vistaRtB.setSize(hw, hh);
    }
    renderer.setRenderTarget(this.vistaRtA);
    renderer.setClearColor(this.clearColor, 1);
    renderer.clear(true, true, true);
    renderer.render(scene, camera);

    this.quad.material = this.blurMat;
    const u = this.blurMat.uniforms;
    u.tSrc.value = this.vistaRtA.texture;
    (u.uStep.value as THREE.Vector2).set(this.vistaBlur / hw, 0);
    renderer.setRenderTarget(this.vistaRtB);
    renderer.render(this.quadScene, this.quadCam);
    u.tSrc.value = this.vistaRtB.texture;
    (u.uStep.value as THREE.Vector2).set(0, this.vistaBlur / hh);
    renderer.setRenderTarget(this.vistaRtA);
    renderer.render(this.quadScene, this.quadCam);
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

    // The beach uses the same linear target and display transform as the playable table.
    if (this.drawBackdrop?.(renderer)) {
      return;
    }

    // 1. Render sunset ocean, wooden awning, fairy string lights & lush 3D palms into top band
    const v = this.getVistaScene();
    const vistaPxH = Math.min(rtH, Math.max(48, Math.ceil(rtH * v.frac) + Math.ceil(26 * dpr)));
    if (target) {
      // Backdrop goes through a soft separable blur first, then is composited into the band
      this.renderBlurredVista(renderer, v.scene, v.camera, rtW, vistaPxH);
      target.viewport.set(0, rtH - vistaPxH, rtW, vistaPxH);
      target.scissor.set(0, rtH - vistaPxH, rtW, vistaPxH);
      target.scissorTest = true;
      renderer.setRenderTarget(target);
      this.copyMat.uniforms.tSrc.value = this.vistaRtA.texture;
      (this.copyMat.uniforms.uHaze.value as THREE.Color).copy(this.hazeColor);
      this.copyMat.uniforms.uHazeAmt.value = this.hazeAmount;
      this.quad.material = this.copyMat;
      renderer.render(this.quadScene, this.quadCam);
    } else {
      const cssW = rtW / dpr;
      const cssH = rtH / dpr;
      const vistaCssH = vistaPxH / dpr;
      renderer.setViewport(0, cssH - vistaCssH, cssW, vistaCssH);
      renderer.setScissor(0, cssH - vistaCssH, cssW, vistaCssH);
      renderer.setScissorTest(true);
      renderer.render(v.scene, v.camera);
    }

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
    uResolution: { value: new THREE.Vector2(390, 844) },
    uFocusBlur: { value: 0.0 },
    uMiniature: { value: 0.0 },
    tShopBefore: { value: null as THREE.Texture | null },
    uShopBlend: { value: 1.0 },
    uFocusTint: { value: new THREE.Vector3(1.0, 0.985, 0.94) },
    uFocusTintAmt: { value: 0.0 },
    uSpotAmt: { value: 0.0 },
    uSpotA: { value: new THREE.Vector4(-2, -2, 0.01, 0.01) },
    uSpotB: { value: new THREE.Vector4(-2, -2, 0.01, 0.01) },
    uSpotC: { value: new THREE.Vector4(-2, -2, 0.01, 0.01) },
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
    uniform vec2 uResolution;
    uniform float uFocusBlur;
    uniform float uMiniature;
    uniform sampler2D tShopBefore;
    uniform float uShopBlend;
    uniform vec3 uFocusTint;
    uniform float uFocusTintAmt;
    uniform float uSpotAmt;
    uniform vec4 uSpotA;
    uniform vec4 uSpotB;
    uniform vec4 uSpotC;
    varying vec2 vUv;

    float sdSpotBox(vec2 uv, vec4 rect, float aspect) {
      vec2 d = (abs(uv - rect.xy) - rect.zw) * vec2(aspect, 1.0);
      return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.022;
    }

    float computeSpotMask(vec2 uv) {
      if (uSpotAmt <= 0.002) return 0.0;
      float aspect = uResolution.x / max(1.0, uResolution.y);
      float d = sdSpotBox(uv, uSpotA, aspect);
      d = min(d, sdSpotBox(uv, uSpotB, aspect));
      d = min(d, sdSpotBox(uv, uSpotC, aspect));
      return uSpotAmt * smoothstep(0.0, 0.055, d);
    }

    // Clean ACNH PBR Neutral tone mapper: preserves true luminous pastel albedos & airy shadows (ZERO harsh
    // black-crush toe!) while smoothly rolling highlights off above 0.78 so tabletops never clip or blow out.
    vec3 neutralToneMap(vec3 color) {
      const float startCompression = 0.78;
      const float desaturation = 0.14;
      float x = min(color.r, min(color.g, color.b));
      float offset = x < 0.028 ? x - 17.857 * x * x : 0.014;
      color -= offset;
      float peak = max(color.r, max(color.g, color.b));
      if (peak < startCompression) return color;
      const float d = 1.0 - startCompression;
      float newPeak = 1.0 - d * d / (peak + d - startCompression);
      color *= newPeak / peak;
      float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
      return mix(color, vec3(newPeak), g);
    }

    vec3 linearToSrgb(vec3 c) {
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    vec3 sampleSceneLinear(vec2 uv, float blurAmt) {
      vec3 acc = texture2D(tDiffuse, uv).rgb;
      if (blurAmt > 0.004) {
        // Creamy 17-tap 2-ring optical shallow-DOF Gaussian bokeh in linear HDR space (zero cost when idle!)
        vec2 px = (blurAmt * 5.2) / max(uResolution, vec2(1.0));
        vec2 r1 = px * 0.52;
        vec2 r2 = px * 1.00;
        acc *= 0.18;
        // Inner 8-tap ring (offset by 22.5 deg for smooth isotropic disc)
        acc += texture2D(tDiffuse, clamp(uv + vec2( 0.9239,  0.3827) * r1, 0.002, 0.998)).rgb * 0.0625;
        acc += texture2D(tDiffuse, clamp(uv + vec2( 0.3827,  0.9239) * r1, 0.002, 0.998)).rgb * 0.0625;
        acc += texture2D(tDiffuse, clamp(uv + vec2(-0.3827,  0.9239) * r1, 0.002, 0.998)).rgb * 0.0625;
        acc += texture2D(tDiffuse, clamp(uv + vec2(-0.9239,  0.3827) * r1, 0.002, 0.998)).rgb * 0.0625;
        acc += texture2D(tDiffuse, clamp(uv + vec2(-0.9239, -0.3827) * r1, 0.002, 0.998)).rgb * 0.0625;
        acc += texture2D(tDiffuse, clamp(uv + vec2(-0.3827, -0.9239) * r1, 0.002, 0.998)).rgb * 0.0625;
        acc += texture2D(tDiffuse, clamp(uv + vec2( 0.3827, -0.9239) * r1, 0.002, 0.998)).rgb * 0.0625;
        acc += texture2D(tDiffuse, clamp(uv + vec2( 0.9239, -0.3827) * r1, 0.002, 0.998)).rgb * 0.0625;
        // Outer 8-tap ring
        acc += texture2D(tDiffuse, clamp(uv + vec2( 1.0000,  0.0000) * r2, 0.002, 0.998)).rgb * 0.04;
        acc += texture2D(tDiffuse, clamp(uv + vec2( 0.7071,  0.7071) * r2, 0.002, 0.998)).rgb * 0.04;
        acc += texture2D(tDiffuse, clamp(uv + vec2( 0.0000,  1.0000) * r2, 0.002, 0.998)).rgb * 0.04;
        acc += texture2D(tDiffuse, clamp(uv + vec2(-0.7071,  0.7071) * r2, 0.002, 0.998)).rgb * 0.04;
        acc += texture2D(tDiffuse, clamp(uv + vec2(-1.0000,  0.0000) * r2, 0.002, 0.998)).rgb * 0.04;
        acc += texture2D(tDiffuse, clamp(uv + vec2(-0.7071, -0.7071) * r2, 0.002, 0.998)).rgb * 0.04;
        acc += texture2D(tDiffuse, clamp(uv + vec2( 0.0000, -1.0000) * r2, 0.002, 0.998)).rgb * 0.04;
        acc += texture2D(tDiffuse, clamp(uv + vec2( 0.7071, -0.7071) * r2, 0.002, 0.998)).rgb * 0.04;
      }
      return acc;
    }

    void main() {
      float spotMask = computeSpotMask(vUv);
      // Gentle, airy optical soft-focus outside FTUE spotlights (never muddy or over-blurred!)
      float effBlur = max(uFocusBlur, spotMask * 0.46);
      // A miniature tilt-shift band for the seaside cutscene. Keep the active
      // band sharp and reuse the blur pass only at the near and far edges.
      if (uMiniature > .0) {
        vec2 delta = (vUv - vec2(.5,.535)) * vec2(.6,1.);
        float outside = smoothstep(.21, .49, length(delta));
        effBlur = uMiniature * outside * clamp(uResolution.y / 1500., .55, 1.65);
      }
      vec3 col = sampleSceneLinear(vUv, effBlur) * uExposure;
      if (uShopBlend < 1.) {
        col = mix(texture2D(tShopBefore, vUv).rgb * uExposure, col, smoothstep(0., 1., uShopBlend));
      }

      // Subtle Time-of-Day Highlight / Shadow Tint (keeps shadows fresh & airy, never dirty gray!)
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col *= mix(uLowTint, uHighTint, smoothstep(0.06, 0.72, lum));

      // Clean gentle saturation (avoid heavy shadow-saturation pumping that turns white fur & cream dirty ochre!)
      float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float shadeSat = 1.0 + 0.05 * (1.0 - smoothstep(0.05, 0.36, l2));
      col = mix(vec3(l2), col, uSaturation * shadeSat);

      // Preserve saturated midtones while giving lacquer, cream and glass a
      // brighter shoulder. Keep the toe open on dark wood and moonlit water.
      col *= mix(.91, 1.07, smoothstep(.045,.69,l2));
      col = neutralToneMap(max(col, vec3(0.0)));

      // Pure crisp sRGB conversion (no shadow-crushing S-curve!)
      vec3 srgb = clamp(linearToSrgb(col), 0.0, 1.0);

      vec2 dc = (vUv - vec2(0.5, 0.48)) * vec2(1.12, 1.04);
      float vig = 1.0 - smoothstep(0.35, .91, length(dc)) * uVignette;
      srgb *= vig;

      // Tasteful gentle warm dim outside FTUE tutorial spotlights so unrelated scenery softly recedes without over-darkening!
      if (spotMask > 0.002) {
        srgb *= mix(1.0, 0.80, spotMask);
      }

      // Dreamy ACNH atmospheric pastel/evening glaze during level-start goal & difficulty showcase
      if (uFocusTintAmt > 0.002) {
        srgb = mix(srgb, uFocusTint, clamp(uFocusTintAmt, 0.0, 0.42));
      }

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
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.095, 0.30, 1.22);
    this.composer.addPass(this.bloomPass);

    // Final neutral tone mapping + Golden-Hour Split-Tone + Soft Vignette + Exact sRGB Output
    this.gradePass = new ShaderPass(SunsetGradeShader);
    (this.gradePass.uniforms.uResolution.value as THREE.Vector2).set(Math.max(1, width), Math.max(1, height));
    this.gradePass.renderToScreen = true;
    this.composer.addPass(this.gradePass);
  }

  setMiniatureFocus(amount: number): void {
    this.gradePass.uniforms.uMiniature.value = amount;
  }

  /** Smoothly controls optical shallow-DOF blur & ACNH atmospheric glaze during level-start goal/difficulty intro! */
  setBackdropFocus(blur01: number, tintRgb?: readonly [number, number, number], tintAmt = 0): void {
    const u = this.gradePass.uniforms;
    u.uFocusBlur.value = Math.max(0, Math.min(1.5, blur01));
    if (tintRgb) {
      (u.uFocusTint.value as THREE.Vector3).set(tintRgb[0], tintRgb[1], tintRgb[2]);
    }
    u.uFocusTintAmt.value = Math.max(0, Math.min(0.42, tintAmt));
  }

  /** Smoothly blurs & softly dims unrelated 3D regions during FTUE tutorial while keeping active focus rects razor-sharp! */
  setTutorialSpotlight(amt01: number, rects: ReadonlyArray<readonly [number, number, number, number]>): void {
    const u = this.gradePass.uniforms;
    u.uSpotAmt.value = Math.max(0, Math.min(1, amt01));
    const slots = [u.uSpotA.value as THREE.Vector4, u.uSpotB.value as THREE.Vector4, u.uSpotC.value as THREE.Vector4];
    for (let i = 0; i < 3; i++) {
      const r = rects[i];
      if (r) slots[i].set(r[0], r[1], r[2], r[3]);
      else slots[i].set(-2, -2, 0.01, 0.01);
    }
  }

  applyWeather(w: BlendedWeather): void {
    this.scenePass.clearColor.copy(w.clearColor);
    const u = this.gradePass.uniforms;
    u.uExposure.value = w.exposure;
    u.uVignette.value = w.vignette + .09 + w.starStrength * .16;
    u.uSaturation.value = w.saturation * 1.035;
    (u.uHighTint.value as THREE.Vector3).copy(w.highTint);
    (u.uLowTint.value as THREE.Vector3).copy(w.lowTint);
    this.scenePass.hazeColor.copy(w.skyLow);
    this.scenePass.hazeAmount = 0.024 + w.rainStrength * 0.055;
  }

  private previousFrame = false;

  resize(width: number, height: number, dpr: number): void {
    this.previousFrame = false;
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
    (this.gradePass.uniforms.uResolution.value as THREE.Vector2).set(Math.max(1, width), Math.max(1, height));
  }

  render(blend = 1): void {
    // Scene and bloom both render in place. After the final screen pass swaps,
    // writeBuffer holds the last lit scene without HUD. Keep it for the dissolve.
    const pass = this.gradePass;
    const old = pass.uniforms.uShopBlend.value as number;
    const active = this.previousFrame && blend < 1;
    if (active && blend < old && old < 1 && old >= .5) this.composer.swapBuffers();
    pass.needsSwap = !active;
    pass.uniforms.tShopBefore.value = active ? this.composer.writeBuffer.texture : null;
    pass.uniforms.uShopBlend.value = active ? blend : 1;
    this.composer.render();
    this.previousFrame = true;
  }
}
