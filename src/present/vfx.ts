// 3D Salon Cinema VFX:
// - Pastel petal / golden HDR sparkle burst particles (pooled, zero per-frame leaks)
// - Hover Chain Preview: HDR blooming aqua-cyan magnetic target frame, golden parabolic arcs & pack-ready halos!
// - 1-Draw-Call Ambient Golden-Hour Sunset Dust / Bokeh Motes drifting gently above the Miami bar!

import * as THREE from 'three';

// One persistent draw per shape. Per-instance opacity lets an earlier burst fade
// independently while the next box is still opening.
class BurstBatch {
  readonly mesh: THREE.InstancedMesh;
  private readonly opacity: THREE.InstancedBufferAttribute;
  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, capacity: number) {
    material.transparent = true;
    material.depthWrite = false;
    this.opacity = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
    this.opacity.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('burstOpacity', this.opacity);
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute float burstOpacity; varying float vBurstOpacity;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBurstOpacity = burstOpacity;');
      shader.fragmentShader = 'varying float vBurstOpacity;\n' +
        shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vBurstOpacity;');
    };
    const mesh = this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, new THREE.Color());
    mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
  }

  put(transform: THREE.Object3D, color: THREE.Color, opacity: number): void {
    const i = this.mesh.count;
    if (i >= this.opacity.count) return;
    transform.updateMatrix();
    this.mesh.setMatrixAt(i, transform.matrix);
    this.mesh.setColorAt(i, color);
    this.opacity.setX(i, opacity);
    this.mesh.count++;
  }

  commit(): void {
    const mesh = this.mesh;
    mesh.visible = mesh.count > 0;
    if (!mesh.visible) return;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
    this.opacity.needsUpdate = true;
  }
}

interface Particle {
  mesh: THREE.Object3D;
  batch: BurstBatch;
  color: THREE.Color;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
  gravity: number;
  bouncy: boolean;
  bounced: boolean;
}

/** Builds a plump beveled 3D 5-pointed Animal Crossing Star Fragment geometry! */
function createPlump3DStarGeo(outerR = 0.085, innerR = 0.042, depth = 0.026): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.012,
    bevelSegments: 1,
  });
  geo.center();
  return geo;
}

export class SalonVfx {
  readonly root = new THREE.Group();
  private readonly particles: Particle[] = [];
  private readonly stars = new BurstBatch(createPlump3DStarGeo(0.064, 0.031, 0.018),
    new THREE.MeshStandardMaterial({ emissive: 0x6f562b, roughness: 0.34, metalness: 0.04 }), 96);
  private readonly petals = new BurstBatch(new THREE.BoxGeometry(0.044, 0.010, 0.034), new THREE.MeshBasicMaterial(), 48);
  private readonly pearls = new BurstBatch(new THREE.SphereGeometry(0.024, 7, 5), new THREE.MeshBasicMaterial(), 48);
  private readonly ripples = new BurstBatch(new THREE.RingGeometry(0.395, 0.46, 36).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial(), 24);
  private readonly batches = [this.ripples, this.petals, this.pearls, this.stars];
  private readonly rings: Array<{ mesh: THREE.Object3D; color: THREE.Color; life: number; maxLife: number; targetScale: number }> = [];
  private readonly transforms: THREE.Object3D[] = [];

  constructor() {
    for (const batch of this.batches) this.root.add(batch.mesh);
  }

  private takeTransform(): THREE.Object3D {
    const mesh = this.transforms.pop() ?? new THREE.Object3D();
    mesh.rotation.set(0, 0, 0);
    mesh.scale.setScalar(1);
    return mesh;
  }

  /** Emits plump 3D tumbling butter-yellow & pastel stars + sugar pearls + confetti! */
  burst(pos: THREE.Vector3, hexColor: string, count = 16, sparkleGold = true): void {
    const colA = new THREE.Color(hexColor);
    const colStarGold = new THREE.Color(0xffe066);
    const colStarCream = new THREE.Color(0xfff4b8);
    const colMint = new THREE.Color(0x88e4c4);
    const colPink = new THREE.Color(0xffacc6);

    for (let i = 0; i < count; i++) {
      const isStar = sparkleGold && (i % 2 === 0 || i < 5);
      const isPearl = !isStar && i % 3 === 1;
      const col = isStar
        ? i % 4 === 0
          ? colStarGold
          : i % 4 === 2
            ? colStarCream
            : colA
        : isPearl
          ? i % 2 === 0
            ? colMint
            : colPink
          : colA;

      const mesh = this.takeTransform();
      mesh.position.copy(pos);
      mesh.position.y += 0.16 + Math.random() * 0.22;

      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = (isStar ? 1.35 : 1.1) + Math.random() * 2.0;
      const up = (isStar ? 2.9 : 2.3) + Math.random() * 2.4;
      const baseScale = isStar ? 0.62 + Math.random() * 0.42 : 0.60 + Math.random() * 0.50;
      mesh.scale.setScalar(0.01);
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      this.particles.push({
        batch: isStar ? this.stars : isPearl ? this.pearls : this.petals,
        color: col,
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * spd, up, Math.sin(ang) * spd),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 12,
          (Math.random() - 0.5) * 10,
        ),
        life: 0,
        maxLife: (isStar ? 0.82 : 0.58) + Math.random() * 0.36,
        baseScale,
        gravity: isStar ? 5.8 : 6.4,
        bouncy: isStar,
        bounced: false,
      });
    }
  }

  /** Grand 3D Star Celebration Fountain for full 6-packs, combo chains, gift-box pops & level wins! */
  starBurst(pos: THREE.Vector3, hexColor: string, combo = 1): void {
    const starCount = combo >= 3 ? 11 : combo === 2 ? 9 : 7;
    const palette = [
      new THREE.Color(0xffde4a), // ACNH plump butter-yellow star fragment
      new THREE.Color(0xfff199), // creamy starlight yellow
      new THREE.Color(hexColor), // matched dessert/cocktail signature pastel
      new THREE.Color(0x7ae2be), // pastel island mint star
      new THREE.Color(0xff9ec0), // sakura pink star
    ];

    for (let i = 0; i < starCount; i++) {
      const col = palette[i % palette.length];
      const mesh = this.takeTransform();
      const ang = (i / starCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.30;
      const ringR = 0.14 + Math.random() * 0.20;
      mesh.position.set(
        pos.x + Math.cos(ang) * ringR,
        pos.y + 0.22 + Math.random() * 0.16,
        pos.z + Math.sin(ang) * ringR,
      );
      const spd = 1.0 + Math.random() * (combo >= 2 ? 1.6 : 1.2);
      const up = 2.35 + Math.random() * (combo >= 2 ? 1.55 : 1.15);
      const baseScale = (combo >= 2 ? 0.82 : 0.72) + Math.random() * 0.42;
      mesh.scale.setScalar(0.01);
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      this.particles.push({
        batch: this.stars,
        color: col,
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * spd, up, Math.sin(ang) * spd),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 11,
          (Math.random() - 0.5) * 13,
          (Math.random() - 0.5) * 11,
        ),
        life: 0,
        maxLife: 0.60 + Math.random() * 0.25,
        baseScale,
        gravity: 9.2,
        bouncy: true,
        bounced: false,
      });
    }

    this.ring(pos, '#ffe68c', 1.42);
  }

  ring(pos: THREE.Vector3, hexColor = '#f5c26b', targetScale = 1.85): void {
    const mesh = this.takeTransform();
    mesh.position.set(pos.x, 0.035, pos.z);
    this.rings.push({ mesh, color: new THREE.Color(hexColor).multiplyScalar(1.32),
      life: 0, maxLife: 0.34, targetScale });
  }

  update(dt: number): void {
    if (!this.particles.length && !this.rings.length) return;
    for (const batch of this.batches) batch.mesh.count = 0;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.transforms.push(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      const t = p.life / p.maxLife;
      p.vel.y -= p.gravity * dt;
      p.vel.x *= Math.pow(0.42, dt);
      p.vel.z *= Math.pow(0.42, dt);
      p.mesh.position.addScaledVector(p.vel, dt);

      // Cute elastic tabletop bounce for popping 3D stars!
      if (p.bouncy && !p.bounced && p.mesh.position.y < 0.08 && p.vel.y < 0) {
        p.mesh.position.y = 0.08;
        p.vel.y = Math.abs(p.vel.y) * 0.44;
        p.vel.x *= 0.72;
        p.vel.z *= 0.72;
        p.bounced = true;
      }

      p.mesh.rotation.x += p.rotVel.x * dt;
      p.mesh.rotation.y += p.rotVel.y * dt;
      p.mesh.rotation.z += p.rotVel.z * dt;

      // Elastic pop-in overshoot (0..0.14) then graceful shrink-out (0.62..1.0)
      let scMul = 1.0;
      if (t < 0.14) {
        const u = t / 0.14;
        scMul = u * 1.24;
      } else if (t < 0.28) {
        const u = (t - 0.14) / 0.14;
        scMul = 1.24 - u * 0.24;
      } else if (t > 0.62) {
        const u = (t - 0.62) / 0.38;
        scMul = 1 - u * u;
      }
      p.mesh.scale.setScalar(Math.max(0.01, p.baseScale * scMul));
      p.batch.put(p.mesh, p.color, Math.min(1, (1 - t) / 0.32));
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.transforms.push(r.mesh);
        this.rings.splice(i, 1);
        continue;
      }
      const t = r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - t, 3);
      r.mesh.scale.setScalar(0.42 + ease * r.targetScale);
      this.ripples.put(r.mesh, r.color, (1 - t) ** 1.6 * 0.68);
    }
    for (const batch of this.batches) batch.commit();
  }

  clear(): void {
    for (const p of this.particles) this.transforms.push(p.mesh);
    for (const r of this.rings) this.transforms.push(r.mesh);
    for (const batch of this.batches) {
      batch.mesh.count = 0;
      batch.mesh.visible = false;
    }
    this.particles.length = 0;
    this.rings.length = 0;
  }
}

/**
 * 1-Draw-Call Floating Golden-Hour Sunset Bokeh Dust Motes:
 * Subtle warm glowing golden motes drifting lazily in the Miami sunset breeze above the bar counter!
 */
export class AmbientSunsetMotes {
  readonly points: THREE.Points;
  private readonly basePos: Float32Array;
  private readonly phases: Float32Array;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly mat: THREE.PointsMaterial;
  private clock = 0;
  private modeRain = 0;
  private modePetal = 0;
  private readonly rainTint = new THREE.Color(0xdaf6ff);
  private readonly petalTint = new THREE.Color(0xffb4cc);
  private readonly fireflyTint = new THREE.Color(0xffe97c);

  constructor(glowTex: THREE.Texture, count = 34) {
    const pos = new Float32Array(count * 3);
    this.basePos = new Float32Array(count * 3);
    this.phases = new Float32Array(count);

    let s = 31337;
    const rnd = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };

    for (let i = 0; i < count; i++) {
      const x = (rnd() - 0.5) * 6.4;
      const y = 0.45 + rnd() * 2.1;
      const z = -3.4 + rnd() * 5.8;
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      this.basePos[i * 3] = x;
      this.basePos[i * 3 + 1] = y;
      this.basePos[i * 3 + 2] = z;
      this.phases[i] = rnd() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(pos, 3);
    geo.setAttribute('position', this.posAttr);

    this.mat = new THREE.PointsMaterial({
      map: glowTex,
      color: new THREE.Color(1.0, 0.99, 0.92),
      size: 0.11,
      transparent: true,
      opacity: 0.24,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });

    this.points = new THREE.Points(geo, this.mat);
    this.points.renderOrder = 5;
  }

  setWeatherMix(rain: number, petal: number, firefly: number): void {
    this.modeRain = rain;
    this.modePetal = petal;
    this.mat.color.setHex(0xfffdf0).lerp(this.rainTint, rain).lerp(this.petalTint, petal).lerp(this.fireflyTint, firefly);
    this.mat.size = .11 - .01 * rain + .03 * petal + .05 * firefly;
    this.mat.opacity = .24 + .28 * rain + .42 * petal + .52 * firefly;
  }

  update(dt: number): void {
    this.clock += dt;
    const arr = this.posAttr.array as Float32Array;
    for (let i = 0; i < this.phases.length; i++) {
      const ph = this.phases[i];
      // Blend all three trajectories, avoiding a simultaneous jump of the entire layer.
      const j = i * 3, x = this.basePos[j], y = this.basePos[j + 1];
      const dust = 1 - this.modeRain - this.modePetal;
      const drop = (this.clock * 2.1 + ph * .5) % 2.5;
      const petalY = .5 + THREE.MathUtils.euclideanModulo(y - this.clock * .32 + 4, 2.2);
      arr[j] = (x + Math.sin(this.clock * .48 + ph) * .32) * dust
        + (x - drop * .22) * this.modeRain + (-3.2 + (this.clock * .55 + ph) % 6.4) * this.modePetal;
      arr[j + 1] = (y + Math.sin(this.clock * .72 + ph * 1.3) * .18) * dust
        + (2.6 - drop) * this.modeRain + petalY * this.modePetal;
      arr[j + 2] = this.basePos[j + 2] + Math.cos(this.clock * .40 + ph * .7) * .24 * dust
        + Math.sin(this.clock * 1.6 + ph) * .24 * this.modePetal;
    }
    this.posAttr.needsUpdate = true;
  }
}

/**
 * Real-time 3D Hover Chain Preview & HDR Glowing Magnetic Drop-Target Reticle:
 * - Luminous HDR aqua-cyan rounded target frame inside the snapped empty cell (triggers UnrealBloom glow!)
 * - Shimmering HDR golden curves between cells that will transfer items on drop
 * - Radiant HDR halos on cells that will complete a full 6-pack
 */
export class HoverPreviewLayer {
  readonly root = new THREE.Group();
  private readonly arcMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xffcd4d),
    transparent: true,
    opacity: 0.92,
    depthTest: false, // Keep the dashes legible over tall drinks on the lifted tray.
    depthWrite: false,
  });
  private readonly haloMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xffd25a),
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  private readonly targetRingMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x52d6b6),
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
  });
  private readonly targetFillMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x7be8cc),
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  private readonly haloGeo: THREE.BufferGeometry;
  private readonly routePhase = { value: 0 };
  private readonly targetFrameGeo: THREE.BufferGeometry;
  private readonly targetFillGeo: THREE.PlaneGeometry;
  private readonly targetGroup = new THREE.Group();
  private readonly selectHalo: THREE.Mesh;
  private readonly nodes: THREE.Mesh[] = [];
  private time = 0;

  constructor() {
    // Flow from donor to receiver. The gaps let the player read the food below.
    this.arcMat.onBeforeCompile = shader => {
      shader.uniforms.routePhase = this.routePhase;
      shader.vertexShader = 'varying float along;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\n along = uv.x;');
      shader.fragmentShader = 'varying float along; uniform float routePhase;\n' +
        shader.fragmentShader.replace('#include <opaque_fragment>', `
          float dotDist = abs(fract(along * 9. - routePhase) - .5);
          float edges = smoothstep(.075,.23,min(along,1.-along));
          float cap = 1. - smoothstep(.21,.31,dotDist);
          diffuseColor.a *= cap * edges;
          outgoingLight = mix(vec3(1.,.44,.014),vec3(1.8,1.40,.48),1.-smoothstep(.10,.245,dotDist));
          #include <opaque_fragment>
        `);
    };

    const makeRounded = (w: number, d: number, r: number) => {
      const hw = w / 2;
      const hd = d / 2;
      const s = new THREE.Shape();
      s.moveTo(-hw + r, -hd);
      s.lineTo(hw - r, -hd);
      s.quadraticCurveTo(hw, -hd, hw, -hd + r);
      s.lineTo(hw, hd - r);
      s.quadraticCurveTo(hw, hd, hw - r, hd);
      s.lineTo(-hw + r, hd);
      s.quadraticCurveTo(-hw, hd, -hw, hd - r);
      s.lineTo(-hw, -hd + r);
      s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
      return s;
    };
    const pack = makeRounded(1.256, 1.01, .26);
    pack.holes.push(new THREE.Path(makeRounded(1.156, .91, .21).getPoints(8)));
    this.haloGeo = new THREE.ShapeGeometry(pack, 8).rotateX(-Math.PI / 2);
    const outer = makeRounded(1.22, 0.98, 0.16);
    const hole = new THREE.Path(makeRounded(1.08, 0.84, 0.11).getPoints(24));
    outer.holes.push(hole);
    this.targetFrameGeo = new THREE.ShapeGeometry(outer);
    this.targetFrameGeo.rotateX(-Math.PI / 2);

    this.targetFillGeo = new THREE.PlaneGeometry(1.08, 0.84);
    this.targetFillGeo.rotateX(-Math.PI / 2);

    const frameMesh = new THREE.Mesh(this.targetFrameGeo, this.targetRingMat);
    frameMesh.position.y = 0.032;
    frameMesh.renderOrder = 7;
    const fillMesh = new THREE.Mesh(this.targetFillGeo, this.targetFillMat);
    fillMesh.position.y = 0.026;
    fillMesh.renderOrder = 6;
    this.targetGroup.add(fillMesh, frameMesh);
    this.targetGroup.visible = false;
    this.root.add(this.targetGroup);

    this.selectHalo = new THREE.Mesh(this.targetFrameGeo, this.targetRingMat);
    this.selectHalo.scale.set(1.06, 1, 1.06);
    this.selectHalo.visible = false;
    this.selectHalo.renderOrder = 7;
    this.root.add(this.selectHalo);
  }

  setSelectedHandPos(pos: THREE.Vector3 | null): void {
    if (!pos) {
      this.selectHalo.visible = false;
      return;
    }
    this.selectHalo.position.set(pos.x, pos.y + 0.04, pos.z);
    this.selectHalo.visible = true;
  }

  clear(): void {
    this.targetGroup.visible = false;
    for (const m of this.nodes) {
      this.root.remove(m);
      if (m.geometry !== this.haloGeo) m.geometry.dispose();
    }
    this.nodes.length = 0;
  }

  setPreview(
    targetPos: THREE.Vector3 | null,
    links: Array<{ from: THREE.Vector3; to: THREE.Vector3 }>,
    packPositions: THREE.Vector3[],
  ): void {
    this.clear();

    if (targetPos) {
      this.targetGroup.position.set(targetPos.x, 0, targetPos.z);
      this.targetGroup.visible = true;
    }

    const seen = new Set<string>();
    for (const lnk of links) {
      const k = `${lnk.from.x.toFixed(2)},${lnk.from.z.toFixed(2)}->${lnk.to.x.toFixed(2)},${lnk.to.z.toFixed(2)}`;
      if (seen.has(k)) continue;
      seen.add(k);

      const dx = lnk.to.x - lnk.from.x;
      const dz = lnk.to.z - lnk.from.z;
      const span = Math.hypot(dx, dz);
      if (!span) continue; // Slot compaction within one tray has no route.

      // Height alone projects along a column. Bow the handle across the board
      // chord, keeping the same arch when the flow reverses. A quadratic's
      // midpoint gets half the offset, capped here for multi-cell cascades.
      const direction = Math.sign(dx || dz);
      const bend = direction * Math.min(dx ? 0.30 : 0.28, 0.44 / span);
      const start = lnk.from.clone().setY(0.44);
      const end = lnk.to.clone().setY(0.44);
      const control = start.clone().lerp(end, 0.5);
      control.x += dz * bend;
      control.z -= dx * bend;
      if (dx) control.y += 0.20;
      const curve = new THREE.QuadraticBezierCurve3(start, control, end);
      const geo = new THREE.TubeGeometry(curve, 14, 0.032, 6, false);
      const mesh = new THREE.Mesh(geo, this.arcMat);
      mesh.renderOrder = 8;
      this.root.add(mesh);
      this.nodes.push(mesh);
    }

    for (const p of packPositions) {
      const halo = new THREE.Mesh(this.haloGeo, this.haloMat);
      halo.position.set(p.x, 0.108, p.z);
      halo.userData.isHalo = true;
      halo.renderOrder = 9;
      this.root.add(halo);
      this.nodes.push(halo);
    }
  }

  update(dt: number): void {
    this.time += dt;
    const pulse = 1 + Math.sin(this.time * 6) * 0.018;
    this.routePhase.value = (this.time * 3.6) % 1;
    this.arcMat.opacity = 0.91 + Math.sin(this.time * 6) * 0.08;
    this.targetRingMat.opacity = 0.82 + Math.sin(this.time * 6.5) * 0.16;
    this.targetFillMat.opacity = 0.22 + Math.sin(this.time * 6.5) * 0.08;
    if (this.selectHalo.visible) {
      const sp = 1.05 + Math.sin(this.time * 6.0) * 0.03;
      this.selectHalo.scale.set(sp, 1, sp);
    }
    for (const m of this.nodes) {
      if (m.userData.isHalo) m.scale.setScalar(pulse);
    }
  }
}
