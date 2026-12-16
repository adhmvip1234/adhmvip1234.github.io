// PlayerController — first-person movement and look for desktop (pointer lock + WASD)
// and touch devices (virtual stick + drag look).
import * as THREE from '../vendor/three.module.js?b=20261216025711';

export class PlayerController {
  constructor(camera, dom, opts) {
    this.camera = camera;
    this.dom = dom;
    this.settings = opts.settings;
    this.colliders = opts.colliders || [];
    this.bounds = opts.bounds || null;
    this.radius = 0.36;
    this.height = 1.65;
    this.speed = 4.4;
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.lookDelta = { x: 0, y: 0 };
    this.moving = false;
    this.keys = {};
    this.enabled = false;
    this.bobT = 0;
    this.pointerLocked = false;
    this.stick = { x: 0, y: 0, active: false };
    this.touchLookId = null;
    this._lastTouch = { x: 0, y: 0 };
    this.isTouch = matchMedia('(pointer:coarse)').matches;
    this._bind();
  }

  _bind() {
    this._onKeyDown = (e) => {
      if (!this.enabled) return;
      this.keys[e.code] = true;
      if (e.code === 'KeyR' && this.onReload) this.onReload();
      if (e.code === 'Escape' && this.onPause) this.onPause();
    };
    this._onKeyUp = (e) => { this.keys[e.code] = false; };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);

    this._onMouseMove = (e) => {
      if (!this.enabled) return;
      const locked = document.pointerLockElement === this.dom;
      if (!locked && !this.dragging) return;
      const s = 0.0022 * this.settings.get('sensitivity');
      this.yaw -= e.movementX * s;
      this.pitch -= e.movementY * s * (this.settings.get('invertY') ? -1 : 1);
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.45, 1.45);
      this.lookDelta.x += e.movementX * 0.0015;
      this.lookDelta.y += e.movementY * 0.0015;
    };
    window.addEventListener('mousemove', this._onMouseMove);

    this._onMouseDown = (e) => {
      if (!this.enabled || this.isTouch) return;
      if (e.button === 0) {
        if (!this.pointerLocked && this.dom.requestPointerLock) {
          this.dom.requestPointerLock();
        }
        if (this.onTrigger) this.onTrigger(true);
      }
    };
    this._onMouseUp = (e) => { if (e.button === 0 && this.onTrigger) this.onTrigger(false); };
    this.dom.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);

    this._onLockChange = () => {
      this.pointerLocked = document.pointerLockElement === this.dom;
      if (!this.pointerLocked && this.onPointerLockLost) this.onPointerLockLost();
    };
    document.addEventListener('pointerlockchange', this._onLockChange);

    // touch: look by dragging anywhere on the canvas
    this.dom.addEventListener('touchstart', (e) => {
      if (!this.enabled) return;
      const t = e.changedTouches[0];
      if (this.touchLookId !== null) return;
      this.touchLookId = t.identifier;
      this._lastTouch.x = t.clientX; this._lastTouch.y = t.clientY;
    }, { passive: true });

    this.dom.addEventListener('touchmove', (e) => {
      if (!this.enabled) return;
      for (const t of e.changedTouches) {
        if (t.identifier !== this.touchLookId) continue;
        const dx = t.clientX - this._lastTouch.x;
        const dy = t.clientY - this._lastTouch.y;
        this._lastTouch.x = t.clientX; this._lastTouch.y = t.clientY;
        const s = 0.0038 * this.settings.get('sensitivity');
        this.yaw -= dx * s;
        this.pitch -= dy * s * (this.settings.get('invertY') ? -1 : 1);
        this.pitch = THREE.MathUtils.clamp(this.pitch, -1.45, 1.45);
        this.lookDelta.x += dx * 0.0015;
        this.lookDelta.y += dy * 0.0015;
      }
    }, { passive: true });

    const endTouch = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.touchLookId) this.touchLookId = null;
      }
    };
    this.dom.addEventListener('touchend', endTouch, { passive: true });
    this.dom.addEventListener('touchcancel', endTouch, { passive: true });

    this._bindStick();
  }

  _bindStick() {
    const el = document.getElementById('joystick');
    if (!el) return;
    const knob = el.querySelector('i');
    const setKnob = (dx, dy) => {
      if (!knob) return;
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    const onStart = (e) => {
      if (!this.enabled) return;
      const t = e.changedTouches ? e.changedTouches[0] : e;
      this.stick.active = true;
      this.stick.id = t.identifier;
      this._stickCenter = { x: el.getBoundingClientRect().left + el.clientWidth / 2, y: el.getBoundingClientRect().top + el.clientHeight / 2 };
      e.preventDefault();
    };
    const onMove = (e) => {
      if (!this.stick.active) return;
      const list = e.changedTouches ? Array.from(e.changedTouches) : [e];
      const t = list.find((x) => x.identifier === this.stick.id) || list[0];
      const dx = t.clientX - this._stickCenter.x;
      const dy = t.clientY - this._stickCenter.y;
      const max = 42;
      const len = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, max / len);
      this.stick.x = (dx * k) / max;
      this.stick.y = (dy * k) / max;
      setKnob(dx * k, dy * k);
      e.preventDefault();
    };
    const onEnd = () => {
      this.stick.active = false; this.stick.x = 0; this.stick.y = 0; setKnob(0, 0);
    };
    el.addEventListener('touchstart', onStart, { passive: false });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    el.addEventListener('mousedown', onStart);
    window.addEventListener('mousemove', (e) => { if (this.stick.active) onMove(e); });
    window.addEventListener('mouseup', () => { if (this.stick.active) onEnd(); });
  }

  setEnabled(v) {
    this.enabled = v;
    if (!v) {
      this.keys = {};
      this.stick.x = 0; this.stick.y = 0;
      if (document.pointerLockElement) document.exitPointerLock();
    }
  }

  reset(pos) {
    this.yaw = 0; this.pitch = 0;
    if (pos) this.camera.position.copy(pos);
    this.camera.position.y = this.height;
    this.camera.rotation.order = 'YXZ';
  }

  _collide(next) {
    const r = this.radius;
    for (const c of this.colliders) {
      if (next.x + r > c.minX && next.x - r < c.maxX && next.z + r > c.minZ && next.z - r < c.maxZ) {
        // push out on the shallowest axis
        const dxLeft = Math.abs(next.x + r - c.minX);
        const dxRight = Math.abs(c.maxX - (next.x - r));
        const dzTop = Math.abs(next.z + r - c.minZ);
        const dzBot = Math.abs(c.maxZ - (next.z - r));
        const m = Math.min(dxLeft, dxRight, dzTop, dzBot);
        if (m === dxLeft) next.x = c.minX - r;
        else if (m === dxRight) next.x = c.maxX + r;
        else if (m === dzTop) next.z = c.minZ - r;
        else next.z = c.maxZ + r;
      }
    }
    if (this.bounds) {
      next.x = THREE.MathUtils.clamp(next.x, this.bounds.min.x + r, this.bounds.max.x - r);
      next.z = THREE.MathUtils.clamp(next.z, this.bounds.min.z + r, this.bounds.max.z - r);
    }
    return next;
  }

  update(dt) {
    if (!this.enabled) return;
    this.lookDelta.x *= Math.pow(0.001, dt);
    this.lookDelta.y *= Math.pow(0.001, dt);

    let fwd = 0, strafe = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) fwd += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) fwd -= 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) strafe -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) strafe += 1;
    if (this.stick.active) {
      fwd += -this.stick.y;
      strafe += this.stick.x;
    }
    const len = Math.hypot(fwd, strafe);
    if (len > 1) { fwd /= len; strafe /= len; }
    this.moving = len > 0.08;

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wishX = (strafe * cos - fwd * sin) * this.speed;
    const wishZ = (-fwd * cos - strafe * sin) * this.speed;
    this.velocity.x += (wishX - this.velocity.x) * Math.min(1, dt * 12);
    this.velocity.z += (wishZ - this.velocity.z) * Math.min(1, dt * 12);

    const next = this.camera.position.clone();
    next.x += this.velocity.x * dt;
    next.z += this.velocity.z * dt;
    this._collide(next);
    this.camera.position.x = next.x;
    this.camera.position.z = next.z;

    this.bobT += dt * (this.moving ? 9 : 2.2);
    const bob = this.moving ? Math.sin(this.bobT) * 0.035 : Math.sin(this.bobT) * 0.008;
    this.camera.position.y = this.height + bob;

    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.z = this.moving ? Math.sin(this.bobT * 0.5) * 0.008 : 0;
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('mousemove', this._onMouseMove);
    this.dom.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mouseup', this._onMouseUp);
    document.removeEventListener('pointerlockchange', this._onLockChange);
  }
}
