import * as THREE from 'three';
import maplibregl from 'maplibre-gl';
import { ranchFrame, localToLonLat } from './explore/geo.js';
import { placeTrees } from './explore/trees.js';

export const DEFAULT_TREE_COUNT = 3200;

function makeTreeMeshes(trees) {
  const foliageGeo = new THREE.ConeGeometry(3.2, 11, 6);
  foliageGeo.translate(0, 7.2, 0);
  const trunkGeo = new THREE.CylinderGeometry(0.45, 0.7, 3.4, 5);
  trunkGeo.translate(0, 1.7, 0);
  const foliageMat = new THREE.MeshLambertMaterial({ color: 0x2f6a3a });
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5a4030 });
  const foliage = new THREE.InstancedMesh(foliageGeo, foliageMat, Math.max(1, trees.length));
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, Math.max(1, trees.length));
  foliage.count = trees.length;
  trunks.count = trees.length;
  const dummy = new THREE.Object3D();
  trees.forEach((tree, i) => {
    dummy.position.set(tree.x, tree.y, tree.z);
    dummy.rotation.set(0, tree.yaw, 0);
    dummy.scale.setScalar(tree.scale);
    dummy.updateMatrix();
    foliage.setMatrixAt(i, dummy.matrix);
    trunks.setMatrixAt(i, dummy.matrix);
  });
  foliage.instanceMatrix.needsUpdate = true;
  trunks.instanceMatrix.needsUpdate = true;
  foliage.frustumCulled = false;
  trunks.frustumCulled = false;
  const group = new THREE.Group();
  group.add(trunks, foliage);
  return group;
}

export function createTreeLayer(map, { count = DEFAULT_TREE_COUNT, seed = 17 } = {}) {
  const frame = ranchFrame();
  const origin = maplibregl.MercatorCoordinate.fromLngLat([frame.originLon, frame.originLat], 0);
  const meterScale = origin.meterInMercatorCoordinateUnits();

  const layer = {
    id: 'ranch-trees',
    type: 'custom',
    renderingMode: '3d',
    map: null,
    renderer: null,
    scene: null,
    camera: null,
    treeCount: 0,
    placed: false,
    placedZoom: 0,
    trees: [],
    treeGroup: null,

    onAdd(mapInstance, gl) {
      this.map = mapInstance;
      this.camera = new THREE.Camera();
      this.scene = new THREE.Scene();
      this.scene.add(new THREE.AmbientLight(0xffffff, 0.72));
      const sun = new THREE.DirectionalLight(0xfff1d6, 0.9);
      sun.position.set(0.4, 1, 0.2);
      this.scene.add(sun);
      this.renderer = new THREE.WebGLRenderer({
        canvas: mapInstance.getCanvas(),
        context: gl,
        antialias: true,
      });
      this.renderer.autoClear = false;
    },

    place(force = false) {
      if (!this.scene) return this.treeCount;
      if (this.placed && !force) return this.treeCount;
      const originElev = map.queryTerrainElevation([frame.originLon, frame.originLat]);
      if (!Number.isFinite(originElev)) return 0;
      const sampleHeight = (x, z) => {
        const { lon, lat } = localToLonLat(x, z, frame);
        const elev = map.queryTerrainElevation([lon, lat]);
        return Number.isFinite(elev) ? elev : NaN;
      };
      const trees = placeTrees({
        seed,
        count,
        slopeLimitDeg: 28,
        sampleHeight,
        minX: frame.minX + 40,
        maxX: frame.maxX - 40,
        minZ: frame.minZ + 40,
        maxZ: frame.maxZ - 40,
      }).map((tree) => {
        const { lon, lat } = localToLonLat(tree.x, tree.z, frame);
        return { ...tree, lon, lat };
      });
      if (trees.length === 0) return 0;
      if (this.treeGroup) this.scene.remove(this.treeGroup);
      this.treeGroup = makeTreeMeshes(trees);
      this.scene.add(this.treeGroup);
      this.trees = trees;
      this.treeCount = trees.length;
      this.placed = true;
      this.placedZoom = map.getZoom();
      map.triggerRepaint();
      return this.treeCount;
    },

    render(_gl, options) {
      if (!this.renderer || !this.placed) return;
      if (map.getZoom() < 13.2) return;
      const projection = options.defaultProjectionData.mainMatrix;
      const m = new THREE.Matrix4().fromArray(projection);
      const rotationX = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(1, 0, 0), Math.PI / 2);
      const l = new THREE.Matrix4()
        .makeTranslation(origin.x, origin.y, origin.z)
        .scale(new THREE.Vector3(meterScale, -meterScale, meterScale))
        .multiply(rotationX);
      this.camera.projectionMatrix = m.multiply(l);
      this.renderer.resetState();
      this.renderer.render(this.scene, this.camera);
    },

    onRemove() {
      if (this.renderer) {
        this.renderer.dispose();
        this.renderer = null;
      }
    },
  };

  return layer;
}
