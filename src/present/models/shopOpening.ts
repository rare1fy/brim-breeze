import * as T from 'three';
import { OPENING as cue } from '../../core/opening';
import { makeCanvas } from '../../platform/index';

const ease = T.MathUtils.smoothstep;
const mix = T.MathUtils.lerp;
const offshore = new T.Vector3(3.45, .26, 2.59);

// A single move from the guest's entrance to the invitation. Ease between
// marks so the reaction and the cake share a shot, even on a narrow screen.
const marks = [
  { t: 6.13, x: .63, y: 1.02, z: .13, width: 4.96, angle: .259, yaw: .444, shift: .066 },
  { t: 7.78, x: .26, y: 1.11, z: .13, width: 4.31, angle: .182, yaw: .041, shift: .066 },
  { t: cue.service+.52, x: .245, y: 1.07, z: .18, width: 4.23, angle: .294, yaw: .121, shift: .057 },
  { t: 10.39, x: .245, y: 1.19, z: .18, width: 3.95, angle: .228, yaw: .03, shift: .057 },
  { t: cue.invitation+.36, x: .178, y: 1.13, z: .21, width: 4.16, angle: .162, yaw: .049, shift: .074 },
  { t: cue.end, x: .178, y: 1.07, z: .21, width: 4.79, angle: .228, yaw: -.011, shift: .074 },
];

/** Track the prop or actor in counter space, so framing survives a change of beach position.
 * Angles are measured from the seaward camera, not the oblique face of the counter.
 * Stay on the same side of the owner's eyeline as the cat enters from the right. */
export function frameOpening(t: number, focus: T.Vector3, stand: T.Matrix4) {
  if (t < cue.arrival) {
    // Glide from the boat to the sign without a jump when the dialogue starts.
    const approach = ease(t, 0, cue.sign+.16);
    const settle = ease(t, 1.52, 2.92);
    const lift = ease(t, cue.sign, 4.52);
    focus.set(-.10 + lift*.12, .94 + .21*lift, .18).applyMatrix4(stand).lerp(offshore, 1-approach);
    return {
      width: 3.36 + 1.69*ease(t,0,1.75) - .87*settle - .29*lift,
      angle: .103 + .122*approach - .067*settle + .037*lift,
      yaw: -.12 + .18*approach + .17*settle - .106*lift,
      shift: .045 + .026*settle,
    };
  }
  let i = 1;
  while (i < marks.length-1 && t > marks[i].t) i++;
  const a = marks[i-1], b = marks[i], k = ease(t, a.t, b.t);
  focus.set(mix(a.x,b.x,k), mix(a.y,b.y,k), mix(a.z,b.z,k)).applyMatrix4(stand);
  return {
    width: mix(a.width,b.width,k), angle: mix(a.angle,b.angle,k),
    yaw: mix(a.yaw,b.yaw,k), shift: mix(a.shift,b.shift,k),
  };
}

/** Tiny light catches at contact points. A single pool is rewound by replay and seeking. */
export class OpeningGlints extends T.Group {
  private readonly stars: T.Sprite[] = [];

  constructor() {
    super();
    const canvas = makeCanvas(64, 64);
    const ctx = canvas.getContext('2d')!;
    ctx.translate(32, 32);
    ctx.fillStyle = '#fff9c3';
    ctx.shadowBlur = 7;
    ctx.shadowColor = '#ffc445';
    ctx.beginPath();
    ctx.moveTo(0, -30);
    for (let i = 0; i < 4; i++) {
      ctx.quadraticCurveTo(2, -2, 30, 0);
      ctx.rotate(Math.PI/2);
    }
    ctx.fill();
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    for (let i = 0; i < 10; i++) {
      const star = new T.Sprite(new T.SpriteMaterial({ map, depthWrite: false, toneMapped: false }));
      star.renderOrder = 12;
      this.stars.push(star);
      this.add(star);
    }
  }

  at(t: number) {
    const sign = t < cue.arrival;
    const age = t - (sign ? 4.16 : 10.4);
    this.visible = age >= 0 && age < 1.05;
    if (!this.visible) return;
    for (const [i, star] of this.stars.entries()) {
      const phase = (age - (i%4)*.054) / (.61 + .082*(i%3));
      star.visible = phase > 0 && phase < 1;
      if (!star.visible) continue;
      const radial = (sign ? .08 : .27) + (.16 + (i%3)*.066) * (1-(1-phase)**3);
      const a = i*2.4;
      star.position.set((sign ? .41 : .54) + Math.cos(a)*radial,
        (sign ? 1.025 : 1.61) + Math.sin(a)*radial + phase*.16, sign ? .55 : .24 + .057*(i%4));
      const pulse = Math.sin(Math.PI * phase);
      star.scale.setScalar((.066 + .034*(i%3))*pulse);
      star.material.opacity = Math.min(1, pulse*2);
      star.material.rotation = a*.15 + phase*.7;
    }
  }
}
