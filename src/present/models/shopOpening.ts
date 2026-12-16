import * as T from 'three';
import { OPENING as cue } from '../../core/opening';
import { makeCanvas } from '../../platform/index';

const ease = T.MathUtils.smoothstep;

/** Track the prop or actor in counter space, so framing survives a change of beach position.
 * Angles are measured from the seaward camera, not the oblique face of the counter.
 * Stay on the same side of the owner's eyeline as the cat enters from the right. */
export function frameOpening(t: number, focus: T.Vector3, stand: T.Matrix4) {
  if (t < cue.sign) {
    // Skim the surf beside the boat, crane up and let the shore slide into frame.
    const along = ease(t, -.2, cue.sign + .12);
    const rise = ease(t, 0, 1.97);
    focus.set(2.89 - 2.86 * along, .26 + .88 * rise, 2.59 - 2.45 * along);
    return { width: 2.35 + 2.04*rise, angle: .103 + .122*rise, yaw: -.12 + .18*along, shift: .045 };
  }
  if (t < cue.arrival) {
    // Cut on the wooden knock. Follow the free end of the sign up to the knot.
    const lift = ease(t, cue.sign, 4.18);
    const look = ease(t, 3.97, 4.97);
    focus.set(-.25 + lift*.27, .79 + .19*lift + look*.32, .46 - look*.32).applyMatrix4(stand);
    return { width: 2.12 - lift*.24 + look*.65, angle: .119 + look*.047, yaw: .235 - .166*lift, shift: .084 };
  }
  if (t < cue.service) {
    // Pick up the footsteps on the wet sand. Let the guest walk into the two-shot.
    const enter = ease(t, cue.arrival, 7.52);
    const hop = Math.sin(Math.PI * ease(t, 7.48, 8.35));
    focus.set(1.60 - enter*1.34, .78 + enter*.32 + hop*.052, -.66 + enter*1.34).applyMatrix4(stand);
    return { width: 2.45 + .66*enter, angle: .22 - enter*.084, yaw: .422*(1-enter), shift: .066 };
  }
  if (t < cue.invitation) {
    // Follow the plate, then hold while the strawberry settles.
    const rise = ease(t, 8.76, 9.72);
    const lean = ease(t, 9.2, 10.39);
    focus.set(.164 + .118*lean, 1.3 + rise*.186, .17).applyMatrix4(stand);
    return { width: 2.47 - lean*1.31, angle: .131 + lean*.335, yaw: -.03 + .15*lean, shift: .025 };
  }
  const release = ease(t, cue.invitation, cue.end);
  focus.set(.224, 1.21 - release*.10, .45).applyMatrix4(stand);
  return { width: 2.76 + .57*release, angle: .158 + release*.047, yaw: .05 - .074*release, shift: .088 };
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
      star.position.set((sign ? .41 : .287) + Math.cos(a)*radial,
        (sign ? 1.025 : 1.65) + Math.sin(a)*radial + phase*.16, sign ? .55 : .24 + .057*(i%4));
      const pulse = Math.sin(Math.PI * phase);
      star.scale.setScalar((.066 + .034*(i%3))*pulse);
      star.material.opacity = Math.min(1, pulse*2);
      star.material.rotation = a*.15 + phase*.7;
    }
  }
}
