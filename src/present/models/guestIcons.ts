import * as THREE from 'three';
import { makeCanvas } from '../../platform/index';
import { REGULARS } from '../../core/regulars';
import type { SalonMaterialBank } from '../look/materials';
import { guestPortrait, type GuestAnimalId } from './animalActors3d';
import { buildGuestKeepsake } from './guestKeepsakes';

export interface GuestIcons {
  portraits: Partial<Record<GuestAnimalId, HTMLCanvasElement>>;
  gifts: Partial<Record<GuestAnimalId, HTMLCanvasElement>>;
}

/** Only rendered on the first visit to the guest book, after the animal textures load. */
export class GuestArt implements GuestIcons {
  readonly portraits: GuestIcons['portraits'] = {};
  readonly gifts: GuestIcons['gifts'] = {};
  private readonly models = REGULARS.map(id => ({ id, mesh: guestPortrait(id) }));
  private done = false;

  prepare(renderer: THREE.WebGLRenderer, mats: SalonMaterialBank): boolean {
    if (this.done) return false;
    const ready = this.models.filter(({ id, mesh }) => !this.portraits[id] && mesh.material.map?.image);
    if (!ready.length && this.gifts.red_panda) return false;

    const size = 144;
    const stage = new THREE.Scene();
    const key = new THREE.DirectionalLight(0xfff6e8, 1.9);
    key.position.set(-2, 3, 4);
    stage.add(key, new THREE.HemisphereLight(0xfffbf8, 0xffdfc6, 1.54));
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 8);
    const target = new THREE.WebGLRenderTarget(size, size, { samples: 4, colorSpace: THREE.SRGBColorSpace });
    const previous = renderer.getRenderTarget();
    const color = renderer.getClearColor(new THREE.Color());
    const alpha = renderer.getClearAlpha();
    const pixels = new Uint8Array(size * size * 4);
    renderer.setClearColor(0, 0);

    const capture = (mesh: THREE.Mesh, y: number, width: number, lift: number) => {
      camera.zoom = 2 / width;
      camera.position.set(0, y + lift, 2);
      camera.lookAt(0, y, 0);
      camera.updateProjectionMatrix();
      stage.add(mesh);
      // Reading back a resolved image changes the framebuffer. Rebind the MSAA target for each pose.
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(stage, camera);
      renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
      stage.remove(mesh);
      const canvas = makeCanvas(size, size);
      const ctx = canvas.getContext('2d')!;
      const out = ctx.createImageData(size, size);
      const stride = size * 4;
      for (let row = 0; row < size; row++) {
        out.data.set(pixels.subarray(row * stride, (row + 1) * stride), (size - row - 1) * stride);
      }
      ctx.putImageData(out, 0, 0);
      return canvas;
    };

    try {
      for (const { id, mesh } of ready) {
        this.portraits[id] = capture(mesh, id === 'bunny' ? .625 : .66, .82, .08);
      }
      this.done = this.models.every(({ id }) => this.portraits[id]);
      for (const id of REGULARS) {
        if (this.gifts[id]) continue;
        const geo = buildGuestKeepsake(id);
        const mesh = new THREE.Mesh(geo, mats.matteDessert);
        mesh.rotation.y = -.18;
        geo.computeBoundingBox();
        const height = geo.boundingBox!.max.y;
        this.gifts[id] = capture(mesh, height * .48, Math.max(height, .35) * 1.17, .75);
        geo.dispose();
      }
    } finally {
      renderer.setRenderTarget(previous);
      renderer.setClearColor(color, alpha);
      target.dispose();
    }
    return true;
  }
}
