import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket, { WebSocketServer } from 'ws';
const server = new WebSocketServer({ host: '127.0.0.1', port: 0, maxPayload: 1024 });
const timeout = setTimeout(() => { throw new Error('synthetic ws roundtrip timeout'); }, 10000);
let client;
try {
  await once(server, 'listening');
  const pong = new Promise(resolve => server.on('connection', socket => {
    socket.on('message', data => socket.send(data));
    socket.on('pong', data => resolve(data.toString()));
    socket.ping('SYNTHETIC_PING');
  }));
  client = new WebSocket(`ws://127.0.0.1:${server.address().port}`);
  await once(client, 'open');
  const reply = once(client, 'message');
  client.send('SYNTHETIC_WS_ROUNDTRIP');
  assert.equal((await reply)[0].toString(), 'SYNTHETIC_WS_ROUNDTRIP');
  assert.equal(await pong, 'SYNTHETIC_PING');
  console.log(JSON.stringify({ result: 'PASS', echo: true, automaticPong: true, scope: 'loopback synthetic public ws API; no provider or account' }));
} finally {
  clearTimeout(timeout);
  client?.terminate();
  for (const socket of server.clients) socket.terminate();
  await new Promise(resolve => server.close(resolve));
}
