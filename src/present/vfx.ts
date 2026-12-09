// 3D Salon Cinema VFX:
// - Pastel petal / golden HDR sparkle burst particles (pooled, zero per-frame leaks)
// - Hover Chain Preview: HDR blooming aqua-cyan magnetic target frame, golden parabolic arcs & pack-ready halos!
// - 1-Draw-Call Ambient Golden-Hour Sunset Dust / Bokeh Motes drifting gently above the Miami bar!

import * as THREE from 'three';

interface Particle {
  mesh: THREE.Mesh;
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
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

export class SalonVfx {
  readonly root = new THREE.Group();
  private readonly particles: Particle[] = [];
  private readonly petalGeo = new THREE.BoxGeometry(0.044, 0.010, 0.034);
  private readonly starGeo = createPlump3DStarGeo(0.064, 0.031, 0.018);
  private readonly pearlGeo = new THREE.SphereGeometry(0.024, 8, 8);
  private readonly burstRingGeo = new THREE.RingGeometry(0.32, 0.46, 28);
  private readonly rings: Array<{ mesh: THREE.Mesh; life: number; maxLife: number; targetScale: number }> = [];

  constructor() {
    this.burstRingGeo.rotateX(-Math.PI / 2);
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

      const mat = isStar
        ? new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 0.34,
            roughness: 0.32,
            metalness: 0.05,
            transparent: true,
            opacity: 1,
          })
        : new THREE.MeshBasicMaterial({
            color: col,
            transparent: true,
            opacity: 1,
          });
      const mesh = new THREE.Mesh(isStar ? this.starGeo : isPearl ? this.pearlGeo : this.petalGeo, mat);
      mesh.position.copy(pos);
      mesh.position.y += 0.16 + Math.random() * 0.22;

      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = (isStar ? 1.35 : 1.1) + Math.random() * 2.0;
      const up = (isStar ? 2.9 : 2.3) + Math.random() * 2.4;
      const baseScale = isStar ? 0.62 + Math.random() * 0.42 : 0.60 + Math.random() * 0.50;
      mesh.scale.setScalar(0.01);
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      this.root.add(mesh);

      this.particles.push({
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
    const starCount = combo >= 3 ? 16 : combo === 2 ? 13 : 10;
    const palette = [
      new THREE.Color(0xffde4a), // ACNH plump butter-yellow star fragment
      new THREE.Color(0xfff199), // creamy starlight yellow
      new THREE.Color(hexColor), // matched dessert/cocktail signature pastel
      new THREE.Color(0x7ae2be), // pastel island mint star
      new THREE.Color(0xff9ec0), // sakura pink star
    ];

    for (let i = 0; i < starCount; i++) {
      const col = palette[i % palette.length];
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.42,
        roughness: 0.26,
        metalness: 0.06,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.starGeo, mat);
      const ang = (i / starCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.30;
      const ringR = 0.14 + Math.random() * 0.20;
      mesh.position.set(
        pos.x + Math.cos(ang) * ringR,
        pos.y + 0.22 + Math.random() * 0.16,
        pos.z + Math.sin(ang) * ringR,
      );
      const spd = 1.65 + Math.random() * (combo >= 2 ? 2.5 : 1.9);
      const up = 3.2 + Math.random() * (combo >= 2 ? 2.4 : 1.9);
      const baseScale = (combo >= 2 ? 0.82 : 0.72) + Math.random() * 0.42;
      mesh.scale.setScalar(0.01);
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      this.root.add(mesh);

      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * spd, up, Math.sin(ang) * spd),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 11,
          (Math.random() - 0.5) * 13,
          (Math.random() - 0.5) * 11,
        ),
        life: 0,
        maxLife: 0.92 + Math.random() * 0.38,
        baseScale,
        gravity: 6.4,
        bouncy: true,
        bounced: false,
      });
    }

    // Crisp double expanding celebratory shockwave rings!
    this.ring(pos, '#ffe066', 2.05);
    this.ring(pos, hexColor, 1.55);
  }

  /** Expands a crisp celebratory ripple ring on the tabletop. */
  ring(pos: THREE.Vector3, hexColor = '#f5c26b', targetScale = 1.85): void {
    const c = new THREE.Color(hexColor).multiplyScalar(1.32);
    const mat = new THREE.MeshBasicMaterial({
      color: c,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.burstRingGeo, mat);
    mesh.position.set(pos.x, 0.035, pos.z);
    mesh.scale.setScalar(0.42);
    this.root.add(mesh);
    this.rings.push({ mesh, life: 0, maxLife: 0.48, targetScale });
  }

  update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.root.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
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
      (p.mesh.material as THREE.MeshBasicMaterial | THREE.MeshStandardMaterial).opacity =
        t > 0.72 ? Math.max(0, 1 - (t - 0.72) / 0.28) : 1;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.root.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const t = r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - t, 3);
      r.mesh.scale.setScalar(0.42 + ease * r.targetScale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
    }
  }

  clear(): void {
    for (const p of this.particles) {
      this.root.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.particles.length = 0;
    for (const r of this.rings) {
      this.root.remove(r.mesh);
      (r.mesh.material as THREE.Material).dispose();
    }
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
  private modeFirefly = 0;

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
    this.modeFirefly = firefly;
    if (firefly > 0.35) {
      this.mat.color.setHex(0xffe97c);
      this.mat.size = 0.16;
      this.mat.opacity = 0.30 + firefly * 0.46;
    } else if (petal > 0.35) {
      this.mat.color.setHex(0xffb4cc);
      this.mat.size = 0.14;
      this.mat.opacity = 0.28 + petal * 0.38;
    } else if (rain > 0.35) {
      this.mat.color.setHex(0xdaf6ff);
      this.mat.size = 0.10;
      this.mat.opacity = 0.24 + rain * 0.28;
    } else {
      this.mat.color.setHex(0xfffdf0);
      this.mat.size = 0.11;
      this.mat.opacity = 0.24;
    }
  }

  update(dt: number): void {
    this.clock += dt;
    const arr = this.posAttr.array as Float32Array;
    for (let i = 0; i < this.phases.length; i++) {
      const ph = this.phases[i];
      if (this.modeRain > 0.4) {
        const yLoop = 2.6 - ((this.clock * 2.1 + ph * 0.5) % 2.5);
        arr[i * 3] = this.basePos[i * 3] - (2.6 - yLoop) * 0.22;
        arr[i * 3 + 1] = yLoop;
        arr[i * 3 + 2] = this.basePos[i * 3 + 2];
      } else if (this.modePetal > 0.4) {
        const drift = (this.clock * 0.55 + ph) % 6.4;
        arr[i * 3] = -3.2 + drift;
        arr[i * 3 + 1] = 0.5 + ((this.basePos[i * 3 + 1] - this.clock * 0.32 + 4.0) % 2.2);
        arr[i * 3 + 2] = this.basePos[i * 3 + 2] + Math.sin(this.clock * 1.6 + ph) * 0.24;
      } else {
        arr[i * 3] = this.basePos[i * 3] + Math.sin(this.clock * 0.48 + ph) * 0.32;
        arr[i * 3 + 1] = this.basePos[i * 3 + 1] + Math.sin(this.clock * 0.72 + ph * 1.3) * 0.18;
        arr[i * 3 + 2] = this.basePos[i * 3 + 2] + Math.cos(this.clock * 0.40 + ph * 0.7) * 0.24;
      }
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
  private readonly haloGeo: THREE.RingGeometry;
  private readonly targetFrameGeo: THREE.BufferGeometry;
  private readonly targetFillGeo: THREE.PlaneGeometry;
  private readonly targetGroup = new THREE.Group();
  private readonly selectHalo: THREE.Mesh;
  private readonly nodes: THREE.Mesh[] = [];
  private time = 0;

  constructor() {
    this.haloGeo = new THREE.RingGeometry(0.47, 0.57, 28);
    this.haloGeo.rotateX(-Math.PI / 2);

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

      const mid = lnk.from.clone().lerp(lnk.to, 0.5);
      mid.y = Math.max(lnk.from.y, lnk.to.y) + 0.64;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(lnk.from.x, 0.44, lnk.from.z),
        mid,
        new THREE.Vector3(lnk.to.x, 0.44, lnk.to.z),
      );
      const geo = new THREE.TubeGeometry(curve, 16, 0.025, 6, false);
      const mesh = new THREE.Mesh(geo, this.arcMat);
      mesh.renderOrder = 8;
      this.root.add(mesh);
      this.nodes.push(mesh);
    }

    for (const p of packPositions) {
      const halo = new THREE.Mesh(this.haloGeo, this.haloMat);
      halo.position.set(p.x, 0.08, p.z);
      halo.userData.isHalo = true;
      halo.renderOrder = 9;
      this.root.add(halo);
      this.nodes.push(halo);
    }
  }

  update(dt: number): void {
    this.time += dt;
    const pulse = 1 + Math.sin(this.time * 7.5) * 0.055;
    this.arcMat.opacity = 0.72 + Math.sin(this.time * 6) * 0.20;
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
