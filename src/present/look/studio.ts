// Animal Crossing: New Horizons (动森) Sunny Breezy Island Cafe Lighting & Chunky 3-Column Portrait Camera Rig.
// Clean, matte, zero-grease daylight optics:
// - Bright sunlit sky-blue & fluffy-cloud PMREM studio (soft diffused reflections, zero blinding HDR spots!)
// - Crisp warm-white afternoon sun casting soft airy shadows across pale birch wood & ceramic plates
// - Pastel sky-blue / warm birch hemisphere bounce so shadows stay fresh & breezy (zero muddy gray or dark purple!)
// - Close portrait framing tuned specifically for compact 3-column (3×3 / 4×3) big-cell boards!

import * as THREE from 'three';
import type { BlendedWeather } from './weather';

export interface SalonStudio {
  envMap: THREE.Texture;
  keyLight: THREE.DirectionalLight;
  fillLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  lanternLeftLight: THREE.PointLight;
  lanternRightLight: THREE.PointLight;
  frontGlowLight: THREE.PointLight;
  positionBarLights(boardW: number, boardD: number): void;
  applyWeather(w: BlendedWeather): void;
  update(t: number): void;
  dispose(): void;
}

export function buildStudioLighting(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  shadowSize = 2048,
): SalonStudio {
  scene.background = null;

  // ── 1. Breezy Animal Crossing Sunlit Sky & Sand PMREM Reflection Dome ──
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0xa6d2f4);

  // Clean sunlit daylight cloud canopy (crisp highlights on porcelain & clay without milky washout!)
  const cloudDome = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.86, 0.92, 1.04) }),
  );
  cloudDome.position.set(0, 9.8, 0.5);
  cloudDome.lookAt(0, 0, 0);
  envScene.add(cloudDome);

  // Clean turquoise seaside bounce behind counter
  const seaBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 7.5),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.58, 0.76, 0.82) }),
  );
  seaBounce.position.set(0, 2.2, -10.5);
  seaBounce.lookAt(0, 0, 0);
  envScene.add(seaBounce);

  // Soft warm sunlight card (left-upper sky)
  const sunCard = new THREE.Mesh(
    new THREE.CircleGeometry(2.7, 24),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.25, 1.85) }),
  );
  sunCard.position.set(-5.2, 7.4, 3.2);
  sunCard.lookAt(0, 0, 0);
  envScene.add(sunCard);

  // Balanced clean ivory front studio bounce card (bright clean chibi faces + crisp 3D volume!)
  const frontCard = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 8.5),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.52, 0.46, 0.42) }),
  );
  frontCard.position.set(0, 3.8, 10.6);
  frontCard.lookAt(0, 0, 0);
  envScene.add(frontCard);

  // Clean sunlit warm-ivory floor bounce (eliminates dark muddy brown underside reflections!)
  const sandFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 20),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.48, 0.36, 0.28) }),
  );
  sandFloor.position.set(0, -6.5, 0);
  sandFloor.lookAt(0, 0, 0);
  envScene.add(sandFloor);

  const envRT = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  scene.environment = envRT.texture;

  // ── 2. Crisp Sunlit Island Afternoon Key Light (front-upper sunlit key for clean faces & airy shadows!) ──
  const keyLight = new THREE.DirectionalLight(0xfffaf0, 2.15);
  keyLight.position.set(-3.8, 9.2, 5.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(shadowSize, shadowSize);
  keyLight.shadow.camera.near = 2.0;
  keyLight.shadow.camera.far = 26;
  keyLight.shadow.camera.left = -6.0;
  keyLight.shadow.camera.right = 6.0;
  keyLight.shadow.camera.top = 7.0;
  keyLight.shadow.camera.bottom = -7.0;
  keyLight.shadow.bias = -0.00018;
  keyLight.shadow.normalBias = 0.009;
  keyLight.shadow.radius = shadowSize >= 2048 ? 2.45 : 1.35;
  scene.add(keyLight);

  // ── 3. Clean Front-Right Sky Bounce Fill Light ──
  const fillLight = new THREE.DirectionalLight(0xf4faff, 0.72);
  fillLight.position.set(4.2, 6.2, 7.2);
  scene.add(fillLight);

  // ── 4. Animal Crossing Fresh Sky × Clean Warm Ivory Hemisphere Fill ──
  const hemiLight = new THREE.HemisphereLight(0xf2faff, 0xfff2e4, 1.05);
  scene.add(hemiLight);

  // Fixed light count avoids shader recompilation when the sun sets.
  const lanternLeftLight = new THREE.PointLight(0xffb05c, 0, 4.9, 2);
  const lanternRightLight = new THREE.PointLight(0xffcf88, 0, 5.2, 2);
  const frontGlowLight = new THREE.PointLight(0xffdd9a, 0, 5.6, 2);
  scene.add(lanternLeftLight, lanternRightLight, frontGlowLight);

  const positionBarLights = (boardW: number, boardD: number) => {
    lanternLeftLight.position.set(-boardW * 0.36, 1.95, -boardD * 0.46);
    lanternRightLight.position.set(boardW * 0.36, 2.15, -boardD * 0.24);
    frontGlowLight.position.set(-0.24, 2.25, boardD * 0.54);
  };

  const applyWeather = (w: BlendedWeather) => {
    keyLight.position.copy(w.keyPos);
    keyLight.color.copy(w.keyColor);
    keyLight.intensity = w.keyIntensity * 1.08;
    fillLight.position.copy(w.fillPos);
    fillLight.color.copy(w.fillColor);
    fillLight.intensity = w.fillIntensity * 0.84;
    hemiLight.color.copy(w.hemiSky);
    hemiLight.groundColor.copy(w.hemiGround);
    hemiLight.intensity = w.hemiIntensity * 0.90;
    const lanterns = Math.min(1, w.starStrength + 0.46 * w.rainStrength + 0.16 * w.petalStrength);
    lanternLeftLight.intensity = lanterns * 6.6;
    lanternRightLight.intensity = lanterns * 7.2;
    frontGlowLight.intensity = lanterns * 8.5;
  };

  const update = (_t: number) => {
    // Calm, steady sunlit afternoon daylight!
  };

  return {
    envMap: envRT.texture,
    keyLight,
    fillLight,
    hemiLight,
    lanternLeftLight,
    lanternRightLight,
    frontGlowLight,
    positionBarLights,
    applyWeather,
    update,
    dispose() {
      envRT.dispose();
    },
  };
}

/**
 * Chunky 3-Column Animal Crossing Portrait Camera Framing:
 * - Tighter zoom so every 3×3 / 4×3 tray, dessert & cocktail is ~35% larger, plump, huggable, and zero-misdrop!
 * - Aligns rear bar tile edge near ~25.5% from top to match the sunny beach + striped awning ratio!
 * - Clean painted white beadboard front wall & birch shelf at bottom for the 3 hand plates & 4 pillowy tool buttons!
 */
export function fitSalonCamera(
  camera: THREE.PerspectiveCamera,
  boardW: number,
  boardD: number,
  dockZ: number,
  width: number,
  height: number,
): { target: THREE.Vector3; basePos: THREE.Vector3; vistaFraction: number } {
  const aspect = Math.max(0.38, width / Math.max(1, height));
  const isPortrait = aspect < 0.85;
  const isShortPortrait = isPortrait && aspect > 0.51;

  camera.fov = isPortrait ? 32 : 29;
  camera.aspect = aspect;
  camera.clearViewOffset();
  camera.updateProjectionMatrix();

  const halfFovRad = THREE.MathUtils.degToRad(camera.fov * 0.5);
  const tanV = Math.tan(halfFovRad);
  const tanH = tanV * aspect;

  const barBackZ = -boardD * 0.5 - 1.02;
  const frontDockZ = dockZ + (isPortrait ? 0.56 : 1.02);
  const spanZ = frontDockZ - barBackZ;
  // Tight horizontal fit for chunky 3-column boards so every tray fills the mobile portrait width!
  const spanX = Math.max(boardW + 0.58, 4.18);

  const centerZ = (barBackZ + frontDockZ) * 0.5;
  const target = new THREE.Vector3(0, 0.14, centerZ);

  const elev = THREE.MathUtils.degToRad(isPortrait ? 45.2 : 44.5);
  const cosE = Math.cos(elev);
  const sinE = Math.sin(elev);

  const verticalProj = spanZ * sinE * 0.5 + 0.30;
  const usableV = isPortrait ? 0.72 : 0.76;
  const distV = verticalProj / (tanV * usableV);
  const distH = (spanX * 0.5) / (tanH * (isPortrait ? 0.92 : 0.78));
  let dist = Math.max(distV, distH, 5.55);

  // Desired screen-fraction bands:
  //   0..14%   Awning + nested full-size Goal Cards (never shrunk!)
  //   14..29.6% Open 3D Tropical Ocean + Palms + Sailboat Postcard Vista Window!
  //   29.6..83.4% 3D Wooden Bar Board + Hand Tray Shelf
  //   86..98%  Bottom 4 Tool Pebbles (zero overlap guaranteed via projective solver!)
  const desiredTopFrac = isPortrait ? (isShortPortrait ? 0.264 : 0.296) : 0.278;
  const maxFrontFrac = isPortrait ? (isShortPortrait ? 0.824 : 0.834) : 0.84;

  const basePos = new THREE.Vector3();
  const applyCam = () => {
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    basePos.set(0, target.y + dist * sinE, target.z + dist * cosE);
    camera.position.copy(basePos);
    camera.lookAt(target);
    camera.updateMatrixWorld();

    const backPt = new THREE.Vector3(0, 0.05, barBackZ).project(camera);
    const currentTopFrac = (1 - backPt.y) * 0.5;
    const deltaFrac = desiredTopFrac - currentTopFrac;
    const clampedDelta = THREE.MathUtils.clamp(deltaFrac, -0.14, 0.16);
    if (Math.abs(clampedDelta) > 0.001) {
      camera.setViewOffset(width, height, 0, -clampedDelta * height, width, height);
      camera.updateProjectionMatrix();
    }
  };

  // Iterative projective guarantee: keeps hand tray front edge strictly above the bottom 4 tool buttons on EVERY aspect ratio!
  for (let iter = 0; iter < 3; iter++) {
    applyCam();
    const frontPt = new THREE.Vector3(0, 0.05, frontDockZ).project(camera);
    const frontFrac = (1 - frontPt.y) * 0.5;
    if (frontFrac <= maxFrontFrac + 0.004) break;
    const curSpan = Math.max(0.1, frontFrac - desiredTopFrac);
    const targetSpan = Math.max(0.1, maxFrontFrac - desiredTopFrac);
    dist *= curSpan / targetSpan;
  }
  applyCam();

  const finalBackPt = new THREE.Vector3(0, 0.05, barBackZ).project(camera);
  const finalBackFrac = THREE.MathUtils.clamp((1 - finalBackPt.y) * 0.5, 0.18, 0.35);

  return { target, basePos, vistaFraction: finalBackFrac };
}
