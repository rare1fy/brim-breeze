import * as THREE from 'three';

interface Batch {
  draw: THREE.InstancedMesh;
  sources: THREE.Mesh[];
}

/** Keep gameplay transforms on the originals. Only substitute meshes for the duration
 * of a render, after Three has updated world matrices, including the shadow pass. */
export function installCounterBatches(scene: THREE.Scene, sources: THREE.Group[]) {
  const cache = new Map<THREE.BufferGeometry, Map<THREE.Material | string, Batch>>();
  const active: Batch[] = [];
  const container = new THREE.Group();
  container.name = 'counter_instances';
  scene.add(container);

  function collect(node: THREE.Object3D) {
    if (!(node instanceof THREE.Mesh) || !node.userData.counterBatch) return;
    const material = node.material;
    if (Array.isArray(material)) return;
    // The liquid shader has one recipe per SKU, but each cup has its own tilt.
    const key = node.userData.drinkRecipe ?? material;
    let byMaterial = cache.get(node.geometry);
    if (!byMaterial) {
      byMaterial = new Map();
      cache.set(node.geometry, byMaterial);
    }
    let batch = byMaterial.get(key);
    if (!batch) {
      const draw = new THREE.InstancedMesh(node.geometry, material, 96);
      draw.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      draw.castShadow = node.castShadow;
      draw.receiveShadow = node.receiveShadow;
      draw.renderOrder = node.renderOrder;
      draw.frustumCulled = false;
      draw.visible = false;
      container.add(draw);
      batch = { draw, sources: [] };
      byMaterial.set(key, batch);
    }
    const { draw, sources } = batch;
    // Overflow and mismatched render states retain the normal single-mesh path.
    if (sources.length >= draw.instanceMatrix.count || draw.castShadow !== node.castShadow ||
        draw.receiveShadow !== node.receiveShadow || draw.renderOrder !== node.renderOrder) return;
    if (!sources.length) active.push(batch);
    sources.push(node);
  }

  const local = new THREE.Matrix4();
  const inverse = new THREE.Matrix4();
  const depthAxis = new THREE.Vector3();
  const depth = (o: THREE.Mesh) => {
    const m = o.matrixWorld.elements;
    return m[12] * depthAxis.x + m[13] * depthAxis.y + m[14] * depthAxis.z;
  };
  const backToFront = (a: THREE.Mesh, b: THREE.Mesh) => depth(a) - depth(b);
  const tilt = new THREE.Color();
  const begin = (camera: THREE.Camera) => {
    depthAxis.setFromMatrixColumn(camera.matrixWorld, 2);
    inverse.copy(container.matrixWorld).invert();
    for (const group of sources) group.traverseVisible(collect);
    for (const {draw, sources} of active) {
      if (sources.length < 2) continue;
      const material = draw.material as THREE.Material;
      if (material.transparent) sources.sort(backToFront);
      const liquid = material instanceof THREE.ShaderMaterial;
      if (liquid) material.uniforms.uTime.value = (sources[0].material as THREE.ShaderMaterial).uniforms.uTime.value;
      draw.visible = true;
      draw.count = sources.length;
      for (let i = 0; i < sources.length; i++) {
        const mesh = sources[i];
        draw.setMatrixAt(i, local.multiplyMatrices(inverse, mesh.matrixWorld));
        if (liquid) {
          const v = (mesh.material as THREE.ShaderMaterial).uniforms.uTilt.value;
          draw.setColorAt(i, tilt.setRGB(v.x, v.y, 0));
        }
        mesh.visible = false;
      }
      draw.instanceMatrix.needsUpdate = true;
      if (draw.instanceColor) draw.instanceColor.needsUpdate = true;
    }
  };
  const finish = () => {
    for (const {draw, sources} of active) {
      draw.visible = false;
      for (const mesh of sources) mesh.visible = true;
      sources.length = 0;
    }
    active.length = 0;
  };
  scene.onBeforeRender = (_renderer, _scene, camera) => begin(camera);
  scene.onAfterRender = finish;

  // WebGLRenderer.compile bypasses the render hooks. Create the same instance
  // and instanceColor variants before submitting the first shader programs.
  return (camera: THREE.Camera) => {
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    begin(camera);
    finish();
  };
}
