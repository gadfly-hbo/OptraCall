import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHelper } from './actual-helper.ts';
const view = (id='original',status='cancelled',snapshot='idle')=>({task:{lastRun:{id,status}},snapshot:{status:snapshot}});
const response=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
function setup(replies: (()=>Response)[]) {let calls=0;const h=makeHelper({request:async (route)=>{assert.equal(route,'/original');const reply=replies[Math.min(calls,replies.length-1)]!;calls++;return reply();}},'/original');return {...h,calls:()=>calls};}
for (const [name,enabled,status,body] of [
 ['normal phase rejects exact409',false,409,{code:'session_history_unavailable'}],
 ['retirement rejects other409',true,409,{code:'other_conflict'}],
 ['retirement rejects 500 even exact code',true,500,{code:'session_history_unavailable'}],
 ['retirement rejects missing code',true,409,{}],
 ['retirement rejects misspelled code',true,409,{code:'session_history_unavailable_extra'}],
] as const) test(name,async()=>{const h=setup([()=>response(status,body)]);await assert.rejects(h.idle('original',enabled));assert.equal(h.calls(),1);assert.equal(h.conflicts(),0);});
test('malformed409 fails immediately',async()=>{const h=setup([()=>new Response('broken',{status:409})]);await assert.rejects(h.idle('original',true),SyntaxError);assert.equal(h.calls(),1);assert.equal(h.conflicts(),0);});
test('two exact409 then matching original 200 succeeds',async()=>{const h=setup([()=>response(409,{code:'session_history_unavailable'}),()=>response(409,{code:'session_history_unavailable'}),()=>response(200,view())]);assert.deepEqual(await h.idle('original',true),view());assert.equal(h.calls(),3);assert.equal(h.conflicts(),2);});
for (const [name,body] of [['wrong request',view('different')],['still running',view('original','running')],['snapshot running',view('original','cancelled','running')]] as const) test('does not accept '+name,async()=>{const real=Date.now;let now=0;Date.now=()=>now+=10000;try {const h=setup([()=>response(200,body)]);await assert.rejects(h.idle('original',true),/did not settle/);assert.equal(h.calls(),1);}finally{Date.now=real;}});
test('persistent exact409 fails at actual original 20second bound',{timeout:25000},async()=>{const h=setup([()=>response(409,{code:'session_history_unavailable'})]);const start=Date.now();await assert.rejects(h.idle('original',true),/did not settle/);const elapsed=Date.now()-start;assert.ok(elapsed>=20000&&elapsed<23000,String(elapsed));assert.equal(h.calls(),h.conflicts());assert.ok(h.calls()>1);console.log('PERSISTENT_BOUND',JSON.stringify({elapsed,gets:h.calls(),writes:0}));});
test('exact409 followed by unrelated failure still rejects',async()=>{const h=setup([()=>response(409,{code:'session_history_unavailable'}),()=>response(409,{code:'different_failure'})]);await assert.rejects(h.idle('original',true));assert.equal(h.calls(),2);assert.equal(h.conflicts(),1);});
test('request transport error is not swallowed',async()=>{const h=makeHelper({request:async()=>{throw Error('transport_failed');}},'/original');await assert.rejects(h.idle('original',true),/transport_failed/);});
test('original outer completed prohibition remains effective',async()=>{const h=setup([()=>response(200,view('original','completed'))]);const afterConfig=await h.idle('original',true);assert.throws(()=>assert.notEqual(afterConfig.task.lastRun.status,'completed'));});
