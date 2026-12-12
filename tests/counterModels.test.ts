import * as THREE from 'three';
import { vi } from 'vitest';
import { buildCounterRelief } from '../src/present/models/acnhSculpt';
import { CoolerModelBank } from '../src/present/models/coolerBox3d';
import type { SalonMaterialBank } from '../src/present/look/materials';

vi.mock('../src/present/models/acnhSculpt', async (load) => ({
  ...await load<typeof import('../src/present/models/acnhSculpt')>(),
  getHempRopeTextures: () => ({ map: null, normalMap: null }),
}));

describe('counter models', () => {
  it('closes the rolled rim with outward winding and continuous surface attributes', () => {
    const geo = buildCounterRelief(1.2, .96, .22, [
      [.07, 0, .6, 0], [0, .07, .9, .9], [.02, .11, 1, 1], [.06, .077, 1, 0],
    ]);
    const { position, uv, normal, finish } = geo.attributes;
    for (const attr of [position, uv, normal, finish]) {
      expect(attr.count).toBe(position.count);
      expect(attr.array.every(Number.isFinite)).toBe(true);
    }
    const edges = new Set<string>();
    const index = geo.index!;
    for (let i = 0; i < index.count; i += 3) {
      const ids = [0, 1, 2].map(k => index.getX(i + k));
      const [a, b, c] = ids.map(j => new THREE.Vector3().fromBufferAttribute(position, j));
      const n = b.sub(a).cross(c.sub(a));
      const average = new THREE.Vector3();
      for (let j = 0; j < 3; j++) {
        const from = ids[j], to = ids[(j + 1) % 3];
        average.add(new THREE.Vector3().fromBufferAttribute(normal, from));
        if (!edges.delete(to + '/' + from)) edges.add(from + '/' + to);
      }
      expect(n.dot(average)).toBeGreaterThan(0);
    }
    expect(edges.size).toBe(0);
  });

  it('switches from the closed cooler to its hinged parts only when the lid opens', () => {
    const mats = { matteDessert: new THREE.MeshStandardMaterial(), ice: new THREE.MeshPhysicalMaterial() };
    const cooler = new CoolerModelBank(mats as SalonMaterialBank).createCoolerBox(2);
    const visibleMeshes = () => {
      const visible = new Set<THREE.Object3D>();
      cooler.root.traverseVisible(o => { if (o instanceof THREE.Mesh) visible.add(o); });
      return visible;
    };
    const closed = visibleMeshes();
    expect(cooler.lidPivot.visible).toBe(false);
    cooler.animateUnwrapLayer(1, .45);
    expect(cooler.lidPivot.visible).toBe(false);
    cooler.setLayers(1);
    const idle = visibleMeshes();
    cooler.animateOpen(.6);
    expect(cooler.lidPivot.visible && cooler.interiorIce.visible).toBe(true);
    expect(cooler.lidPivot.rotation.x).toBeLessThan(-1);
    const open = visibleMeshes();
    expect([...idle].some(mesh => !open.has(mesh))).toBe(true);
    cooler.resetAnimPose();
    cooler.setLayers(2);
    expect(cooler.interiorIce.visible).toBe(false);
    const reset = visibleMeshes();
    expect(reset.size).toBe(closed.size);
    expect([...closed].every(m => reset.has(m))).toBe(true);
  });
});
