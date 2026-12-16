import * as T from 'three';
import { vi } from 'vitest';
import { OPENING } from '../src/core/opening';
import { FACILITIES, type ShopView } from '../src/core/shop';
import { SeasideShop } from '../src/present/models/seasideShop';
import { Craft } from '../src/present/models/shopCraft';
import { frameOpening } from '../src/present/models/shopOpening';
import { projectSeaLight } from '../src/present/models/shopCoast';
import type { SkuModelFactory } from '../src/present/models/skus3d';

// Skip canvas textures in Node. Keep the actual counter, rigs, animation and camera track.
vi.mock('../src/present/models/shopCraft', async load => ({
  ...await load<typeof import('../src/present/models/shopCraft')>(),
  shopFinishes: () => Object.fromEntries(['wood', 'weave', 'clay', 'glass', 'rope', 'shadow', 'bulb', 'glow']
    .map(k => [k, new T.MeshStandardMaterial()])),
}));

// Craft merges the counter, cabinets and shelves. Capture their oriented volumes
// first so the test follows the real layout, including the deeper roofed shop.
function furnish(shop: SeasideShop, view: ShopView) {
  const plank = Craft.prototype.plank;
  const calls: { id: Craft['id']; args: Parameters<typeof plank> }[] = [];
  const spy = vi.spyOn(Craft.prototype, 'plank').mockImplementation(function (this: Craft, ...args) {
    calls.push({ id: this.id, args });
    plank.apply(this, args);
  });
  try {
    shop.sync(view);
  } finally {
    spy.mockRestore();
  }
  const boards = calls.map(({ id, args: [at, width, depth, thickness, , rot] }) => {
    const center = new T.Vector3(...at);
    const rotation = new T.Quaternion().setFromEuler(new T.Euler(...(rot ?? [0, 0, 0])));
    const half = new T.Vector3(width, thickness, depth).multiplyScalar(.5).subScalar(.005); // bevels
    const bounds = new T.Box3(half.clone().negate(), half.clone()).applyMatrix4(
      new T.Matrix4().makeRotationFromQuaternion(rotation).setPosition(center),
    );
    return { id, center, inverse: rotation.invert(), half, bounds };
  });
  expect(boards.filter(b => b.id === 'counter' && b.center.y > .9).length).toBeGreaterThanOrEqual(3);
  if (view.built.shelf != null && view.focus !== 'guest') {
    expect(boards.filter(b => b.id === 'shelf').length).toBeGreaterThanOrEqual(2);
  }
  return boards;
}

function actor(shop: SeasideShop, id: string) {
  const root = shop.root.getObjectByName('animal_' + id)!;
  const mesh = root.getObjectByProperty('isSkinnedMesh', true) as T.SkinnedMesh;
  (mesh.material as T.MeshStandardMaterial).map!.image = { width: 1, height: 1 };
  return { id, mesh, root };
}

function checkClearance(shop: SeasideShop, mesh: T.SkinnedMesh, boards: ReturnType<typeof furnish>, label: string) {
  const vertex = new T.Vector3(), local = new T.Vector3();
  const toShop = shop.root.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
  for (let v = 0; v < mesh.geometry.attributes.position.count; v++) {
    mesh.getVertexPosition(v, vertex).applyMatrix4(toShop);
    for (const { id, center, inverse, half, bounds } of boards) {
      if (!bounds.containsPoint(vertex)) continue;
      local.copy(vertex).sub(center).applyQuaternion(inverse);
      if (Math.abs(local.x) < half.x && Math.abs(local.y) < half.y && Math.abs(local.z) < half.z) {
        throw new Error(`${label}: vertex ${v} inside ${id} board at ${center.toArray()}`);
      }
    }
  }
}

function cameraAt(t: number, stand: T.Matrix4) {
  const focus = new T.Vector3();
  const { width, angle, yaw, shift } = frameOpening(t, focus, stand);
  // Same vertical FOV and lens shift as the portrait lobby camera.
  const camera = new T.PerspectiveCamera(49, 390 / 844, .1, 80);
  const distance = width / (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
  camera.position.setFromSphericalCoords(distance, Math.PI / 2 - angle, yaw).add(focus);
  const sway = Math.min(width * .006, .023);
  camera.position.x += Math.sin(t * .42) * sway;
  camera.position.y += Math.cos(t * .36) * sway * .5;
  camera.lookAt(focus);
  camera.projectionMatrix.elements[9] = -shift;
  camera.updateMatrixWorld();
  return camera;
}

it('keeps the sun and moon on their sea bearings through pans, pitch changes and lens shifts', () => {
  const stand = new T.Matrix4().makeRotationY(.51).setPosition(-.38, .118, 0);
  const disc = new T.Vector2();
  for (const t of [0, .8, 1.5, 2.42, 5.1, 6.13, 7.78, 9.1, 11.36, 13]) {
    const camera = cameraAt(t, stand);
    // Project distant points along the incident rays independently of the shader.
    const project = (x: number, y: number) => new T.Vector3(x, y, -1)
      .multiplyScalar(1000).add(camera.position).project(camera);
    const horizon = project(0, 0).y;
    for (const ray of [new T.Vector2(-.102, .167), new T.Vector2(.088, .06), new T.Vector2(.02, 0)]) {
      projectSeaLight(camera, ray, disc);
      const expected = project(ray.x, ray.y);
      expect(disc.x).toBeCloseTo(expected.x * camera.aspect * .5, 8);
      expect(disc.y).toBeCloseTo((expected.y - horizon) * .5, 8);
      // Translating the eye along the beach must not drag the distant light with it.
      camera.position.x += 1.7;
      camera.updateMatrixWorld();
      projectSeaLight(camera, ray, disc);
      expect(disc.x).toBeCloseTo(expected.x * camera.aspect * .5, 8);
      expect(disc.y).toBeCloseTo((expected.y - horizon) * .5, 8);
    }
  }
});

describe('shopkeeper at the counter', () => {
  // Test the bare stall and all five lobby previews. A guest handoff moves
  // the owner sideways, and the post-build celebration changes the arm pose.
  const layouts: [number, number, ShopView['focus'], boolean][] = [
    [1, 0, 'lobby', false], [1, 1, 'lobby', false], [2, 24, 'lobby', false],
    [3, 45, 'lobby', false], [4, 67, 'lobby', false], [5, 97, 'lobby', false],
    [1, 1, 'guest', false], [2, 24, 'guest', false], [3, 45, 'guest', false],
    [1, 4, 'build', false], [2, 24, 'lobby', true], [5, 97, 'lobby', true],
  ];
  it.each(layouts)('clears the boards in tier %i after %i wins (%s, party %s)', (tier, wins, focus, party) => {
    const factory: Pick<SkuModelFactory, 'create'> = {
      create: sku => ({ root: new T.Group(), sku, isDessert: true, contact: new T.Mesh() }),
    };
    const shop = new SeasideShop(factory as SkuModelFactory);
    try {
      const built = Object.fromEntries(FACILITIES.filter(f => f.level <= wins).map(f => [f.id, 0]));
      const boards = furnish(shop, {
        focus, party, tier, built, selected: 'counter', intro: 0, guest: 'cat', dish: 'berry_cake',
        visitors: [], dishes: [], gifts: [], growth: 0, rank: 0,
      });
      const { root, mesh } = actor(shop, 'shiba');
      for (let frame = 0; frame < 45; frame++) {
        const t = frame / 10;
        shop.update(.1, t, 0);
        shop.root.updateMatrixWorld(true);
        mesh.skeleton.update();
        expect(root.visible).toBe(true);
        checkClearance(shop, mesh, boards, 'owner at ' + t);
      }
    } finally {
      shop.dispose();
    }
  });
});

describe('first-day counter animation', () => {
  const view: ShopView = {
    focus: 'intro', intro: 0, tier: 1, selected: 'umbrella', built: {}, guest: 'cat', dish: 'berry_cake',
    visitors: [], dishes: [], gifts: [], growth: 0, rank: 0, party: false,
  };
  const cake = new T.Group();
  const factory: Pick<SkuModelFactory, 'create'> = {
    create: sku => ({ root: cake, sku, isDessert: true, contact: new T.Mesh() }),
  };
  const shop = new SeasideShop(factory as SkuModelFactory);
  shop.root.position.set(-.38, .118, 0);
  shop.root.rotation.y = .51;
  const boards = furnish(shop, view);
  const frame = new T.Box3(new T.Vector3(-1, -1, -1), new T.Vector3(1, 1, 1));
  const actors = ['shiba', 'cat'].map(id => actor(shop, id));
  afterAll(() => shop.dispose());

  function pose(t: number) {
    view.intro = t;
    shop.update(0, t, 0);
    shop.root.updateMatrixWorld(true);
    for (const { mesh } of actors) mesh.skeleton.update();
  }

  it('keeps skinned vertices clear of the boards and splayed legs', () => {
    // Ensure the captured planks include the slanted legs.
    expect(boards.filter(b => Math.abs(b.inverse.z) > .5 && b.half.x > .5).length).toBeGreaterThanOrEqual(4);
    for (let i = 0; i <= OPENING.end * 10; i++) {
      pose(i / 10);
      for (const { id, mesh, root } of actors) {
        if (id === 'cat' && view.intro < OPENING.arrival) continue;
        expect(root.visible, id + ' at ' + view.intro).toBe(true);
        checkClearance(shop, mesh, boards, id + ' at ' + view.intro);
      }
    }
  });

  it('keeps both faces in the portrait frame through the order, cake and invitation', () => {
    for (let i = OPENING.arrival * 10; i <= OPENING.end * 10; i++) {
      pose(i / 10);
      const camera = cameraAt(view.intro, shop.root.matrix);
      const heads = actors.map(({ id, mesh, root }) => {
        expect(root.visible, id + ' at ' + view.intro).toBe(true);
        const box = new T.Box3(), vertex = new T.Vector3();
        const { skinIndex } = mesh.geometry.attributes;
        for (let v = 0; v < skinIndex.count; v++) {
          if (!/^(Head|Ear)/.test(mesh.skeleton.bones[skinIndex.getX(v)].name)) continue;
          box.expandByPoint(mesh.getVertexPosition(v, vertex).applyMatrix4(mesh.matrixWorld).project(camera));
        }
        expect(box.isEmpty(), id).toBe(false);
        expect(frame.containsBox(box), id + ' clipped at ' + view.intro).toBe(true);
        return box;
      });
      const [owner, guest] = heads;
      // The silhouette edges can overlap, but neither may cover the other face's center.
      expect(owner.getCenter(new T.Vector3()).x, 'owner at ' + view.intro).toBeLessThan(guest.min.x);
      expect(guest.getCenter(new T.Vector3()).x, 'guest at ' + view.intro).toBeGreaterThan(owner.max.x);
      if (view.intro >= 9.8) {
        expect(cake.parent?.visible).toBe(true);
        expect(frame.containsPoint(cake.getWorldPosition(new T.Vector3()).project(camera)), 'cake at ' + view.intro).toBe(true);
      }
    }
  });
});
