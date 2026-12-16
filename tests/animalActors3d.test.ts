// @ts-expect-error Node built-in available in Vitest node test environment
import zlib from 'node:zlib';
import { ANIMAL_MODELS, CAFE_GUEST_IDS, type AnimalModelId } from '../src/assets/animalModelsData';
import { CafeGuestActor, createRiggedAnimal, decodePackedAnimalGeometry } from '../src/present/models/animalActors3d';
import { decodeBase64, inflateRaw } from '../src/present/models/tinyInflate';

describe('Packed 3D Skinned Animal Assets & tinyInflate', () => {
  const ALL_IDS: AnimalModelId[] = ['crab', 'shiba', 'fox', 'cat', 'puppy', 'bunny', 'bear', 'red_panda'];

  it('excludes Shiba from in-game café guest rotation (6 non-Shiba guests)', () => {
    expect(CAFE_GUEST_IDS).toEqual(['fox', 'cat', 'puppy', 'bunny', 'bear', 'red_panda']);
    expect(Object.keys(ANIMAL_MODELS).sort()).toEqual([...ALL_IDS].sort());
  });

  it('welcomes the red panda on every sixth visit with an articulated tail and smiling eyes', () => {
    const actor = new CafeGuestActor();
    expect(actor.setGuestForLevel(6)).toBe('red_panda');
    expect(actor.setGuestForLevel(7)).toBe('fox');
    expect(actor.setGuestForLevel(12)).toBe('red_panda');
    const { bones } = createRiggedAnimal('red_panda');
    expect(bones.get('TailTip')?.bone.parent?.name).toBe('TailCurl');
    for (const name of ['Eye_L', 'Eye_R']) expect(bones.get(name)?.bone.parent?.name).toBe('Head');
  });

  it('inflateRaw matches Node zlib.inflateRawSync bit-for-bit on every packed animal', () => {
    for (const id of ALL_IDS) {
      const compressed = decodeBase64(ANIMAL_MODELS[id].geo);
      const expected = zlib.inflateRawSync(compressed);
      const actual = inflateRaw(compressed);
      expect(actual.length).toBe(expected.length);
      for (let i = 0; i < expected.length; i++) {
        if (actual[i] !== expected[i]) {
          throw new Error(`Mismatch at byte ${i} for ${id}: got ${actual[i]}, expected ${expected[i]}`);
        }
      }
    }
  });

  it('decodes valid skinned geometry, unit normals, normalized weights, and bindable skeletons', () => {
    for (const id of ALL_IDS) {
      const asset = ANIMAL_MODELS[id];
      const geo = decodePackedAnimalGeometry(asset);
      const pos = geo.attributes.position;
      const nrm = geo.attributes.normal;
      const wgt = geo.attributes.skinWeight;
      const idx = geo.index!;

      expect(pos.count).toBe(asset.vc);
      expect(idx.count).toBe(asset.tc * 3);

      for (let i = 0; i < pos.count; i += 29) {
        const len = Math.hypot(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
        expect(len).toBeGreaterThan(0.98);
        expect(len).toBeLessThan(1.02);
        const wSum = wgt.getX(i) + wgt.getY(i) + wgt.getZ(i) + wgt.getW(i);
        expect(wSum).toBeCloseTo(1.0, 4);
      }

      const inst = createRiggedAnimal(id);
      expect(inst.skeleton.bones.length).toBe(asset.bones.length);
      expect(inst.bones.has('Root')).toBe(true);
      if (id === 'crab') {
        expect(inst.bones.has('ClawArm_L')).toBe(true);
        expect(inst.bones.has('Leg_R3')).toBe(true);
      } else {
        expect(inst.bones.has('Head')).toBe(true);
        expect(inst.bones.has('UpperArm_L')).toBe(true);
        expect(inst.bones.has('UpperArm_R')).toBe(true);
      }
      inst.rotWorld(id === 'crab' ? 'ClawArm_L' : 'UpperArm_L', 0.2, 0.1, 1.1);
      inst.root.updateMatrixWorld(true);
      expect(Number.isFinite(inst.mesh.matrixWorld.elements[0])).toBe(true);
    }
  });
});
