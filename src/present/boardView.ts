// 3D Board View, Interactive Drag-Drop Staging, Liquid Slosh & Q-Bounce Physics, Choreographed Pack Animations,
// and 1:1 3D SKU Portrait Snapshotter for the HUD Goal Badges.

import * as THREE from 'three';
import { installCounterBatches } from './models/counterBatches';
import { NEW_MENU, SKU_BY_ID, SKU_LIST, type SkuId } from '../core/skus';
import {
  TRAY_CAPACITY,
  type GameSnapshot,
  type MoveResult,
  type PreviewResult,
} from '../core/types';
import { makeCanvas } from '../platform/index';
import { createSalonMaterials, type SalonMaterialBank, type TableThemeId } from './look/materials';
import { MiamiSeasideVista, type VistaThemeId } from './look/seasideVista';
import { buildStudioLighting, fitSalonCamera, type SalonStudio } from './look/studio';
import {
  createBlendedWeather,
  DAY_CYCLE_LEN,
  dominantWeatherForPhase,
  phaseForWeather,
  sampleContinuousWeather,
  type BlendedWeather,
  type WeatherId,
} from './look/weather';
import {
  type BarEnvironmentRig,
  BoardPropFactory,
  CELL_STEP_X,
  CELL_STEP_Z,
  DOCK_OFFSET_Z,
  HAND_TRAY_Y,
  SLOT_OFFSETS,
  type ClocheLock3D,
  type GiftBox3D,
  type PackBox3D,
} from './models/boardProps';
import { SkuModelFactory, type SkuMeshInstance } from './models/skus3d';
import { BeachLobbyScene } from './models/beachLobbyScene';
import { CafeGuestActor, type CafeGuestState, type GuestAnimalId } from './models/animalActors3d';
import { AmbientSunsetMotes, HoverPreviewLayer, SalonVfx } from './vfx';

export type BackdropStage = 'splash' | 'lobby' | 'gameplay';

interface BoardCellVisual {
  row: number;
  col: number;
  worldPos: THREE.Vector3;
  coaster: { root: THREE.Group; base: THREE.Mesh };
  trayMesh: THREE.Group | null;
  giftBox: GiftBox3D | null;
  cloche: ClocheLock3D | null;
}

interface HandTrayVisual {
  index: number;
  homePos: THREE.Vector3;
  root: THREE.Group;
  trayMesh: THREE.Group;
  items: SkuMeshInstance[];
  slideT: number; // 0..1 entry animation
  wiggleT: number; // 0..1 crisp elastic tap/lift pickup wobble!
}

interface LiveItem {
  uid: number;
  sku: SkuId;
  inst: SkuMeshInstance;
  row: number;
  col: number;
  slot: number;
  bounceT: number;
  sloshX: number;
  sloshZ: number;
  sloshVx: number;
  sloshVz: number;
}

interface FlightAnim {
  uid: number;
  inst: SkuMeshInstance;
  from: THREE.Vector3;
  to: THREE.Vector3;
  delay: number;
  dur: number;
  t: number;
  done: boolean;
}

interface PackAnim {
  row: number;
  col: number;
  sku: SkuId;
  pos: THREE.Vector3;
  items: { inst: SkuMeshInstance; origin: THREE.Vector3 }[];
  box: PackBox3D;
  t: number;
  phase: 'hop' | 'box' | 'fly';
  flyFrom: THREE.Vector3;
  flyTo: THREE.Vector3;
  matchedQuota: boolean;
  delay: number;
  soundPlayed: boolean;
  latched: boolean;
}

interface UnwrapAnim {
  pos: THREE.Vector3;
  opened: boolean;
  t: number;
  delay: number;
  triggered: boolean;
  row: number;
  col: number;
  newLayers: number;
}

interface ClocheLiftAnim {
  cloche: ClocheLock3D;
  t: number;
  delay: number;
  started: boolean;
}

interface TrayClearAnim {
  mesh: THREE.Group;
  startPos: THREE.Vector3;
  delay: number;
  dur: number;
  t: number;
  started: boolean;
  style: 'pack' | 'empty';
}

export interface BoardAudioHooks {
  onPick?(): void;
  onDrop?(): void;
  onHoverCell?(row: number, col: number, willPack: boolean): void;
  onClink?(count: number): void;
  onCakePop?(count: number): void;
  onPack?(index: number, total: number): void;
  onLatch?(index: number, total: number): void;
  onRibbon?(): void;
  onBoxOpen?(): void;
  onUnlock?(): void;
  onToolReroll?(): void;
  onToolSmash?(): void;
  onToolClearCol?(): void;
}

// All food is authored facing +Z. Keep that heading through deals, sorting and undo.
export class SalonBoardView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(33, 1, 0.2, 60);
  readonly mats: SalonMaterialBank;
  readonly vista: MiamiSeasideVista;
  readonly skuFactory: SkuModelFactory;
  readonly propFactory: BoardPropFactory;
  readonly vfx = new SalonVfx();
  readonly previewLayer = new HoverPreviewLayer();
  private readonly motes: AmbientSunsetMotes;
  vistaFraction = 0.21;

  private readonly studio: SalonStudio;
  private readonly beachLobby: BeachLobbyScene;
  private readonly cafeGuest: CafeGuestActor;
  private pendingGuestReaction: { wait: number; kind: 'match' | 'combo'; comboLevel: number } | null = null;
  private backdropStage: BackdropStage = 'lobby';
  private barRig: BarEnvironmentRig | null = null;
  private musicPlaying = true;
  private dayPhase = 1; // Continuous [0, DAY_CYCLE_LEN): 0=Morning -> 1=Sunny -> 2=Sunset -> 3=Lavender -> 4=Rainy -> 5=Starry
  private phaseGlideTarget: number | null = null;
  private timeCycleSpeed = 1.0; // 1.0 = silky full 6-mood island day-night cycle (0 = static)
  readonly weatherState: BlendedWeather = createBlendedWeather('sunny');
  private readonly envGroup = new THREE.Group();
  private readonly boardGroup = new THREE.Group();
  private readonly itemsGroup = new THREE.Group();
  private readonly handGroup = new THREE.Group();
  private readonly animGroup = new THREE.Group();

  private rows = 4;
  private cols = 4;
  private boardW = 4 * CELL_STEP_X;
  private boardD = 4 * CELL_STEP_Z;
  private dockZ = 3.2;

  private cells: (BoardCellVisual | null)[][] = [];
  private handVisuals: HandTrayVisual[] = [];
  private liveItems = new Map<number, LiveItem>();

  private flights: FlightAnim[] = [];
  private packAnims: PackAnim[] = [];
  private unwrapAnims: UnwrapAnim[] = [];
  private clocheLifts: ClocheLiftAnim[] = [];
  private trayClears: TrayClearAnim[] = [];
  private trayBounces: Array<{ mesh: THREE.Group; t: number }> = [];
  private pendingSync: GameSnapshot | null = null;
  private animating = false;
  private animTimer = 0;

  // Interactive drag & tap-to-place state
  private dragIndex = -1;
  private selectedHandIndex = -1;
  private dragHoverCell: { row: number; col: number } | null = null;
  private dragTargetPos = new THREE.Vector3();
  private dragLastPos = new THREE.Vector3();
  private dragSloshX = 0;
  private dragSloshZ = 0;
  private dragSloshVx = 0;
  private dragSloshVz = 0;
  private toolHighlightMode: 'none' | 'smash' | 'clearCol' = 'none';
  private hoveredCol = -1;

  // Camera shake trauma, title camera breathing & idle clock
  private clock = 0;
  private trauma = 0;
  private titleMode = false;
  private titleBlend = 0; // 0 = gameplay camera, 1 = relaxed sunlit live-3D title screen showcase
  private baseCamPos = new THREE.Vector3(0, 9, 7);
  private camTarget = new THREE.Vector3(0, 0, 0.5);
  private nearCompleteKeys = new Set<string>();
  private goalTargetResolver: ((sku: SkuId) => [number, number] | null) | null = null;

  private readonly ray = new THREE.Raycaster();
  private readonly scratchRestPos = new THREE.Vector3();
  private readonly ndc = new THREE.Vector2();
  private readonly tablePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly scratchVec = new THREE.Vector3();

  private audioHooks: BoardAudioHooks = {};
  private viewW = 412;
  private viewH = 860;

  constructor(renderer: THREE.WebGLRenderer, shadowSize = 2048) {
    this.mats = createSalonMaterials();
    this.vista = new MiamiSeasideVista(this.mats);
    this.skuFactory = new SkuModelFactory(this.mats);
    this.propFactory = new BoardPropFactory(this.mats);
    this.studio = buildStudioLighting(this.scene, renderer, shadowSize);
    this.beachLobby = new BeachLobbyScene(this.studio.envMap);
    this.cafeGuest = new CafeGuestActor();
    this.motes = new AmbientSunsetMotes(this.mats.glowTex, 34);

    this.scene.add(
      this.envGroup,
      this.cafeGuest.root,
      this.boardGroup,
      this.itemsGroup,
      this.handGroup,
      this.animGroup,
      this.vfx.root,
      this.previewLayer.root,
      this.motes.points,
    );
    this.prepareBatches = installCounterBatches(this.scene, [this.boardGroup, this.itemsGroup, this.handGroup]);
  }

  private readonly prepareBatches: (camera: THREE.Camera) => void;

  /** Queue the playable materials while the beach is visible. Compile traverses
   * hidden meshes too, including the counter instances prepared above. */
  async preparePlay(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget): Promise<void> {
    const previous = renderer.getRenderTarget();
    this.prepareBatches(this.camera);
    let work: Promise<THREE.Object3D[]>;
    try {
      // Match the linear HDR framebuffer of the real pass, never bind it across an await.
      renderer.setRenderTarget(target);
      work = Promise.all([
        renderer.compileAsync(this.scene, this.camera),
        renderer.compileAsync(this.vista.scene, this.vista.camera),
      ]);
    } finally {
      renderer.setRenderTarget(previous);
    }
    await work;
  }

  setAudioHooks(hooks: BoardAudioHooks): void {
    this.audioHooks = hooks;
  }

  setGoalTargetResolver(fn: (sku: SkuId) => [number, number] | null): void {
    this.goalTargetResolver = fn;
  }

  setTitleMode(active: boolean, instant = false): void {
    this.titleMode = active;
    if (instant) this.titleBlend = active ? 1 : 0;
  }

  setBackdropStage(stage: BackdropStage): void {
    this.backdropStage = stage;
    if (stage === 'splash' || stage === 'lobby') {
      this.beachLobby.setMode(stage);
      this.beachLobby.resize(this.viewW, this.viewH);
    }
  }

  getBackdropStage(): BackdropStage {
    return this.backdropStage;
  }

  renderActiveBackdrop(renderer: THREE.WebGLRenderer): boolean {
    if (this.backdropStage === 'splash' || this.backdropStage === 'lobby') {
      this.beachLobby.render(renderer);
      return true;
    }
    return false;
  }

  cellScreenRect(row: number, col: number): [number, number, number, number] | null {
    const cv = this.cells[row]?.[col];
    if (!cv) return null;
    const hw = CELL_STEP_X * 0.48;
    const hd = CELL_STEP_Z * 0.48;
    const corners = [
      new THREE.Vector3(cv.worldPos.x - hw, 0.04, cv.worldPos.z - hd),
      new THREE.Vector3(cv.worldPos.x + hw, 0.04, cv.worldPos.z - hd),
      new THREE.Vector3(cv.worldPos.x - hw, 0.04, cv.worldPos.z + hd),
      new THREE.Vector3(cv.worldPos.x + hw, 0.04, cv.worldPos.z + hd),
    ];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of corners) {
      p.project(this.camera);
      const sx = (p.x * 0.5 + 0.5) * this.viewW;
      const sy = (-p.y * 0.5 + 0.5) * this.viewH;
      if (sx < minX) minX = sx;
      if (sx > maxX) maxX = sx;
      if (sy < minY) minY = sy;
      if (sy > maxY) maxY = sy;
    }
    return [minX, minY, Math.max(12, maxX - minX), Math.max(12, maxY - minY)];
  }

  setMusicPlaying(playing: boolean): void {
    this.musicPlaying = playing;
  }

  getWeather(): WeatherId {
    return dominantWeatherForPhase(this.dayPhase);
  }

  getDayPhase(): number {
    return this.dayPhase;
  }

  getTimeCycleSpeed(): number {
    return this.timeCycleSpeed;
  }

  setTimeCycleSpeed(speed: number): void {
    this.timeCycleSpeed = Math.max(0, Math.min(6, speed));
  }

  setDayPhaseInstant(phase: number): void {
    this.dayPhase = ((phase % DAY_CYCLE_LEN) + DAY_CYCLE_LEN) % DAY_CYCLE_LEN;
    this.phaseGlideTarget = null;
    sampleContinuousWeather(this.weatherState, this.dayPhase);
    this.studio.applyWeather(this.weatherState);
    this.vista.applyWeather(this.weatherState);
    this.beachLobby.applyWeather(this.weatherState);
    this.motes.setWeatherMix(
      this.weatherState.rainStrength,
      this.weatherState.petalStrength,
      this.weatherState.fireflyStrength,
    );
  }

  private guestLevel = 1;
  private invitedGuest?: GuestAnimalId;
  private keepsake: GuestAnimalId | null = null;

  setKeepsake(id: GuestAnimalId | null): void {
    this.keepsake = id;
    this.barRig?.setKeepsake(id);
  }

  setVistaTheme(id: VistaThemeId): void {
    const before = this.vista.getTheme();
    this.vista.setTheme(id);
    if (before !== id && (before === 'bamboo_cove' || id === 'bamboo_cove')) {
      this.setLevelGuest(this.guestLevel, false, this.invitedGuest);
    }
  }

  getVistaTheme(): VistaThemeId {
    return this.vista.getTheme();
  }

  setTableTheme(id: TableThemeId): void {
    this.mats.applyTableTheme(id);
    this.barRig?.setTableTheme(id);
    // A theme can change while the existing board is in play.
    const pocket = this.propFactory.coasterGeometry;
    for (const row of this.cells) {
      for (const cell of row) if (cell) cell.coaster.base.geometry = pocket;
    }
  }

  getTableTheme(): TableThemeId {
    return this.mats.getTableTheme();
  }

  setWeather(id: WeatherId, instant = false): void {
    const dest = phaseForWeather(id);
    if (instant) {
      this.dayPhase = dest;
      this.phaseGlideTarget = null;
      sampleContinuousWeather(this.weatherState, this.dayPhase);
      this.studio.applyWeather(this.weatherState);
      this.vista.applyWeather(this.weatherState);
      this.beachLobby.applyWeather(this.weatherState);
      this.motes.setWeatherMix(
        this.weatherState.rainStrength,
        this.weatherState.petalStrength,
        this.weatherState.fireflyStrength,
      );
    } else {
      // Advance smoothly forward along the 6-mood celestial arc (Morning -> Sunny -> Sunset -> Lavender -> Rain -> Starry)
      const curMod = ((this.dayPhase % DAY_CYCLE_LEN) + DAY_CYCLE_LEN) % DAY_CYCLE_LEN;
      const diff = ((dest - curMod) % DAY_CYCLE_LEN + DAY_CYCLE_LEN) % DAY_CYCLE_LEN;
      if (diff < 0.01) {
        this.phaseGlideTarget = null;
      } else {
        this.dayPhase = curMod;
        this.phaseGlideTarget = curMod + diff;
      }
    }
  }

  /** Joyful 3D star celebration fountain across the counter on level victory! */
  celebrateWin(earned: number): void {
    this.cafeGuest.triggerWin();
    const hues = ['#ff9ebb', '#ffe066', '#88e4c4'];
    for (let i = 0; i < earned; i++) {
      const x = (i - (earned - 1) / 2) * 1.2;
      this.vfx.starBurst(new THREE.Vector3(x, 0.25, -0.25), hues[i], 3);
    }
  }

  /** Selects the per-level non-Shiba café guest peeking half-body behind the bar counter. */
  setLevelGuest(levelId: number, animateEntrance = true, invitedGuest?: GuestAnimalId): GuestAnimalId {
    this.guestLevel = levelId;
    this.invitedGuest = invitedGuest;
    if (invitedGuest) {
      this.cafeGuest.setGuestById(invitedGuest, animateEntrance);
    } else if (this.vista.getTheme() === 'bamboo_cove') {
      this.cafeGuest.setGuestById('red_panda', animateEntrance);
    } else {
      this.cafeGuest.setGuestForLevel(levelId, animateEntrance);
    }
    const id = this.cafeGuest.getActiveId();
    this.cafeGuest.positionBehindCounter(this.boardW, this.boardD);
    return id;
  }

  /** Direct QA override to inspect any of the 6 non-Shiba guests behind the counter. */
  setGuestById(id: GuestAnimalId): void {
    this.cafeGuest.setGuestById(id, false);
    this.cafeGuest.positionBehindCounter(this.boardW, this.boardD);
  }

  snapGuestStateForQa(st: CafeGuestState, progress = 0.35): void {
    this.cafeGuest.snapStateForQa(st, progress);
  }

  /** Deterministic QA helper to inspect articulated beach cooler layers, rope-snap & hinged lid-open poses! */
  previewCoolerPoseForQa(
    row: number,
    col: number,
    mode: 'layers' | 'unwrap' | 'open',
    param: number,
  ): boolean {
    const box = this.cells[row]?.[col]?.giftBox;
    if (!box) return false;
    box.resetAnimPose();
    if (mode === 'layers') {
      box.setLayers(Math.max(0, Math.min(3, Math.round(param))));
    } else if (mode === 'unwrap') {
      box.setLayers(2);
      box.animateUnwrapLayer(1, param);
    } else {
      box.setLayers(1);
      box.animateOpen(param);
    }
    return true;
  }

  getGuestInfo(): { id: GuestAnimalId; state: CafeGuestState; screenPos: [number, number] } {
    return {
      id: this.cafeGuest.getActiveId(),
      state: this.cafeGuest.getState(),
      screenPos: this.worldToScreen(this.cafeGuest.getWorldCenter()),
    };
  }

  setGuestWorried(worried: boolean): void {
    this.cafeGuest.setWorried(worried);
  }

  hitTestGuest(sx: number, sy: number): boolean {
    const [gx, gy] = this.worldToScreen(this.cafeGuest.getWorldCenter());
    const hitR = Math.max(56, Math.min(92, this.viewW * 0.17));
    return Math.hypot(sx - gx, sy - gy) <= hitR;
  }

  pokeGuest(): void {
    this.cafeGuest.triggerMatch();
  }

  hitTestBeachCrab(sx: number, sy: number): boolean {
    return this.beachLobby.hitTestCrab(sx, sy);
  }

  pokeBeachCrab(): void {
    this.beachLobby.pokeCrab();
  }

  getCrabScreenPos(): [number, number] {
    return this.beachLobby.getCrabScreenPos();
  }

  /** Triggers an instant crisp tap-wiggle bounce the moment a hand tray is touched/picked up! */
  touchHandTray(trayIndex: number): void {
    const hv = this.handVisuals[trayIndex];
    if (!hv || !hv.root.visible) return;
    hv.wiggleT = 0;
  }

  hitTestTurntable(sx: number, sy: number): boolean {
    if (!this.barRig) return false;
    const pt = this.screenToTable(sx, sy, this.scratchVec);
    if (!pt) return false;
    return Math.hypot(pt.x - this.barRig.turntablePos.x, pt.z - this.barRig.turntablePos.z) < 0.78;
  }

  isAnimating(): boolean {
    return this.animating;
  }

  getDraggingIndex(): number {
    return this.dragIndex;
  }

  getSelectedHandIndex(): number {
    return this.selectedHandIndex;
  }

  selectHandTray(trayIndex: number): void {
    if (trayIndex < 0) {
      this.selectedHandIndex = -1;
      this.dragHoverCell = null;
      this.previewLayer.setSelectedHandPos(null);
      this.previewLayer.clear();
      this.refreshCoasterMaterials(null);
      return;
    }
    const hv = this.handVisuals[trayIndex];
    if (!hv || !hv.root.visible) {
      this.selectHandTray(-1);
      return;
    }
    this.selectedHandIndex = trayIndex;
    hv.wiggleT = 0;
    this.previewLayer.setSelectedHandPos(hv.homePos);
    this.audioHooks.onPick?.();
  }

  setToolMode(mode: 'none' | 'smash' | 'clearCol'): void {
    this.toolHighlightMode = mode;
    this.hoveredCol = -1;
    this.refreshCoasterMaterials(null);
  }

  /** Adds a crisp tactile micro camera recoil punch (used when Hard / Super Hard opening crests slam down!). */
  triggerCameraPunch(amount: number): void {
    this.trauma = Math.min(1.0, Math.max(this.trauma, amount));
  }

  /** Render a single atlas of the menu, then extract one transparent portrait per HUD badge. */
  renderSkuIcons(renderer: THREE.WebGLRenderer): Record<SkuId, HTMLCanvasElement> {
    const size = 128;
    const columns = Math.ceil(Math.sqrt(SKU_LIST.length));
    const tiles = SKU_LIST.map((meta, i) => ({
      meta, x: (i % columns) * size, y: Math.floor(i / columns) * size,
      special: NEW_MENU.some(d => d.id === meta.id),
    }));
    const rt = new THREE.WebGLRenderTarget(columns * size, Math.ceil(tiles.length / columns) * size, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      samples: 4,
    });
    rt.scissorTest = true;
    const iconScene = new THREE.Scene();
    iconScene.environment = this.studio.envMap;
    const key = new THREE.DirectionalLight(0xfffaf2, 1.72);
    key.position.set(-2.4, 4.4, 3.2);
    iconScene.add(key);
    iconScene.add(new THREE.HemisphereLight(0xf8feff, 0xd8cec0, 0.80));
    const frontFill = new THREE.DirectionalLight(0xfffdf8, 0.46);
    frontFill.position.set(0.8, 1.4, 3.6);
    iconScene.add(frontFill);
    const rim = new THREE.DirectionalLight(0xe6f8ff, 0.48);
    rim.position.set(2.5, 2.5, -2.5);
    iconScene.add(rim);

    const iconCam = new THREE.PerspectiveCamera(27, 1, 0.1, 10);
    iconCam.position.set(0.0, 0.44, 1.24);
    iconCam.lookAt(0, 0.20, 0);

    const prevTarget = renderer.getRenderTarget();
    const prevClearColor = new THREE.Color();
    renderer.getClearColor(prevClearColor);
    const prevClearAlpha = renderer.getClearAlpha();

    // Clean daylight soft-shoulder + gentle candy vibrance so HUD icons match the vibrant 3D board!
    const toneMapRgb = (rIn: number, gIn: number, bIn: number, exp: number, sat = 1.24): [number, number, number] => {
      let r = Math.max(0, rIn * exp);
      let g = Math.max(0, gIn * exp);
      let b = Math.max(0, bIn * exp);
      const lum = r * 0.2126 + g * 0.7152 + b * 0.0722;
      r = Math.max(0, lum + (r - lum) * sat);
      g = Math.max(0, lum + (g - lum) * sat);
      b = Math.max(0, lum + (b - lum) * sat);
      const peak = Math.max(r, g, b);
      const knee = 0.68;
      if (peak > knee) {
        const comp = knee + (1 - knee) * (1 - Math.exp(-(peak - knee) / (1 - knee)));
        const k = comp / peak;
        r *= k;
        g *= k;
        b *= k;
      }
      const toSrgb = (v: number) => {
        const c = Math.max(0, Math.min(1, v));
        const s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
        return Math.max(0, Math.min(255, Math.round(s * 255)));
      };
      return [toSrgb(r), toSrgb(g), toSrgb(b)];
    };

    const prevGlassOpacity = this.mats.glass.opacity;

    // Frame each dish once at boot. Use the visible food silhouette, excluding the contact shadow.
    const foodCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 5);
    const frameDish = (root: THREE.Group, overhead: boolean) => {
      foodCam.position.set(0, overhead ? 1.35 : 0.64, 1);
      foodCam.lookAt(0, 0, 0);
      foodCam.updateMatrixWorld();
      root.updateMatrixWorld(true);
      const bounds = new THREE.Box3();
      const pt = new THREE.Vector3();
      const mv = new THREE.Matrix4();
      root.traverseVisible(mesh => {
        if (!(mesh instanceof THREE.Mesh)) return;
        mv.multiplyMatrices(foodCam.matrixWorldInverse, mesh.matrixWorld);
        const pos = mesh.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) bounds.expandByPoint(pt.fromBufferAttribute(pos, i).applyMatrix4(mv));
      });
      const { x, y } = bounds.getCenter(pt);
      const span = bounds.getSize(pt);
      const radius = 0.54 * Math.max(span.x, span.y);
      foodCam.left = x - radius;
      foodCam.right = x + radius;
      foodCam.top = y + radius;
      foodCam.bottom = y - radius;
      foodCam.updateProjectionMatrix();
    };
    const out = {} as Record<SkuId, HTMLCanvasElement>;
    const pixels = new Uint8Array(rt.width * rt.height * 4);
    try {
      this.mats.glass.opacity = 0.20;
      renderer.setClearColor(0x000000, 0);
      for (const { meta, x, y, special } of tiles) {
        const inst = this.skuFactory.create(meta.id);
        if (meta.id === 'berry_cake' || meta.id === 'matcha_mousse') inst.root.scale.setScalar(1.24);
        else if (meta.id === 'caramel_pudding') inst.root.scale.setScalar(1.20);
        else if (meta.id === 'choco_cupcake') inst.root.scale.setScalar(1.15);
        else inst.root.scale.setScalar(0.98);
        if (special) {
          inst.contact.visible = false;
          frameDish(inst.root, ['tomato_pizza', 'blueberry_donut', 'watermelon_pop'].includes(meta.id));
        }
        iconScene.add(inst.root);
        // Limit both clear and MSAA resolve to this cell, preserving earlier icons.
        rt.viewport.set(x, y, size, size);
        rt.scissor.copy(rt.viewport);
        renderer.setRenderTarget(rt);
        renderer.clear(true, true, true);
        renderer.render(iconScene, special ? foodCam : iconCam);
        iconScene.remove(inst.root);
      }
      // One GPU readback for the whole menu.
      renderer.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, pixels);
    } finally {
      this.mats.glass.opacity = prevGlassOpacity;
      renderer.setRenderTarget(prevTarget);
      renderer.setClearColor(prevClearColor, prevClearAlpha);
      rt.dispose();
    }

    for (const { meta, x: tileX, y: tileY, special } of tiles) {
      const isCocktail = meta.category === 'cocktail';
      const canvas = makeCanvas(size, size);
      const ctx = canvas.getContext('2d')!;
      const imgData = ctx.createImageData(size, size);
      const dst = imgData.data;
      for (let y = 0; y < size; y++) {
        const srcRow = ((tileY + size - 1 - y) * rt.width + tileX) * 4;
        const dstRow = y * size * 4;
        for (let x = 0; x < size; x++) {
          const si = srcRow + x * 4;
          const di = dstRow + x * 4;
          const a = pixels[si + 3];
          if (a === 0) {
            dst[di] = 0;
            dst[di + 1] = 0;
            dst[di + 2] = 0;
            dst[di + 3] = 0;
          } else if (isCocktail) {
            const outA = a > 75 ? Math.min(255, Math.round(a * 1.55)) : a;
            const invA = Math.min(1.22, 255 / a);
            const [rr, gg, bb] = toneMapRgb(
              (pixels[si] / 255) * invA,
              (pixels[si + 1] / 255) * invA,
              (pixels[si + 2] / 255) * invA,
              0.92,
            );
            dst[di] = rr;
            dst[di + 1] = gg;
            dst[di + 2] = bb;
            dst[di + 3] = outA;
          } else {
            const invA = 1 / (a / 255);
            const [rr, gg, bb] = toneMapRgb(
              (pixels[si] / 255) * invA,
              (pixels[si + 1] / 255) * invA,
              (pixels[si + 2] / 255) * invA,
              1.05,
              special ? 1.04 : 1.24,
            );
            dst[di] = rr;
            dst[di + 1] = gg;
            dst[di + 2] = bb;
            dst[di + 3] = a;
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);
      out[meta.id] = canvas;
    }
    return out;
  }

  cellWorldPos(row: number, col: number): THREE.Vector3 {
    const x = (col - (this.cols - 1) * 0.5) * CELL_STEP_X;
    const z = (row - (this.rows - 1) * 0.5) * CELL_STEP_Z;
    return new THREE.Vector3(x, 0, z);
  }

  slotWorldPos(row: number, col: number, slot: number): THREE.Vector3 {
    const base = this.cellWorldPos(row, col);
    const [ox, oz] = SLOT_OFFSETS[slot] ?? [0, 0];
    return new THREE.Vector3(base.x + ox, 0.077, base.z + oz);
  }

  resize(w: number, h: number): void {
    this.viewW = w;
    this.viewH = h;
    const fit = fitSalonCamera(this.camera, this.boardW, this.boardD, this.dockZ, w, h);
    this.baseCamPos.copy(fit.basePos);
    this.camTarget.copy(fit.target);
    this.vistaFraction = fit.vistaFraction;
    const bandH = Math.max(48, Math.ceil(h * this.vistaFraction) + 22);
    this.vista.resize(w, bandH);
    this.beachLobby.resize(w, h);
  }

  /** Rebuilds the entire 3D Miami beach bar, coasters, trays, gift boxes, cloches, and bottom hand for a snapshot. */
  syncSnapshot(snap: GameSnapshot, animateHandEntry = false, keepParticles = false): void {
    this.clearRunningAnims();
    this.clearGroup(this.boardGroup);
    this.clearGroup(this.itemsGroup);
    this.clearGroup(this.handGroup);
    this.liveItems.clear();
    if (!keepParticles) this.vfx.clear();
    this.previewLayer.clear();
    this.previewLayer.setSelectedHandPos(null);
    this.dragIndex = -1;
    this.selectedHandIndex = -1;
    this.dragHoverCell = null;

    const rebuildBar = !this.barRig || this.rows !== snap.rows || this.cols !== snap.cols;
    this.rows = snap.rows;
    this.cols = snap.cols;
    this.boardW = this.cols * CELL_STEP_X;
    this.boardD = this.rows * CELL_STEP_Z;
    this.dockZ = this.boardD * 0.5 + DOCK_OFFSET_Z;

    this.studio.positionBarLights(this.boardW, this.boardD);
    // Keep the counter and its spinning turntable alive across moves and undo.
    if (rebuildBar) {
      this.barRig?.dispose();
      this.clearGroup(this.envGroup);
      this.barRig = this.propFactory.createCafeEnvironment(this.boardW, this.boardD);
      this.barRig.setKeepsake(this.keepsake);
      this.envGroup.add(this.barRig.root);
    }
    this.cafeGuest.positionBehindCounter(this.boardW, this.boardD);
    this.resize(this.viewW, this.viewH);

    // All pockets share one instanced mesh for the active table.
    this.cells = [];
    for (let r = 0; r < snap.rows; r++) {
      const rowVis: (BoardCellVisual | null)[] = [];
      for (let c = 0; c < snap.cols; c++) {
        const cell = snap.grid[r][c];
        if (cell.kind === 'void') {
          rowVis.push(null);
          continue;
        }
        const pos = this.cellWorldPos(r, c);
        const coaster = this.propFactory.createCoaster();
        coaster.root.position.copy(pos);
        this.boardGroup.add(coaster.root);

        const vis: BoardCellVisual = {
          row: r,
          col: c,
          worldPos: pos,
          coaster,
          trayMesh: null,
          giftBox: null,
          cloche: null,
        };

        if (cell.kind === 'placed') {
          const tray = this.propFactory.createServingTray();
          tray.position.copy(pos);
          this.boardGroup.add(tray);
          vis.trayMesh = tray;

          for (let s = 0; s < TRAY_CAPACITY; s++) {
            const u = cell.slots[s];
            if (!u) continue;
            const inst = this.skuFactory.create(u.sku);
            const sp = this.slotWorldPos(r, c, s);
            inst.root.position.copy(sp);
            this.itemsGroup.add(inst.root);
            this.liveItems.set(u.uid, {
              uid: u.uid,
              sku: u.sku,
              inst,
              row: r,
              col: c,
              slot: s,
              bounceT: 1,
              sloshX: 0,
              sloshZ: 0,
              sloshVx: 0,
              sloshVz: 0,
            });
          }
        } else if (cell.kind === 'giftbox') {
          const box = this.propFactory.createGiftBox(cell.boxLayers);
          box.root.position.copy(pos);
          this.boardGroup.add(box.root);
          vis.giftBox = box;
        } else if (cell.kind === 'chargelock') {
          const cloche = this.propFactory.createClocheLock(Math.max(1, cell.needPacks - snap.totalPacks));
          cloche.root.position.copy(pos);
          this.boardGroup.add(cloche.root);
          vis.cloche = cloche;
        }

        rowVis.push(vis);
      }
      this.cells.push(rowVis);
    }

    // Track pure near-complete plates (4 or 5 matching items -> gentle happy anticipatory breathing!)
    this.nearCompleteKeys.clear();
    for (let r = 0; r < snap.rows; r++) {
      for (let c = 0; c < snap.cols; c++) {
        const cell = snap.grid[r][c];
        if (cell.kind !== 'placed') continue;
        let firstSku: SkuId | null = null;
        let cnt = 0;
        let pure = true;
        for (const u of cell.slots) {
          if (!u) continue;
          cnt++;
          if (!firstSku) firstSku = u.sku;
          else if (u.sku !== firstSku) pure = false;
        }
        if (pure && cnt >= 4 && cnt < TRAY_CAPACITY) {
          this.nearCompleteKeys.add(`${r},${c}`);
        }
      }
    }

    this.rebuildHandVisuals(snap, animateHandEntry);
  }

  private rebuildHandVisuals(snap: GameSnapshot, animateEntry: boolean): void {
    this.clearGroup(this.handGroup);
    this.handVisuals = [];
    const spacing = 1.25;

    for (let i = 0; i < snap.hand.length; i++) {
      const h = snap.hand[i];
      const home = new THREE.Vector3((i - 1) * spacing, HAND_TRAY_Y, this.dockZ);
      const root = new THREE.Group();
      root.position.copy(home);
      if (animateEntry) root.position.x += 2.2 + i * 0.45;

      const trayMesh = this.propFactory.createServingTray();
      root.add(trayMesh);

      const items: SkuMeshInstance[] = [];
      if (!h.used && h.items.length > 0) {
        for (let s = 0; s < h.items.length; s++) {
          const u = h.items[s];
          const inst = this.skuFactory.create(u.sku);
          const [ox, oz] = SLOT_OFFSETS[s];
          inst.root.position.set(ox, 0.077, oz);
          root.add(inst.root);
          items.push(inst);
        }
        root.visible = true;
      } else {
        root.visible = false;
      }

      this.handGroup.add(root);
      this.handVisuals.push({
        index: i,
        homePos: home,
        root,
        trayMesh,
        items,
        slideT: animateEntry ? 0 : 1,
        wiggleT: 1,
      });
    }
  }

  /** Plays choreographed 3D animations for a committed MoveResult, returning exact timing milestones! */
  playMoveResult(
    res: MoveResult,
    nextSnap: GameSnapshot,
  ): { maxFlightEnd: number; maxPackEnd: number; hasAnims: boolean } {
    this.previewLayer.clear();
    this.previewLayer.setSelectedHandPos(null);
    this.dragIndex = -1;
    this.selectedHandIndex = -1;
    this.dragHoverCell = null;
    this.refreshCoasterMaterials(null);

    if (res.action === 'reroll') {
      if (this.audioHooks.onToolReroll) this.audioHooks.onToolReroll();
      else this.audioHooks.onPick?.();
      this.rebuildHandVisuals(nextSnap, true);
      return { maxFlightEnd: 0, maxPackEnd: 0, hasAnims: false };
    }

    if (res.action === 'smash' || res.action === 'clearCol') {
      let hasClear = false;
      for (const e of res.emptiedPlates) {
        const p = this.cellWorldPos(e.row, e.col);
        this.vfx.starBurst(p, '#ff9ebb', 1);
        const cv = this.cells[e.row]?.[e.col];
        if (cv?.trayMesh) {
          hasClear = true;
          this.trayClears.push({
            mesh: cv.trayMesh,
            startPos: cv.trayMesh.position.clone(),
            delay: 0,
            dur: 0.24,
            t: 0,
            started: false,
            style: 'empty',
          });
        }
        // Hide items on smashed cell cleanly right into the burst
        for (const [uid, live] of this.liveItems) {
          if (live.row === e.row && live.col === e.col) {
            live.inst.root.visible = false;
            this.liveItems.delete(uid);
          }
        }
      }
      for (const b of res.unwrappedBoxes) {
        const p = this.cellWorldPos(b.row, b.col);
        this.vfx.starBurst(p, '#ff8fab', 2);
      }
      for (const u of res.unlockedCharges) {
        const p = this.cellWorldPos(u.row, u.col);
        this.vfx.starBurst(p, '#8be4d6', 2);
      }
      this.trauma = Math.min(1, this.trauma + 0.30);
      if (res.action === 'smash') {
        if (this.audioHooks.onToolSmash) this.audioHooks.onToolSmash();
        else this.audioHooks.onBoxOpen?.();
      } else {
        if (this.audioHooks.onToolClearCol) this.audioHooks.onToolClearCol();
        else this.audioHooks.onBoxOpen?.();
      }
      if (res.emptiedPlates.length > 0 || res.unwrappedBoxes.length > 0 || res.unlockedCharges.length > 0) {
        this.cafeGuest.triggerCombo(res.action === 'clearCol' ? 3 : 2);
      }
      if (hasClear) {
        this.pendingSync = nextSnap;
        this.animating = true;
        this.animTimer = 0;
        return { maxFlightEnd: 0, maxPackEnd: 0.26, hasAnims: true };
      } else {
        this.syncSnapshot(nextSnap, false);
        return { maxFlightEnd: 0, maxPackEnd: 0, hasAnims: false };
      }
    }

    // Place tray action: commit the dragged tray items into the target cell visually, then animate transfers/packs!
    if (res.placedAt) {
      const { row, col, trayIndex } = res.placedAt;
      const cellVis = this.cells[row]?.[col];
      const hv = this.handVisuals[trayIndex];
      if (cellVis && hv) {
        hv.root.visible = false;
        if (!cellVis.trayMesh) {
          const tray = this.propFactory.createServingTray();
          tray.position.copy(cellVis.worldPos);
          this.boardGroup.add(tray);
          cellVis.trayMesh = tray;
        }
        // Silky elastic squash-and-stretch settle on the newly landed tray!
        this.trayBounces.push({ mesh: cellVis.trayMesh, t: 0 });
        // Subtle tactile neighbor wave ripple on orthogonal adjacent trays
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const ncv = this.cells[row + dr]?.[col + dc];
          if (ncv?.trayMesh) this.trayBounces.push({ mesh: ncv.trayMesh, t: 0.14 });
        }
        // Move the hand tray's SKU instances into liveItems at the placed cell
        const srcHandItems = hv.items;
        // Find matching uids from transfers or final grid
        // Snapshot the placed tray items cleanly by matching order
        const placedIds: Array<{ uid: number; sku: SkuId; inst: SkuMeshInstance; slot: number }> = [];
        for (let s = 0; s < srcHandItems.length; s++) {
          const inst = srcHandItems[s];
          hv.root.remove(inst.root);
          const worldStart = this.slotWorldPos(row, col, s);
          inst.root.position.copy(worldStart);
          inst.root.rotation.set(0, 0, 0);
          inst.root.scale.set(1, 1, 1);
          this.itemsGroup.add(inst.root);
          placedIds.push({ uid: -1000 - s, sku: inst.sku, inst, slot: s });
        }
        hv.items = [];

        // Reconcile newly placed item UIDs against nextSnap + transfers + packedPlates
        const knownUids = new Set(this.liveItems.keys());
        const newUids: Array<{ uid: number; sku: SkuId }> = [];
        const addIfNew = (uid: number, sku: SkuId) => {
          if (!knownUids.has(uid) && !newUids.some((x) => x.uid === uid)) {
            newUids.push({ uid, sku });
          }
        };
        for (const tr of res.transfers) addIfNew(tr.uid, tr.sku);
        for (const pk of res.packedPlates) {
          for (const uid of pk.itemUids) addIfNew(uid, pk.sku);
        }
        for (let rr = 0; rr < nextSnap.rows; rr++) {
          for (let cc = 0; cc < nextSnap.cols; cc++) {
            for (const u of nextSnap.grid[rr][cc].slots) {
              if (u) addIfNew(u.uid, u.sku);
            }
          }
        }
        newUids.sort((a, b) => a.uid - b.uid);

        for (let i = 0; i < placedIds.length; i++) {
          const matchIdx = newUids.findIndex((u) => u.sku === placedIds[i].sku);
          const assigned = matchIdx >= 0 ? newUids.splice(matchIdx, 1)[0] : { uid: placedIds[i].uid, sku: placedIds[i].sku };
          this.liveItems.set(assigned.uid, {
            uid: assigned.uid,
            sku: assigned.sku,
            inst: placedIds[i].inst,
            row,
            col,
            slot: placedIds[i].slot,
            bounceT: 0,
            sloshX: 0,
            sloshZ: 0,
            sloshVx: (Math.random() - 0.5) * 4.5,
            sloshVz: (Math.random() - 0.5) * 4.5,
          });
        }
      }
      this.audioHooks.onDrop?.();
      this.vfx.ring(this.cellWorldPos(row, col), '#f4c892');
    }

    // Schedule buttery staggered parabolic transfer flight arcs + split cocktail/dessert ASMR foley!
    let maxFlightEnd = 0;
    if (res.transfers.length > 0) {
      this.cafeGuest.triggerPerk();
      let cocktails = 0;
      let desserts = 0;
      for (const tr of res.transfers) {
        if (SKU_BY_ID[tr.sku].category !== 'cocktail') desserts++;
        else cocktails++;
      }
      if (cocktails > 0) this.audioHooks.onClink?.(cocktails);
      if (desserts > 0) this.audioHooks.onCakePop?.(desserts);
    }
    for (let i = 0; i < res.transfers.length; i++) {
      const tr = res.transfers[i];
      const live = this.liveItems.get(tr.uid);
      if (!live) continue;
      const from = live.inst.root.position.clone();
      const to = this.slotWorldPos(tr.toRow, tr.toCol, tr.toSlot);
      const delay = tr.wave * 0.105 + (i % 4) * 0.032;
      const dur = 0.30;
      maxFlightEnd = Math.max(maxFlightEnd, delay + dur);
      this.flights.push({
        uid: tr.uid, inst: live.inst, from, to, delay, dur, t: 0, done: false,
      });
      live.row = tr.toRow;
      live.col = tr.toCol;
      live.slot = tr.toSlot;
    }

    // Schedule smooth animated vanish for emptied donor trays (ZERO stiff frozen empty trays left behind!)
    const packedKeySet = new Set(res.packedPlates.map((p) => `${p.row},${p.col}`));
    let maxClearEnd = maxFlightEnd;
    for (const ep of res.emptiedPlates) {
      if (packedKeySet.has(`${ep.row},${ep.col}`)) continue;
      const cv = this.cells[ep.row]?.[ep.col];
      if (!cv?.trayMesh) continue;
      // Start vanishing right after the last item departs from this donor tray!
      let lastDepart = 0.04;
      for (let i = 0; i < res.transfers.length; i++) {
        const tr = res.transfers[i];
        if (tr.fromRow === ep.row && tr.fromCol === ep.col) {
          const d = tr.wave * 0.105 + (i % 4) * 0.032;
          lastDepart = Math.max(lastDepart, d + 0.08);
        }
      }
      this.trayClears.push({
        mesh: cv.trayMesh,
        startPos: cv.trayMesh.position.clone(),
        delay: lastDepart,
        dur: 0.28,
        t: 0,
        started: false,
        style: 'empty',
      });
      maxClearEnd = Math.max(maxClearEnd, lastDepart + 0.28);
    }

    // Schedule 6-pack box celebrations after transfers land
    let maxPackEnd = maxClearEnd;
    for (let i = 0; i < res.packedPlates.length; i++) {
      const pk = res.packedPlates[i];
      const items: PackAnim['items'] = [];
      for (const uid of pk.itemUids) {
        const live = this.liveItems.get(uid);
        if (live) {
          // Transfers have not run yet. Start gathering from the final tray slots.
          items.push({ inst: live.inst, origin: this.slotWorldPos(pk.row, pk.col, live.slot) });
          this.liveItems.delete(uid);
        }
      }
      const pos = this.cellWorldPos(pk.row, pk.col);
      const meta = SKU_BY_ID[pk.sku];
      const box = this.propFactory.createPackBox(meta.colorHex);
      box.root.position.copy(pos);
      box.root.scale.setScalar(0.01);
      box.root.visible = false;
      this.animGroup.add(box.root);

      const delay = maxFlightEnd + i * 0.09;
      // Smoothly pop, spin & shrink the ceramic tray beneath the gift box instead of harsh instant hide!
      const pcv = this.cells[pk.row]?.[pk.col];
      if (pcv?.trayMesh) {
        this.trayClears.push({
          mesh: pcv.trayMesh,
          startPos: pcv.trayMesh.position.clone(),
          delay: delay + 0.14,
          dur: 0.24,
          t: 0,
          started: false,
          style: 'pack',
        });
      }

      // Resolve exact 3D flight destination pointing right at the matching top HUD goal chip!
      let flyTo = new THREE.Vector3(0, 1.5, -this.boardD * 0.5 - 2.6);
      const chipPt = this.goalTargetResolver?.(pk.sku);
      if (chipPt) {
        const hitPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.45);
        this.setRayFromScreen(chipPt[0], chipPt[1]);
        const targetW = new THREE.Vector3();
        if (this.ray.ray.intersectPlane(hitPlane, targetW)) {
          flyTo = targetW;
        }
      }

      this.packAnims.push({
        row: pk.row,
        col: pk.col,
        sku: pk.sku,
        pos,
        items,
        box,
        t: 0,
        phase: 'hop',
        flyFrom: pos.clone().add(new THREE.Vector3(0, 0.12, 0)),
        flyTo,
        matchedQuota: pk.matchedQuota,
        delay,
        soundPlayed: false,
        latched: false,
      });
      maxPackEnd = Math.max(maxPackEnd, delay + 0.78);
    }

    // Schedule ribbon gift box unwraps cleanly synchronized with packs
    for (const ub of res.unwrappedBoxes) {
      this.unwrapAnims.push({
        row: ub.row,
        col: ub.col,
        newLayers: ub.newLayers,
        pos: this.cellWorldPos(ub.row, ub.col),
        opened: ub.opened,
        t: 0,
        delay: maxFlightEnd + 0.22,
        triggered: false,
      });
    }

    // Schedule cloche unlocks
    for (const uc of res.unlockedCharges) {
      const cv = this.cells[uc.row]?.[uc.col];
      if (cv?.cloche) {
        this.clocheLifts.push({
          cloche: cv.cloche,
          t: 0,
          delay: maxFlightEnd + 0.28,
          started: false,
        });
      }
    }

    // Update remaining cloche counts immediately
    for (let r = 0; r < nextSnap.rows; r++) {
      for (let c = 0; c < nextSnap.cols; c++) {
        const cell = nextSnap.grid[r][c];
        const vis = this.cells[r]?.[c];
        if (cell.kind === 'chargelock' && vis?.cloche) {
          vis.cloche.setRemaining(Math.max(0, cell.needPacks - nextSnap.totalPacks));
        }
      }
    }

    // Synchronize the café guest's happy elimination reaction right when 6-packs pop or ice coolers open!
    const openedCoolerCount = res.unwrappedBoxes.filter((b) => b.opened).length;
    if (res.packedPlates.length > 0 || openedCoolerCount > 0) {
      const reactKind: 'match' | 'combo' =
        res.comboLevel >= 2 || res.packedPlates.length >= 2 || openedCoolerCount > 0 ? 'combo' : 'match';
      const reactDelay = Math.max(0, maxFlightEnd + 0.08);
      if (reactDelay <= 0.02) {
        if (reactKind === 'combo') this.cafeGuest.triggerCombo(Math.max(2, res.comboLevel));
        else this.cafeGuest.triggerMatch();
      } else {
        this.pendingGuestReaction = {
          wait: reactDelay,
          kind: reactKind,
          comboLevel: Math.max(1, res.comboLevel),
        };
      }
    }

    if (maxPackEnd <= 0.02 && this.unwrapAnims.length === 0 && this.clocheLifts.length === 0) {
      // Pure placement with no swaps/packs: immediate snappy settle
      this.syncSnapshot(nextSnap, res.dealtNewHand, true);
      // The instant rebuild replaces the newly placed mesh and its queued landing pose.
      if (res.placedAt) {
        const { row, col } = res.placedAt;
        const tray = this.cells[row]?.[col]?.trayMesh;
        if (tray) this.trayBounces.push({ mesh: tray, t: 0 });
        for (const item of this.liveItems.values()) {
          if (item.row === row && item.col === col) item.bounceT = 0;
        }
      }
      return { maxFlightEnd: 0, maxPackEnd: 0, hasAnims: false };
    }

    this.pendingSync = nextSnap;
    this.animating = true;
    this.animTimer = 0;
    const unwrapDur = this.unwrapAnims.some((u) => u.opened) ? 0.96 : this.unwrapAnims.length > 0 ? 0.72 : 0;
    return {
      maxFlightEnd,
      maxPackEnd: Math.max(maxPackEnd, unwrapDur > 0 ? maxFlightEnd + unwrapDur : 0),
      hasAnims: true,
    };
  }

  // ── Pointer & Raycasting helpers ──

  private setRayFromScreen(sx: number, sy: number): void {
    this.ndc.set((sx / Math.max(1, this.viewW)) * 2 - 1, -(sy / Math.max(1, this.viewH)) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
  }

  screenToTable(sx: number, sy: number, out = new THREE.Vector3()): THREE.Vector3 | null {
    this.setRayFromScreen(sx, sy);
    return this.ray.ray.intersectPlane(this.tablePlane, out);
  }

  /** Projects a 3D world point to 2D screen coordinates (useful for tutorial hand & automated QA clicks). */
  worldToScreen(p: THREE.Vector3): [number, number] {
    const v = p.clone().project(this.camera);
    return [(v.x * 0.5 + 0.5) * this.viewW, (-v.y * 0.5 + 0.5) * this.viewH];
  }

  getHandTrayScreenPos(index: number): [number, number] | null {
    const hv = this.handVisuals[index];
    if (!hv || !hv.root.visible) return null;
    const center = hv.slideT < 1 ? hv.root.position : hv.homePos;
    return this.worldToScreen(center.clone().add(new THREE.Vector3(0, 0.25, 0)));
  }

  /** Screen Y of the hand dock's upper rim: dragging back below this line safely cancels placement. */
  getHandDockCancelScreenY(): number {
    return this.worldToScreen(new THREE.Vector3(0, 0.12, this.dockZ - 0.62))[1];
  }

  /** Current screen position of the actively dragged tray (for QA verification & feedback). */
  getDraggedTrayScreenPos(): [number, number] | null {
    if (this.dragIndex < 0) return null;
    const hv = this.handVisuals[this.dragIndex];
    if (!hv || !hv.root.visible) return null;
    return this.worldToScreen(hv.root.position.clone().add(new THREE.Vector3(0, 0.18, 0)));
  }

  getCellScreenPos(row: number, col: number): [number, number] | null {
    const cv = this.cells[row]?.[col];
    if (!cv) return null;
    return this.worldToScreen(cv.worldPos.clone().add(new THREE.Vector3(0, 0.1, 0)));
  }

  hitTestHandTray(sx: number, sy: number): number {
    const pt = this.screenToTable(sx, sy, this.scratchVec);
    if (!pt) return -1;
    let best = -1;
    let bestD = 1.06;
    for (const hv of this.handVisuals) {
      if (!hv.root.visible) continue;
      // Newly dealt trays may be visible long before their entrance tween ends on slow frames.
      const center = hv.slideT < 1 ? hv.root.position : hv.homePos;
      const d = Math.hypot(pt.x - center.x, pt.z - center.z);
      if (d < bestD) {
        bestD = d;
        best = hv.index;
      }
    }
    return best;
  }

  hitTestBoardCell(sx: number, sy: number, onlyEmpty = false, snap?: Readonly<GameSnapshot>): { row: number; col: number } | null {
    // When targeting occupied 3D cells (e.g. Smash Hammer / Clear Column on tall 3D coolers & drinks),
    // test projected 3D cell screen bounds FIRST so tapping the upper cooler lid or tall cocktail top ALWAYS hits that exact cell!
    if (!onlyEmpty) {
      let bestScreen: { row: number; col: number; dist: number; occupied: boolean } | null = null;
      for (let r = 0; r < this.cells.length; r++) {
        for (let c = 0; c < this.cells[r].length; c++) {
          const cv = this.cells[r][c];
          if (!cv) continue;
          const rc = this.cellScreenRect(r, c);
          if (!rc) continue;
          const kind = snap?.grid[r]?.[c]?.kind;
          const occupied = kind === 'giftbox' || kind === 'placed' || kind === 'chargelock';
          // Extend hitbox upward cleanly for tall 3D coolers/drinks so lid & garnish taps never slip into row r-1!
          const topPad = occupied ? rc[3] * 0.28 : 4;
          const x0 = rc[0] - 5;
          const x1 = rc[0] + rc[2] + 5;
          const y0 = rc[1] - topPad;
          const y1 = rc[1] + rc[3] + 5;
          if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) {
            const cx = rc[0] + rc[2] * 0.5;
            const cy = rc[1] + rc[3] * (occupied ? 0.38 : 0.5);
            const dist = Math.hypot(sx - cx, sy - cy);
            if (
              !bestScreen ||
              (occupied && !bestScreen.occupied) ||
              (occupied === bestScreen.occupied && dist < bestScreen.dist)
            ) {
              bestScreen = { row: r, col: c, dist, occupied };
            }
          }
        }
      }
      if (bestScreen) return { row: bestScreen.row, col: bestScreen.col };
    }

    const pt = this.screenToTable(sx, sy, this.scratchVec);
    if (!pt) return null;
    let best: { row: number; col: number } | null = null;
    let bestD = 0.86;
    for (let r = 0; r < this.cells.length; r++) {
      for (let c = 0; c < this.cells[r].length; c++) {
        const cv = this.cells[r][c];
        if (!cv) continue;
        if (onlyEmpty && snap && snap.grid[r][c].kind !== 'empty') continue;
        const dx = Math.abs(pt.x - cv.worldPos.x);
        const dz = Math.abs(pt.z - cv.worldPos.z);
        if (dx < 0.76 && dz < 0.68) {
          const d = Math.hypot(dx, dz);
          if (d < bestD) {
            bestD = d;
            best = { row: r, col: c };
          }
        }
      }
    }
    return best;
  }

  beginDrag(trayIndex: number, sx: number, sy: number, liftBiasZ = 0): void {
    const hv = this.handVisuals[trayIndex];
    if (!hv || !hv.root.visible) return;
    this.dragIndex = trayIndex;
    hv.slideT = 1; // Picking up a moving tray takes over its pose, including on cancellation.
    this.selectedHandIndex = -1;
    this.previewLayer.setSelectedHandPos(null);
    this.dragHoverCell = null;
    const pt = this.screenToTable(sx, sy, this.scratchVec);
    if (pt) {
      // Crisp 0.18 hover altitude keeps the lifted tray visually centered directly above its glowing target cell!
      this.dragTargetPos.set(pt.x, 0.18, pt.z + liftBiasZ);
      this.dragLastPos.copy(this.dragTargetPos);
      this.cafeGuest.setLookTarget(pt.x / Math.max(1.2, this.boardW * 0.5));
    }
    // Cheerful crisp tap-wiggle + springy lift impulse on pickup so tray & treats feel instantly alive!
    hv.wiggleT = 0;
    this.dragSloshX = 0;
    this.dragSloshZ = 0;
    this.dragSloshVx = 2.6;
    this.dragSloshVz = -1.95;
    this.audioHooks.onPick?.();
  }

  private applyHoverPreview(
    trayIdx: number,
    best: { row: number; col: number } | null,
    previewFn: (trayIdx: number, r: number, c: number) => PreviewResult,
  ): void {
    const changed =
      best?.row !== this.dragHoverCell?.row || best?.col !== this.dragHoverCell?.col;
    this.dragHoverCell = best;

    if (changed) {
      if (best) {
        const prev = previewFn(trayIdx, best.row, best.col);
        this.refreshCoasterMaterials(prev);
        const targetPos = this.cellWorldPos(best.row, best.col);
        if (prev.valid) {
          const links = prev.transfers.map((tr) => ({
            from: this.cellWorldPos(tr.fromRow, tr.fromCol),
            to: this.cellWorldPos(tr.toRow, tr.toCol),
          }));
          const packs = prev.willPack.map((p) => this.cellWorldPos(p.row, p.col));
          this.previewLayer.setPreview(targetPos, links, packs);
          this.audioHooks.onHoverCell?.(best.row, best.col, packs.length > 0);
        } else {
          this.previewLayer.clear();
        }
      } else {
        this.refreshCoasterMaterials(null);
        this.previewLayer.clear();
      }
    }
  }

  updateDrag(
    sx: number,
    sy: number,
    snap: Readonly<GameSnapshot>,
    previewFn: (trayIdx: number, r: number, c: number) => PreviewResult,
    liftBiasZ = 0,
  ): { row: number; col: number } | null {
    if (this.dragIndex < 0) return null;
    const pt = this.screenToTable(sx, sy, this.scratchVec);
    if (!pt) return this.dragHoverCell;

    const targetZ = pt.z + liftBiasZ;
    this.dragTargetPos.set(pt.x, 0.18, targetZ);
    this.cafeGuest.setLookTarget(pt.x / Math.max(1.2, this.boardW * 0.5));

    // Anti-misdrop snap with sticky hysteresis: keeps current target steady until cursor moves decisively closer to another cell
    let best: { row: number; col: number } | null = null;
    let bestD = 0.86;
    let prevDist = Infinity;
    if (this.dragHoverCell) {
      const pcv = this.cells[this.dragHoverCell.row]?.[this.dragHoverCell.col];
      if (pcv && snap.grid[this.dragHoverCell.row][this.dragHoverCell.col].kind === 'empty') {
        prevDist = Math.hypot(pt.x - pcv.worldPos.x, targetZ - pcv.worldPos.z);
        if (prevDist < 0.94) {
          best = this.dragHoverCell;
          bestD = prevDist - 0.14;
        }
      }
    }

    for (let r = 0; r < snap.rows; r++) {
      for (let c = 0; c < snap.cols; c++) {
        if (snap.grid[r][c].kind !== 'empty') continue;
        const cv = this.cells[r]?.[c];
        if (!cv) continue;
        const d = Math.hypot(pt.x - cv.worldPos.x, targetZ - cv.worldPos.z);
        if (d < bestD) {
          bestD = d;
          best = { row: r, col: c };
        }
      }
    }

    this.applyHoverPreview(this.dragIndex, best, previewFn);
    // Gentle silky magnetic pull (28%) toward snapped cell center so lock-in feels tactile & unmistakable!
    if (best) {
      const snapCv = this.cells[best.row]?.[best.col];
      if (snapCv) {
        this.dragTargetPos.x = THREE.MathUtils.lerp(pt.x, snapCv.worldPos.x, 0.28);
        this.dragTargetPos.z = THREE.MathUtils.lerp(targetZ, snapCv.worldPos.z, 0.28);
      }
    }
    return this.dragHoverCell;
  }

  /** Live desktop hover preview while a hand tray is selected in tap-to-place mode. */
  updateSelectHover(
    sx: number,
    sy: number,
    snap: Readonly<GameSnapshot>,
    previewFn: (trayIdx: number, r: number, c: number) => PreviewResult,
  ): void {
    if (this.selectedHandIndex < 0) return;
    const hit = this.hitTestBoardCell(sx, sy, true, snap);
    this.applyHoverPreview(this.selectedHandIndex, hit, previewFn);
  }

  /** Clears board hover snap while keeping the tray smoothly held (used in cancel-to-dock zone). */
  clearDragHover(sx?: number, sy?: number): void {
    if (sx !== undefined && sy !== undefined) {
      const pt = this.screenToTable(sx, sy, this.scratchVec);
      if (pt) this.dragTargetPos.set(pt.x, 0.18, pt.z);
    }
    if (this.dragHoverCell !== null) {
      this.dragHoverCell = null;
      this.previewLayer.clear();
      this.refreshCoasterMaterials(null);
    }
  }

  cancelDrag(): void {
    this.dragIndex = -1;
    this.dragHoverCell = null;
    this.cafeGuest.setLookTarget(null);
    this.previewLayer.clear();
    this.refreshCoasterMaterials(null);
  }

  updateToolHover(sx: number, sy: number): void {
    if (this.toolHighlightMode === 'none') return;
    const hit = this.hitTestBoardCell(sx, sy);
    this.hoveredCol = hit ? hit.col : -1;
    this.refreshCoasterMaterials(null);
  }

  private refreshCoasterMaterials(prev: PreviewResult | null): void {
    const packSet = new Set(prev?.willPack.map((p) => `${p.row},${p.col}`) ?? []);
    for (let r = 0; r < this.cells.length; r++) {
      for (let c = 0; c < this.cells[r].length; c++) {
        const cv = this.cells[r][c];
        if (!cv) continue;
        const isHover = this.dragHoverCell?.row === r && this.dragHoverCell?.col === c;
        const isPack = packSet.has(`${r},${c}`);
        const isColTool = this.toolHighlightMode === 'clearCol' && this.hoveredCol === c;
        if (isPack) {
          cv.coaster.base.material = this.mats.coasterPackGlow;
        } else if (isHover || isColTool) {
          cv.coaster.base.material = this.mats.coasterHover;
        } else {
          cv.coaster.base.material = this.mats.coasterBase;
        }
      }
    }
  }

  update(dt: number): void {
    const cdt = Math.min(0.05, Math.max(0.001, dt));
    this.clock += cdt;

    // Smooth transition between relaxed Live-3D Title showcase sway & locked gameplay camera (+ micro trauma shake)
    const targetTitle = this.titleMode ? 1 : 0;
    this.titleBlend += (targetTitle - this.titleBlend) * (1 - Math.exp(-5.5 * cdt));

    let camX = this.baseCamPos.x;
    let camY = this.baseCamPos.y;
    let camZ = this.baseCamPos.z;
    let tgtX = this.camTarget.x;
    let tgtY = this.camTarget.y;
    let tgtZ = this.camTarget.z;

    if (this.titleBlend > 0.002) {
      const tb = this.titleBlend * this.titleBlend * (3 - 2 * this.titleBlend);
      camX += Math.sin(this.clock * 0.42) * 0.52 * tb;
      camY += (0.28 + Math.cos(this.clock * 0.32) * 0.14) * tb;
      camZ -= 0.45 * tb;
      tgtZ -= 0.42 * tb;
    }

    if (this.trauma > 0.001) {
      this.trauma = Math.max(0, this.trauma - cdt * 2.4);
      const amp = this.trauma * this.trauma * 0.16;
      camX += Math.sin(this.clock * 48) * amp;
      camY += Math.cos(this.clock * 54) * amp * 0.6;
    }
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(tgtX, tgtY, tgtZ);

    // Update hand trays (entry slide, drag follow, liquid slosh, snap-back spring)
    for (const hv of this.handVisuals) {
      if (!hv.root.visible) continue;

      // Step crisp tap/pickup elastic wiggle envelope (0 -> 1 over ~0.42s)
      if (hv.wiggleT < 1) {
        hv.wiggleT = Math.min(1, hv.wiggleT + cdt * 2.45);
      }
      const wWave = hv.wiggleT < 1 ? Math.sin(hv.wiggleT * Math.PI * 3.0) * Math.exp(-hv.wiggleT * 4.6) : 0;
      const wPop = hv.wiggleT < 1 ? Math.sin(hv.wiggleT * Math.PI * 2.0) * Math.exp(-hv.wiggleT * 5.2) : 0;

      if (hv.index === this.dragIndex) {
        const prevX = hv.root.position.x;
        const prevZ = hv.root.position.z;
        const alpha = 1 - Math.exp(-24 * cdt);
        hv.root.position.lerp(this.dragTargetPos, alpha);
        // Subtle buoyant vertical lift pop when first picked up + gentle live hand float
        hv.root.position.y += Math.max(0, wPop) * 0.045 + Math.sin(this.clock * 4.4) * 0.010;
        const vx = (hv.root.position.x - prevX) / cdt;
        const vz = (hv.root.position.z - prevZ) / cdt;
        const speedMag = Math.min(8.0, Math.hypot(vx, vz));

        // Juicy damped spring inertia driven by drag motion -> silky playful follow-through wobble!
        this.dragSloshVx += (-vx * 0.36 - this.dragSloshX * 28 - this.dragSloshVx * 4.4) * cdt;
        this.dragSloshVz += (-vz * 0.36 - this.dragSloshZ * 28 - this.dragSloshVz * 4.4) * cdt;
        this.dragSloshX = THREE.MathUtils.clamp(this.dragSloshX + this.dragSloshVx * cdt, -0.82, 0.82);
        this.dragSloshZ = THREE.MathUtils.clamp(this.dragSloshZ + this.dragSloshVz * cdt, -0.82, 0.82);

        // Tactile carried-tray banking tilt + crisp pickup wiggle rock + live buoyant micro-sway!
        const liveRockZ = Math.sin(this.clock * 3.8 + hv.index) * 0.022;
        const liveRockX = Math.cos(this.clock * 3.2 + hv.index) * 0.018;
        const targetRotZ = THREE.MathUtils.clamp(-vx * 0.026 + this.dragSloshX * 0.16 + wWave * 0.13 + liveRockZ, -0.28, 0.28);
        const targetRotX = THREE.MathUtils.clamp(vz * 0.026 - this.dragSloshZ * 0.16 + wWave * 0.08 + liveRockX, -0.24, 0.24);
        hv.root.rotation.z = THREE.MathUtils.lerp(hv.root.rotation.z, targetRotZ, 1 - Math.exp(-20 * cdt));
        hv.root.rotation.x = THREE.MathUtils.lerp(hv.root.rotation.x, targetRotX, 1 - Math.exp(-20 * cdt));

        // Crisp tap-lift squash-stretch pop settling smoothly to 1.09× carried scale
        const scBase = THREE.MathUtils.lerp(hv.root.scale.x, 1.09, alpha);
        hv.root.scale.set(
          scBase * (1 + wPop * 0.075),
          scBase * (1 - wPop * 0.095),
          scBase * (1 + wPop * 0.075),
        );

        // Per-item lively inertia sway + pickup Q-bounce + jelly squash-stretch on desserts + liquid slosh!
        const wobbleEnergy = Math.min(
          0.18,
          Math.hypot(this.dragSloshVx, this.dragSloshVz) * 0.026 + speedMag * 0.009 + Math.abs(wWave) * 0.14 + 0.018,
        );
        for (let idx = 0; idx < hv.items.length; idx++) {
          const it = hv.items[idx];
          const ph = idx * 0.92;
          const swayX = THREE.MathUtils.clamp(
            this.dragSloshZ * 0.62 + wWave * 0.10 + Math.sin(this.clock * 8.5) * wobbleEnergy * 0.65,
            -0.38,
            0.38,
          );
          const swayZ = THREE.MathUtils.clamp(
            -this.dragSloshX * 0.68 + wWave * 0.09 + Math.cos(this.clock * 8.0) * wobbleEnergy * 0.65,
            -0.40,
            0.40,
          );
          it.root.rotation.set(swayX, 0, swayZ);

          if (it.isDessert) {
            const jiggle = Math.sin(this.clock * 14.0 + ph) * wobbleEnergy + wPop * 0.12;
            it.root.scale.set(1 + jiggle * 0.80, 1 - jiggle * 1.08, 1 + jiggle * 0.80);
          } else {
            const bob = Math.sin(this.clock * 10.5 + ph) * wobbleEnergy * 0.36 + wPop * 0.06;
            it.root.scale.set(1 + bob * 0.34, 1 - bob * 0.44, 1 + bob * 0.34);
          }
          if (it.liquidUniforms) {
            it.liquidUniforms.uTime.value = this.clock;
            it.liquidUniforms.uTilt.value.set(this.dragSloshX * 1.25 + wWave * 0.45, this.dragSloshZ * 1.25);
          }
        }
      } else {
        const isSelected = hv.index === this.selectedHandIndex;
        if (hv.slideT < 1) {
          hv.slideT = Math.min(1, hv.slideT + cdt * 5.2);
          const ease = 1 - Math.pow(1 - hv.slideT, 3);
          hv.root.position.x = THREE.MathUtils.lerp(hv.homePos.x + 2.2 + hv.index * 0.45, hv.homePos.x, ease);
          hv.root.position.y = hv.homePos.y + Math.sin(hv.slideT * Math.PI) * 0.12;
          hv.root.position.z = hv.homePos.z;
        } else {
          const alpha = 1 - Math.exp(-16 * cdt);
          if (isSelected) {
            this.scratchRestPos.set(
              hv.homePos.x,
              hv.homePos.y + 0.18 + Math.max(0, wPop) * 0.08 + Math.sin(this.clock * 4.5) * 0.022,
              hv.homePos.z - 0.06,
            );
          } else {
            this.scratchRestPos.set(hv.homePos.x, hv.homePos.y + Math.max(0, wPop) * 0.05, hv.homePos.z);
          }
          hv.root.position.lerp(this.scratchRestPos, alpha);
        }
        const dampRot = Math.exp(-12 * cdt);
        hv.root.rotation.x = hv.root.rotation.x * dampRot + wWave * 0.075;
        hv.root.rotation.z = hv.root.rotation.z * dampRot + wWave * 0.125;
        const targetSc = isSelected ? 1.08 : 1.0;
        const curSc = THREE.MathUtils.lerp(hv.root.scale.x, targetSc, 1 - Math.exp(-14 * cdt));
        hv.root.scale.set(
          curSc * (1 + wPop * 0.07),
          curSc * (1 - wPop * 0.09),
          curSc * (1 + wPop * 0.07),
        );

        const damp = Math.exp(-11 * cdt);
        for (let idx = 0; idx < hv.items.length; idx++) {
          const it = hv.items[idx];
          if (isSelected || hv.wiggleT < 1) {
            const idleAmp = isSelected ? 0.055 : 0;
            it.root.rotation.set(
              Math.sin(this.clock * 5.2) * idleAmp + wWave * 0.10,
              0,
              Math.cos(this.clock * 4.8) * idleAmp + wWave * 0.09,
            );
            const j = wPop * (it.isDessert ? 0.14 : 0.06);
            it.root.scale.set(1 + j, 1 - j * 1.2, 1 + j);
          } else {
            it.root.rotation.x *= damp;
            it.root.rotation.z *= damp;
            it.root.scale.lerp(new THREE.Vector3(1, 1, 1), 1 - damp);
          }
          if (it.liquidUniforms) {
            it.liquidUniforms.uTime.value = this.clock;
            it.liquidUniforms.uTilt.value.multiplyScalar(Math.exp(-6 * cdt));
            if (hv.wiggleT < 1) {
              it.liquidUniforms.uTilt.value.x += wWave * 0.35;
            }
          }
        }
      }
    }

    // Update live board items (liquid ambient sparkle, slosh damping, dessert Q-bounce)
    for (const live of this.liveItems.values()) {
      if (live.inst.liquidUniforms) {
        live.inst.liquidUniforms.uTime.value = this.clock;
        live.sloshVx += (-live.sloshX * 36 - live.sloshVx * 5.2) * cdt;
        live.sloshVz += (-live.sloshZ * 36 - live.sloshVz * 5.2) * cdt;
        live.sloshX += live.sloshVx * cdt;
        live.sloshZ += live.sloshVz * cdt;
        live.inst.liquidUniforms.uTilt.value.set(live.sloshX * 0.55, live.sloshZ * 0.55);
      }
      if (live.bounceT < 1) {
        live.bounceT = Math.min(1, live.bounceT + cdt * 3.4);
        const s = Math.sin(live.bounceT * Math.PI * 2.5) * Math.exp(-live.bounceT * 4.2);
        const amp = live.inst.isDessert ? 0.22 : 0.10;
        live.inst.root.scale.set(1 + s * amp, 1 - s * amp * 1.15, 1 + s * amp);
      } else if (this.nearCompleteKeys.has(`${live.row},${live.col}`)) {
        // Happy gentle anticipatory breath on pure 4/6 or 5/6 near-complete plates!
        const pulse = 1 + Math.sin(this.clock * 4.8 + live.slot * 0.55) * 0.032;
        live.inst.root.scale.set(pulse, 2 - pulse, pulse);
      } else {
        live.inst.root.scale.set(1, 1, 1);
      }
    }

    // Step choreographed animation queue
    if (this.animating) {
      this.animTimer += cdt;
      let anyActive = false;


      // 1. Short ballistic transfer. Limit bank on long throws so drinks stay upright.
      for (const fl of this.flights) {
        if (fl.done) continue;
        anyActive = true;
        if (this.animTimer < fl.delay) continue;
        fl.t = Math.min(1, (this.animTimer - fl.delay) / fl.dur);
        const e = fl.t * fl.t * (3 - 2 * fl.t);
        const arc = 4 * fl.t * (1 - fl.t);
        const root = fl.inst.root;
        root.position.lerpVectors(fl.from, fl.to, e);
        root.position.y += arc * 0.66;
        fl.inst.contact.visible = arc < 0.025;
        const dx = fl.to.x - fl.from.x;
        const dz = fl.to.z - fl.from.z;
        const bank = arc * 0.19 / Math.max(1, Math.hypot(dx, dz));
        root.rotation.set(dz * bank, 0, -dx * bank);
        const airScale = 1 + arc * (fl.inst.isDessert ? 0.10 : 0.035);
        const width = 1 / Math.sqrt(airScale);
        root.scale.set(width, airScale, width);
        if (fl.t >= 1) {
          fl.done = true;
          const live = this.liveItems.get(fl.uid);
          if (live) {
            live.bounceT = 0;
            live.sloshVx = dx * 4.2;
            live.sloshVz = dz * 4.2;
          }
        }
      }

      // 2. Sample every pose from elapsed time. No dependence on the previous frame.
      for (let pkIdx = 0; pkIdx < this.packAnims.length; pkIdx++) {
        const pk = this.packAnims[pkIdx];
        if (pk.t >= 1 && pk.phase === 'fly') continue;
        anyActive = true;
        const localT = this.animTimer - pk.delay;
        if (localT < 0) continue;
        if (!pk.soundPlayed) {
          pk.soundPlayed = true;
          this.audioHooks.onPack?.(pkIdx + 1, this.packAnims.length);
          this.vfx.ring(pk.pos, SKU_BY_ID[pk.sku].colorHex, 1.22);
        }

        if (pk.phase === 'hop') {
          // Compress as the last item lands. Each row follows into the open hamper.
          for (let i = 0; i < pk.items.length; i++) {
            const { inst, origin } = pk.items[i];
            const root = inst.root;
            const t = Math.max(0, localT - i * 0.007);
            const u = THREE.MathUtils.clamp((t - 0.04) / 0.18, 0, 1);
            root.visible = u < 1;
            if (!root.visible) continue;
            const gather = u * u * (3 - 2 * u);
            const lift = 4 * u * (1 - u);
            root.position.lerpVectors(origin, pk.pos, gather);
            root.position.y += 0.36 * lift + 0.25 * gather;
            inst.contact.visible = u === 0;
            const squeeze = Math.sin(Math.PI * Math.min(1, t / 0.09));
            const stretch = 1 + (0.09 * lift - 0.19 * squeeze) * (inst.isDessert ? 1 : 0.44);
            const size = 1 - THREE.MathUtils.smoothstep(u, 0.24, 1);
            const wide = size / Math.sqrt(stretch);
            root.scale.set(wide, size * stretch, wide);
            if (inst.liquidUniforms) {
              inst.liquidUniforms.uTime.value = this.clock;
              inst.liquidUniforms.uTilt.value.set((pk.pos.x - origin.x) * lift, (pk.pos.z - origin.z) * lift);
            }
          }
          if (localT >= 0.26) pk.phase = 'box';
        }

        // The box grows beneath the falling treats. Its base stays clear of the shrinking tray.
        if (localT <= 0.17) continue;
        const box = pk.box.root;
        box.visible = true;
        const lid = THREE.MathUtils.clamp((localT - 0.25) / 0.12, 0, 1);
        pk.box.setLidCloseProgress(lid * lid);
        if (!pk.latched && localT >= 0.35) {
          pk.latched = true;
          this.audioHooks.onLatch?.(pkIdx + 1, this.packAnims.length);
          const combo = Math.min(3, this.packAnims.length);
          this.vfx.starBurst(pk.pos, SKU_BY_ID[pk.sku].colorHex, combo);
          this.trauma = Math.max(this.trauma, combo >= 2 ? 0.23 : 0.16);
        }
        if (localT < 0.44) {
          const grow = THREE.MathUtils.smoothstep(localT, 0.17, 0.30);
          const spring = 1 + 0.065 * Math.sin(Math.PI * THREE.MathUtils.smoothstep(localT, 0.24, 0.35));
          const latch = Math.sin(Math.PI * THREE.MathUtils.smoothstep(localT, 0.34, 0.43));
          const wide = grow * spring * (1 + 0.054 * latch);
          box.scale.set(wide, grow * spring * (1 - 0.10 * latch), wide);
          box.position.y = pk.flyFrom.y - 0.055 * latch;
          continue;
        }

        pk.phase = 'fly';
        pk.t = Math.min(1, (localT - 0.44) / 0.34);
        const e = pk.t * pk.t * (3 - 2 * pk.t);
        const arc = 4 * pk.t * (1 - pk.t);
        if (pk.matchedQuota) {
          box.position.lerpVectors(pk.flyFrom, pk.flyTo, e);
          box.position.y += arc * 0.58;
        } else {
          box.position.copy(pk.flyFrom);
          box.position.y += 0.48 * e;
        }
        const side = pk.flyTo.x >= pk.flyFrom.x ? 1 : -1;
        box.rotation.set(-0.15 * arc, side * arc * 0.46, -side * arc * 0.14);
        const tuck = THREE.MathUtils.smoothstep(pk.t, 0.08, 1);
        box.scale.setScalar(1 - tuck * (pk.matchedQuota ? 0.90 : 0.999));
        if (pk.t >= 1) box.visible = false;
      }

      // 2.5. Smooth elastic pop-spin-vanish for emptied & packed ceramic trays (ZERO stiff frozen trays!)
      for (const tc of this.trayClears) {
        if (tc.t >= 1) continue;
        anyActive = true;
        if (this.animTimer < tc.delay) continue;
        if (!tc.started) {
          tc.started = true;
          // The clearing pose now owns the tray scale, including on a short donor flight.
          const bounce = this.trayBounces.findIndex(b => b.mesh === tc.mesh);
          if (bounce >= 0) this.trayBounces.splice(bounce, 1);
          if (tc.style === 'empty') {
            this.vfx.ring(tc.startPos, '#9ad8c6');
          }
        }
        tc.t = Math.min(1, (this.animTimer - tc.delay) / tc.dur);

        // Match pose and velocity at the anticipation-to-collapse boundary.
        const raise = THREE.MathUtils.smoothstep(tc.t, 0, 0.28);
        const tuck = THREE.MathUtils.smoothstep(tc.t, 0.28, 1);
        const disappear = Math.max(0.001, 1 - tuck);
        const width = (1 + 0.09 * raise) * disappear;
        tc.mesh.scale.set(width, (1 - 0.12 * raise) * disappear, width);
        tc.mesh.position.y = tc.startPos.y + raise * 0.06 + (tc.style === 'empty' ? tuck * 0.14 : -tuck * 0.04);
        tc.mesh.rotation.y = tuck * (tc.style === 'empty' ? 0.58 : 0.19);
        if (tc.t >= 1) {
          tc.mesh.visible = false;
        }
      }

      // 3. Articulated Beach Cooler multi-part rope-snap & rear-hinged lid-open choreography!
      for (const ub of this.unwrapAnims) {
        if (ub.triggered && ub.t >= 1) continue;
        anyActive = true;
        if (this.animTimer < ub.delay) continue;
        const cv = this.cells[ub.row]?.[ub.col];
        if (!ub.triggered) {
          ub.triggered = true;
          if (ub.opened) {
            this.audioHooks.onBoxOpen?.();
            this.vfx.starBurst(ub.pos, '#76e8d4', 2);
            this.vfx.burst(ub.pos, '#d9f8ff', 6, false);
          } else {
            this.audioHooks.onRibbon?.();
            this.vfx.burst(ub.pos, '#f2cc8f', 14, true);
          }
        }
        const dur = ub.opened ? 0.74 : 0.50;
        ub.t = Math.min(1, (this.animTimer - ub.delay) / dur);
        if (cv?.giftBox) {
          if (ub.opened) {
            cv.giftBox.animateOpen(ub.t);
          } else {
            // Whip off the exact layer being peeled (layer index = ub.newLayers, keeping lower layers intact!)
            cv.giftBox.animateUnwrapLayer(ub.newLayers, ub.t);
            if (ub.t >= 1) {
              cv.giftBox.setLayers(ub.newLayers);
            }
          }
        }
      }

      // 4. Frosted cloche unlock lifts
      for (const cl of this.clocheLifts) {
        if (cl.t >= 1) continue;
        anyActive = true;
        if (this.animTimer < cl.delay) continue;
        if (!cl.started) {
          cl.started = true;
          this.audioHooks.onUnlock?.();
          this.vfx.starBurst(cl.cloche.root.position, '#88e4c4', 2);
        }
        cl.t = Math.min(1, (this.animTimer - cl.delay) / 0.35);
        cl.cloche.dome.position.y = 0.066 + cl.t * 1.4;
        cl.cloche.root.scale.setScalar(Math.max(0.01, 1 - cl.t));
      }

      if (!anyActive && this.pendingSync) {
        const snap = this.pendingSync;
        this.pendingSync = null;
        this.animating = false;
        const freshHand = snap.hand.some((h) => !h.used) && this.handVisuals.every((hv) => !hv.root.visible);
        this.syncSnapshot(snap, freshHand, true);
      }
    }

    // Update elastic tray landing squash-and-stretch ripples
    for (let i = this.trayBounces.length - 1; i >= 0; i--) {
      const tb = this.trayBounces[i];
      tb.t += cdt * 3.6;
      if (tb.t >= 1) {
        tb.mesh.scale.set(1, 1, 1);
        this.trayBounces.splice(i, 1);
        continue;
      }
      const wave = Math.sin(tb.t * Math.PI * 2.5) * Math.exp(-tb.t * 4.5);
      tb.mesh.scale.set(1 + wave * 0.085, 1 - wave * 0.14, 1 + wave * 0.085);
    }

    // Silky continuous real-time Time-of-Day & Weather Cycle (real rising/setting Sun & Moon!)
    if (this.phaseGlideTarget !== null) {
      const diff = this.phaseGlideTarget - this.dayPhase;
      if (Math.abs(diff) < 0.006) {
        this.dayPhase = ((this.phaseGlideTarget % DAY_CYCLE_LEN) + DAY_CYCLE_LEN) % DAY_CYCLE_LEN;
        this.phaseGlideTarget = null;
      } else {
        // Cinematic bounded orbital speed (~0.92 phases/s max, silky smooth ease-out into target mood)
        const desiredStep = Math.sign(diff) * Math.min(Math.abs(diff), Math.max(0.28, Math.abs(diff) * 1.65) * cdt, 0.96 * cdt);
        this.dayPhase += desiredStep;
      }
    } else if (this.timeCycleSpeed > 0.001) {
      // Gentle continuous 6-mood island day (~216s full cycle at 1.0x speed!)
      this.dayPhase = (this.dayPhase + (cdt * this.timeCycleSpeed) / 36) % DAY_CYCLE_LEN;
    }
    sampleContinuousWeather(this.weatherState, this.dayPhase);
    this.studio.applyWeather(this.weatherState);
    this.vista.applyWeather(this.weatherState);
    this.beachLobby.applyWeather(this.weatherState);
    if (this.backdropStage === 'splash' || this.backdropStage === 'lobby') {
      this.beachLobby.update(cdt);
    }
    this.motes.setWeatherMix(
      this.weatherState.rainStrength,
      this.weatherState.petalStrength,
      this.weatherState.fireflyStrength,
    );

    // Gentle coastal-breeze micro-sway on idle beach cooler braided carry handles!
    if (!this.animating) {
      for (let r = 0; r < this.cells.length; r++) {
        for (let c = 0; c < this.cells[r].length; c++) {
          const cv = this.cells[r][c];
          if (cv?.giftBox) cv.giftBox.updateIdle(this.clock, r * 1.7 + c * 2.3);
        }
      }
    }

    this.mats.palmShade.set(this.boardW * 0.5, this.boardD * 0.5,
      Math.sin(this.clock * 0.83) * 0.065, Math.min(1, this.weatherState.sunStrength * 3));
    this.studio.update(this.clock);
    this.barRig?.update(cdt, this.musicPlaying);
    if (this.pendingGuestReaction) {
      this.pendingGuestReaction.wait -= cdt;
      if (this.pendingGuestReaction.wait <= 0) {
        const pr = this.pendingGuestReaction;
        this.pendingGuestReaction = null;
        if (pr.kind === 'combo') this.cafeGuest.triggerCombo(pr.comboLevel);
        else this.cafeGuest.triggerMatch();
      }
    }
    this.cafeGuest.update(cdt, this.musicPlaying);
    this.vista.update(cdt);
    this.vfx.update(cdt);
    this.previewLayer.update(cdt);
    this.motes.update(cdt);
  }

  private clearRunningAnims(): void {
    this.flights = [];
    this.packAnims = [];
    this.unwrapAnims = [];
    this.clocheLifts = [];
    this.trayClears = [];
    this.trayBounces = [];
    this.pendingSync = null;
    this.pendingGuestReaction = null;
    this.animating = false;
    this.clearGroup(this.animGroup);
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) g.remove(g.children[0]);
  }
}
