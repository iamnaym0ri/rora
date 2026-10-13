import net from 'node:net';
const blocked = () => { throw new Error('Independent Feed review blocks real network connections.'); };
net.Socket.prototype.connect = blocked;
globalThis.fetch = blocked;
