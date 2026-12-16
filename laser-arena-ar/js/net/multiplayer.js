// MultiplayerManager — real peer-to-peer co-op over WebRTC (PeerJS). The host owns the arena:
// it runs the drones and the wave logic and broadcasts world state; the guest renders that
// state, sends its own position and its hits back. No simulated or fake sync.

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ID_PREFIX = 'la7adhm-';

export function makeRoomCode(len) {
  let out = '';
  for (let i = 0; i < (len || 5); i++) out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return out;
}

export class Multiplayer {
  constructor(opts) {
    opts = opts || {};
    this.onStatus = opts.onStatus || (() => {});
    this.onWorld = opts.onWorld || (() => {});
    this.onEvent = opts.onEvent || (() => {});
    this.onClosed = opts.onClosed || (() => {});
    this.peer = null;
    this.conn = null;
    this.role = null;
    this.code = null;
    this.connected = false;
    this.remotePos = null;
    this.remoteYaw = 0;
    this.lastWorld = null;
  }

  get available() {
    return typeof window !== 'undefined' && !!window.Peer;
  }

  _newPeer(id) {
    const Peer = window.Peer;
    return id ? new Peer(id, { debug: 0 }) : new Peer({ debug: 0 });
  }

  async host(code) {
    if (!this.available) throw new Error('peerjs-missing');
    this.role = 'host';
    this.code = code || makeRoomCode(5);
    this.onStatus({ state: 'opening', code: this.code, role: 'host' });
    return new Promise((resolve, reject) => {
      const peer = this._newPeer(ID_PREFIX + this.code);
      this.peer = peer;
      let settled = false;
      peer.on('open', () => {
        this.onStatus({ state: 'waiting', code: this.code, role: 'host' });
        if (!settled) { settled = true; resolve(this.code); }
      });
      peer.on('connection', (conn) => {
        // accept the newest connection; drop an older one instead of refusing the new one
        if (this.conn && this.conn.open && this.conn !== conn) { try { this.conn.close(); } catch (e) {} }
        this._attach(conn);
      });
      peer.on('error', (err) => {
        const type = err && err.type ? err.type : 'error';
        this.onStatus({ state: 'error', code: this.code, role: 'host', message: type });
        if (!settled) { settled = true; reject(new Error(type)); }
      });
      peer.on('disconnected', () => this.onStatus({ state: 'reconnecting', code: this.code, role: 'host' }));
    });
  }

  async join(code) {
    if (!this.available) throw new Error('peerjs-missing');
    this.role = 'guest';
    this.code = (code || '').toUpperCase().trim();
    if (!/^[A-Z0-9]{4,8}$/.test(this.code)) throw new Error('bad-code');
    this.onStatus({ state: 'connecting', code: this.code, role: 'guest' });
    return new Promise((resolve, reject) => {
      const peer = this._newPeer(null);
      this.peer = peer;
      let settled = false;
      const fail = (msg) => {
        this.onStatus({ state: 'error', code: this.code, role: 'guest', message: msg });
        if (!settled) { settled = true; reject(new Error(msg)); }
      };
      peer.on('open', () => {
        const conn = peer.connect(ID_PREFIX + this.code, { reliable: true });
        conn.on('open', () => {
          this._attach(conn);
          if (!settled) { settled = true; resolve(this.code); }
        });
        conn.on('error', () => fail('conn-error'));
      });
      peer.on('error', (err) => {
        const type = err && err.type ? err.type : 'error';
        fail(type === 'peer-unavailable' ? 'room-not-found' : type);
      });
      setTimeout(() => { if (!settled) fail('timeout'); }, 12000);
    });
  }

  _attach(conn) {
    this.conn = conn;
    this.connected = true;
    this.onStatus({ state: 'connected', code: this.code, role: this.role });
    conn.on('data', (raw) => {
      let msg = raw;
      if (typeof raw === 'string') { try { msg = JSON.parse(raw); } catch (e) { return; } }
      if (!msg || !msg.t) return;
      if (msg.t === 'world') { this.lastWorld = msg; this.onWorld(msg); return; }
      if (msg.t === 'pos') { this.remotePos = msg.p; this.remoteYaw = msg.r || 0; return; }
      this.onEvent(msg);
    });
    conn.on('close', () => {
      this.connected = false;
      this.onStatus({ state: 'closed', code: this.code, role: this.role });
      this.onClosed();
    });
    conn.on('error', () => {
      this.connected = false;
      this.onStatus({ state: 'error', code: this.code, role: this.role, message: 'connection' });
    });
  }

  send(obj) {
    if (!this.conn || !this.conn.open) return false;
    try { this.conn.send(JSON.stringify(obj)); return true; } catch (e) { return false; }
  }

  sendPos(pos, yaw) {
    this.send({ t: 'pos', p: [+pos.x.toFixed(2), +pos.y.toFixed(2), +pos.z.toFixed(2)], r: +(yaw || 0).toFixed(3) });
  }

  broadcastWorld(payload) {
    this.send(Object.assign({ t: 'world' }, payload));
  }

  leave() {
    this.connected = false;
    try { if (this.conn) this.conn.close(); } catch (e) {}
    try { if (this.peer) this.peer.destroy(); } catch (e) {}
    this.conn = null;
    this.peer = null;
    this.role = null;
    this.lastWorld = null;
    this.onStatus({ state: 'idle' });
  }
}
