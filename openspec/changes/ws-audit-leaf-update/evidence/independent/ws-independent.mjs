import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
const require = createRequire('/workspace/OptraCall-177-ws-audit/package.json');
const { WebSocket, WebSocketServer } = require('ws');
const version = require('ws/package.json').version;
assert.equal(version, '8.23.0');
const server = new WebSocketServer({ host:'127.0.0.1', port:0, maxPayload:1024 });
let client;
const timeout=setTimeout(()=>{ throw new Error('Independent WS check timed out'); },10000);
try {
 await once(server,'listening');
 const connected=once(server,'connection');
 client=new WebSocket(`ws://127.0.0.1:${server.address().port}`);
 await once(client,'open');
 const [peer]=await connected;
 peer.on('message',(data,isBinary)=>peer.send(data,{binary:isBinary}));
 let reply=once(client,'message');
 client.send('independent ws echo');
 let [data,isBinary]=await reply;
 assert.equal(data.toString(),'independent ws echo');assert.equal(isBinary,false);
 reply=once(client,'message');
 client.send(Buffer.from([0,1,255,4]));
 [data,isBinary]=await reply;
 assert.deepEqual(data,Buffer.from([0,1,255,4]));assert.equal(isBinary,true);
 let pong=once(peer,'pong');peer.ping('server-to-client');
 assert.equal((await pong)[0].toString(),'server-to-client');
 pong=once(client,'pong');client.ping('client-to-server');
 assert.equal((await pong)[0].toString(),'client-to-server');
 const close=Promise.all([once(client,'close'),once(peer,'close')]);
 client.close(1000,'complete');
 const closed=await close;assert.ok(closed.every(([code])=>code===1000));
 console.log(JSON.stringify({result:'PASS',version,resolved:require.resolve('ws'),node:process.version,textEcho:true,binaryEcho:true,clientAutomaticPong:true,serverAutomaticPong:true,closeCode:1000,scope:'real loopback sockets; no external provider/model/account/device'}));
} finally {
 clearTimeout(timeout);client?.terminate();for(const c of server.clients)c.terminate();
 await new Promise(resolve=>server.close(resolve));
}
