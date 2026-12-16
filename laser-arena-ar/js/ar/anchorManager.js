// AnchorManager — creates a real XR anchor for the battle arena, keeps it updated, and
// reports when tracking is lost so the game can show a clear message instead of drifting.
import * as THREE from '../vendor/three.module.js?b=20261216025906';

export class AnchorManager {
  constructor(session, referenceSpace, scene) {
    this.session = session;
    this.refSpace = referenceSpace;
    this.scene = scene;
    this.anchor = null;
    this.anchorSpace = null;
    this.matrix = new THREE.Matrix4();
    this.hasPose = false;
    this.lost = false;
    this.placement = null;
    this.supportsAnchors = false;
  }

  get supported() {
    const f = (this.session && this.session.enabledFeatures) || [];
    return f.includes('anchors') || f.includes('hit-test');
  }

  async place(hitPose) {
    if (!hitPose) return null;
    const m = new THREE.Matrix4().fromArray(hitPose.transform.matrix);
    this.matrix.copy(m);
    this.hasPose = true;
    this.placement = new THREE.Vector3().setFromMatrixPosition(m);
    const features = (this.session && this.session.enabledFeatures) || [];
    if (features.includes('anchors') && hitPose.createAnchor) {
      try {
        this.anchor = await hitPose.createAnchor();
        this.anchorSpace = this.anchor.anchorSpace || this.anchor;
        this.supportsAnchors = true;
      } catch (e) {
        this.anchor = null;
        this.supportsAnchors = false;
      }
    }
    return this.placement;
  }

  update(frame) {
    if (!frame) return this.hasPose;
    if (this.anchorSpace) {
      try {
        const pose = frame.getPose(this.anchorSpace, this.refSpace);
        if (pose) {
          this.matrix.fromArray(pose.transform.matrix);
          this.hasPose = true;
          this.lost = false;
        } else {
          this.lost = true;
        }
      } catch (e) {
        this.lost = true;
      }
    }
    return this.hasPose && !this.lost;
  }

  end() {
    try { if (this.anchor && this.anchor.delete) this.anchor.delete(); } catch (e) {}
    this.anchor = null;
    this.anchorSpace = null;
  }
}
