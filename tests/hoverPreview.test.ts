import * as THREE from 'three';
import { fitSalonCamera } from '../src/present/look/studio';
import { CELL_STEP_X, CELL_STEP_Z, DOCK_OFFSET_Z } from '../src/present/models/boardProps';
import { HoverPreviewLayer } from '../src/present/vfx';

describe('hover transfer hints', () => {
  it.each([[390, 844], [1280, 720]])('keeps both rows and columns visibly bowed at %d×%d', (w, h) => {
    const camera = new THREE.PerspectiveCamera();
    const depth = 3 * CELL_STEP_Z;
    fitSalonCamera(camera, 3 * CELL_STEP_X, depth, depth / 2 + DOCK_OFFSET_Z, w, h);
    const project = (point: THREE.Vector3) => {
      const { x, y } = point.project(camera);
      return new THREE.Vector2(x * w / 2, y * h / 2);
    };
    const hints = new HoverPreviewLayer();
    const from = new THREE.Vector3();
    for (const to of [
      new THREE.Vector3(CELL_STEP_X, 0, 0),
      new THREE.Vector3(0, 0, -CELL_STEP_Z),
    ]) {
      hints.setPreview(from, [{ from, to }, { from, to }, { from, to: from }], []);
      const routes = hints.root.children.filter((m): m is THREE.Mesh<THREE.TubeGeometry> =>
        m instanceof THREE.Mesh && m.geometry instanceof THREE.TubeGeometry);
      expect(routes).toHaveLength(1);
      const path = routes[0].geometry.parameters.path;
      expect(path.getPoint(0)).toEqual(from.clone().setY(0.44));
      expect(path.getPoint(1)).toEqual(to.clone().setY(0.44));
      const start = project(path.getPoint(0));
      const chord = project(path.getPoint(1)).sub(start);
      const midpoint = project(path.getPoint(0.5)).sub(start);
      const bow = Math.abs(chord.cross(midpoint)) / chord.lengthSq();
      expect(bow).toBeGreaterThan(0.10);
      expect(bow).toBeLessThan(0.23);
    }
    hints.clear();
  });
});
