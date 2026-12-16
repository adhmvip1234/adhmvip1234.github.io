// RoomScanner — collects WebXR hit-test surfaces into a visible scan, and renders real
// XR plane polygons when the browser exposes the plane-detection feature.
import * as THREE from '../vendor/three.module.js?b=20261216063311';

export class RoomScanner {
  constructor(scene, opts) {
    opts = opts || {};
    this.scene = scene;
    this.showMarkers = opts.showMarkers !== false;
    this.markers = new THREE.Group();
    this.markers.visible = this.showMarkers;
    scene.add(this.markers);
    this.points = [];
    this.surfaces = [];
    this.planeMeshes = new Map();
    this.planesGroup = new THREE.Group();
    scene.add(this.planesGroup);
    this.markerGeo = new THREE.RingGeometry(0.035, 0.05, 12);
    this.markerMat = new THREE.MeshBasicMaterial({ color: 0x33e1ff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false });
    this._tmp = new THREE.Vector3();
    this.surfaceCount = 0;
  }

  addHit(hitPose, cameraPos) {
    if (!hitPose || !hitPose.transform) return null;
    const m = new THREE.Matrix4().fromArray(hitPose.transform.matrix);
    const pos = new THREE.Vector3().setFromMatrixPosition(m);
    if (cameraPos && pos.distanceTo(cameraPos) > 8) return null;
    // skip if we already have a marker very close by
    for (const p of this.points) if (p.distanceToSquared(pos) < 0.02) return pos;
    this.points.push(pos.clone());
    if (this.points.length > 260) {
      const old = this.points.shift();
      void old;
    }
    if (this.showMarkers) {
      const ring = new THREE.Mesh(this.markerGeo, this.markerMat);
      ring.position.copy(pos);
      ring.rotation.x = -Math.PI / 2;
      this.markers.add(ring);
      if (this.markers.children.length > 260) {
        const first = this.markers.children[0];
        this.markers.remove(first);
      }
    }
    this.surfaceCount = this.points.length;
    return pos;
  }

  // XRPlane polygons (only when the browser supports the plane-detection feature)
  updatePlanes(frame) {
    if (!frame || !frame.detectedPlanes) return;
    for (const plane of frame.detectedPlanes) {
      let mesh = this.planeMeshes.get(plane);
      if (!mesh) {
        const geo = new THREE.BufferGeometry();
        mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
          color: plane.orientation === 'horizontal' ? 0x33e1ff : 0xff2d78,
          transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false
        }));
        this.planeMeshes.set(plane, mesh);
        this.planesGroup.add(mesh);
      }
      const poly = [];
      const pts = plane.polygon || [];
      for (const p of pts) poly.push(new THREE.Vector3(p.x, p.y, p.z));
      if (poly.length >= 3) {
        const verts = [];
        for (let i = 1; i < poly.length - 1; i++) {
          verts.push(poly[0].x, poly[0].y, poly[0].z, poly[i].x, poly[i].y, poly[i].z, poly[i + 1].x, poly[i + 1].y, poly[i + 1].z);
        }
        mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        mesh.geometry.computeVertexNormals();
        const m = new THREE.Matrix4().fromArray(plane.transform.matrix);
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(m);
        mesh.visible = true;
      }
    }
  }

  setVisible(v) {
    this.markers.visible = v;
    this.planesGroup.visible = v;
  }

  clear() {
    for (const ring of this.markers.children.slice()) this.markers.remove(ring);
    this.points.length = 0;
    for (const mesh of this.planeMeshes.values()) {
      this.planesGroup.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.planeMeshes.clear();
    this.surfaceCount = 0;
  }
}
