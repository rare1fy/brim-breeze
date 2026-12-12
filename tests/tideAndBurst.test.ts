import * as THREE from 'three';
import { TideTransition } from '../src/present/ui/tideTransition';
import { SalonVfx } from '../src/present/vfx';

describe('tide navigation', () => {
  it.each(['enter', 'retry', 'return'] as const)('covers both boards at the %s swap even after a missed frame', style => {
    const tide = new TideTransition();
    let swaps = 0;
    expect(tide.start(() => swaps++, style)).toBe(true);
    expect(tide.start(() => swaps++, 'retry')).toBe(false);
    tide.step(1);
    expect(tide.covered).toBe(true);
    expect(tide.progress).toBe(1);
    expect(swaps).toBe(0);
    tide.step(1);
    expect(tide.revealing).toBe(true);
    expect(tide.progress).toBe(0);
    expect(tide.start(() => swaps++, 'retry')).toBe(false);
    tide.step(1);
    expect(tide.active).toBe(false);
    expect(swaps).toBe(1);
  });

  it('keeps animating the covered tide without swapping or accepting another tap until ready', () => {
    const tide = new TideTransition();
    let swaps = 0;
    tide.start(() => swaps++, 'enter');
    tide.step(.3, false);
    const bubbles: number[] = [];
    const noop = () => {};
    const ctx = new Proxy({
      arc: (_x: number, y: number) => bubbles.push(y),
      createLinearGradient: () => ({ addColorStop: noop }),
    }, { get: (target, key) => Reflect.get(target, key) ?? noop }) as unknown as CanvasRenderingContext2D;
    tide.draw(ctx, 390, 844);
    const first = bubbles.splice(0);
    for (let i = 0; i < 45; i++) tide.step(1 / 60, false);
    tide.draw(ctx, 390, 844);
    expect(bubbles.length).toBeGreaterThan(0);
    expect(bubbles).not.toEqual(first);
    expect(tide.covered).toBe(true);
    expect(tide.markOpacity).toBe(1);
    expect(tide.start(() => swaps++, 'return')).toBe(false);
    expect(swaps).toBe(0);
    tide.step(.016, true);
    expect(tide.revealing).toBe(true);
    expect(swaps).toBe(1);
    tide.step(.5);
    expect(tide.markOpacity).toBe(0);
  });

  it('cancels an old destination when resetting the session', () => {
    const tide = new TideTransition();
    tide.start(() => { throw Error('stale navigation'); }, 'enter');
    tide.step(0.4);
    tide.reset();
    tide.step(0.4);
    expect(tide.active).toBe(false);
  });
});

describe('counter particle batches', () => {
  const center = new THREE.Vector3();
  it('keeps simultaneous multi-pack bursts in four reusable draws and releases every instance', () => {
    const vfx = new SalonVfx();
    const meshes = vfx.root.children.slice() as THREE.InstancedMesh[];
    for (let i = 0; i < 5; i++) {
      vfx.starBurst(center, '#ffd443', 3);
      vfx.burst(center, '#feccab', 6, false);
    }
    vfx.update(1 / 60);
    expect(meshes).toHaveLength(4);
    expect(meshes.every(m => m.visible && m.isInstancedMesh)).toBe(true);
    expect(meshes.reduce((s, m) => s + m.count, 0)).toBe(90);
    for (let i = 0; i < 100; i++) vfx.update(1 / 60);
    expect(meshes.every(m => !m.visible && m.count === 0)).toBe(true);
    vfx.starBurst(center, '#4dffb3');
    vfx.update(1 / 60);
    expect(meshes.every((m, i) => m === vfx.root.children[i])).toBe(true);
    expect(meshes.filter(m => m.visible)).toHaveLength(2);
    vfx.clear();
    expect(meshes.every(m => !m.visible && m.count === 0)).toBe(true);
  });
});
