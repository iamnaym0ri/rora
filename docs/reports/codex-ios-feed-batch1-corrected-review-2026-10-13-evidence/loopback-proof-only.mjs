import net from 'node:net';
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const options = typeof args[0] === 'object' ? args[0] : { port: args[0], host: args[1] };
  if (!['localhost', '127.0.0.1', '::1'].includes(options?.host) || Number(options.port) < 57000 || Number(options.port) >= 63000) {
    throw new Error('Independent PostgreSQL proof permits only its disposable loopback port range.');
  }
  return connect.apply(this, args);
};
globalThis.fetch = () => { throw new Error('No fetch during disposable PostgreSQL proof.'); };
