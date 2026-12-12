import * as THREE from 'three';
import { installCounterBatches } from '../src/present/models/counterBatches';

describe('counter batches', () => {
  it('respects hidden trays and returns to single meshes after a transfer', () => {
    const scene = new THREE.Scene();
    const group = new THREE.Group();
    scene.add(group);
    const prepare = installCounterBatches(scene, [group]);
    const camera = new THREE.PerspectiveCamera();
    const geo = new THREE.PlaneGeometry();
    const makeCup = (z: number, tilt: number) => {
      const material = new THREE.ShaderMaterial({
        transparent: true,
        uniforms: { uTime: { value: 3 }, uTilt: { value: new THREE.Vector2(tilt, -tilt) } },
      });
      const mesh = new THREE.Mesh(geo, material);
      mesh.userData = { counterBatch: true, drinkRecipe: 'violet_fizz' };
      mesh.position.z = z;
      mesh.castShadow = true;
      return mesh;
    };
    const near = makeCup(-1, .2), far = makeCup(-2, -.3);
    const hidden = new THREE.Group();
    hidden.add(makeCup(-4, .9));
    hidden.visible = false;
    group.add(near, far, hidden);
    group.position.x = 4;
    prepare(camera);
    const staged = scene.getObjectByName('counter_instances')!.children[0] as THREE.InstancedMesh;
    expect(staged.instanceColor).not.toBeNull();
    expect(staged.visible).toBe(false);
    expect(near.visible && far.visible).toBe(true);
    const start = () => Reflect.apply(scene.onBeforeRender, scene, [null, scene, camera]);
    const finish = () => Reflect.apply(scene.onAfterRender, scene, []);
    start();
    const batch = scene.getObjectByName('counter_instances')!.children[0] as THREE.InstancedMesh;
    expect(batch.count).toBe(2);
    expect(batch.castShadow).toBe(true);
    expect(batch.instanceMatrix.array[12]).toBe(4);
    expect(batch.instanceMatrix.array[14]).toBe(-2);
    expect(batch.instanceColor!.getX(0)).toBeCloseTo(-.3);
    expect(batch.instanceColor!.getX(1)).toBeCloseTo(.2);
    expect(near.visible).toBe(false);
    finish();
    expect(near.visible).toBe(true);
    expect(far.visible).toBe(true);
    group.remove(far);
    start();
    expect(near.visible).toBe(true);
    expect(batch.visible).toBe(false);
    finish();
  });
});
