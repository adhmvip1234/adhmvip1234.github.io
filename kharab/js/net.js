// KHARAB — LAN-style multiplayer over WebRTC (PeerJS), same Wi-Fi play
export class Net {
  constructor(){
    this.peer = null;
    this.conns = new Map();     // peerId -> DataConnection (host side)
    this.conn = null;           // client side connection to host
    this.isHost = false;
    this.roomCode = null;
    this.myId = null;
    this.handlers = { join:null, leave:null, data:null, status:null, players:null };
    this.players = new Map();   // id -> {name, host}
  }
  on(evt, fn){ this.handlers[evt] = fn; }
  emit(evt, ...a){ if(this.handlers[evt]) this.handlers[evt](...a); }
  status(s){ this.emit('status', s); }

  peerIdFor(code){ return 'kharab-game-' + code; }

  host(code, name){
    this.destroy();
    this.isHost = true; this.roomCode = code; this.myId = 'host';
    this.players.clear();
    this.players.set('host', {name, host:true});
    this.peer = new Peer(this.peerIdFor(code), {debug:0});
    this.peer.on('open', ()=>{ this.status('ready'); this.emit('players', [...this.players.entries()]); });
    this.peer.on('error', err=>{
      if(err && err.type === 'unavailable-id') this.status('code-taken');
      else this.status('error:' + (err && err.type || err));
    });
    this.peer.on('connection', conn=>{
      conn.on('open', ()=>{
        this.conns.set(conn.peer, conn);
      });
      conn.on('data', raw=>this.onHostData(conn, raw));
      conn.on('close', ()=>{
        const id = this.idFor(conn);
        this.conns.delete(conn.peer);
        if(id){ this.players.delete(id); this.emit('leave', id); this.broadcast({t:'players', list:[...this.players.entries()]}); this.emit('players',[...this.players.entries()]); }
      });
    });
  }
  idFor(conn){ return conn.metadata && conn.metadata.id; }

  onHostData(conn, raw){
    const msg = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if(msg.t === 'hello'){
      const id = 'p' + Math.random().toString(36).slice(2,7);
      conn.metadata = {id};
      this.players.set(id, {name: msg.name || 'لاعب', host:false});
      conn.send({t:'welcome', id, list:[...this.players.entries()]});
      this.broadcast({t:'players', list:[...this.players.entries()]}, conn);
      this.emit('players', [...this.players.entries()]);
      this.emit('join', id, msg.name);
      return;
    }
    // relay everything else to the other peers
    this.broadcast(msg, conn);
    this.emit('data', this.idFor(conn) || conn.peer, msg);
  }

  join(code, name){
    this.destroy();
    this.isHost = false; this.roomCode = code; this.myId = null;
    this.peer = new Peer({debug:0});
    this.peer.on('open', ()=>{
      this.status('connecting');
      const conn = this.peer.connect(this.peerIdFor(code), {reliable:true});
      this.conn = conn;
      conn.on('open', ()=>{ conn.send({t:'hello', name}); this.status('joined'); });
      conn.on('data', raw=>{
        const msg = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if(msg.t === 'welcome'){ this.myId = msg.id; this.players = new Map(msg.list); this.emit('players', msg.list); }
        else if(msg.t === 'players'){ this.players = new Map(msg.list); this.emit('players', msg.list); }
        else this.emit('data', msg.from || null, msg);
      });
      conn.on('close', ()=>this.status('disconnected'));
      conn.on('error', e=>this.status('error:' + (e && e.type || e)));
    });
    this.peer.on('error', err=>this.status('error:' + (err && err.type || err)));
  }

  send(msg){
    const payload = Object.assign({from: this.myId}, msg);
    if(this.isHost) this.broadcast(payload);
    else if(this.conn && this.conn.open) this.conn.send(payload);
  }
  broadcast(msg, except){
    for(const c of this.conns.values()){
      if(c === except) continue;
      if(c.open) c.send(msg);
    }
  }
  destroy(){
    try{ for(const c of this.conns.values()) c.close(); }catch(e){}
    try{ if(this.conn) this.conn.close(); }catch(e){}
    try{ if(this.peer) this.peer.destroy(); }catch(e){}
    this.conns.clear(); this.conn = null; this.peer = null; this.players.clear();
  }
}
