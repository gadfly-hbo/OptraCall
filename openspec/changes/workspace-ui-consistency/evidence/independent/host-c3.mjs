import {createHost} from './checkout-c3/src/host/server.ts';import fs from 'node:fs/promises';
const root='/workspace/ui181-independent',origin='http://127.0.0.1:52613';
const host=createHost({cwd:root+'/checkout-c3',uiPorts:[52613],transportVersion:'ui181-independent-synthetic-c3',dataRoot:root+'/candidate/private-data',projectsRoot:root+'/candidate/private-projects',staticUiRoot:root+'/checkout-c3/dist'});await host.ready;await new Promise(r=>host.server.listen(52613,'127.0.0.1',r));
const prior=JSON.parse(await fs.readFile(root+'/candidate/identity.json','utf8'));const health=await(await fetch(origin+'/api/health')).json(),build=JSON.parse(await fs.readFile(root+'/checkout-c3/dist/optracall-build.json','utf8'));
await fs.writeFile(root+'/candidate-c3/identity.json',JSON.stringify({...prior,phase:'candidate-c3',origin,build,health,reusedSyntheticFixture:'candidate initial normalHTTP + seed-states public Store methods + bound-tasks normalHTTP; C3 startup no new business writes'},null,2));console.log('READY C3 '+build.commit+' dirty='+build.dirty);
process.on('SIGTERM',()=>void host.close().then(()=>process.exit(0)));
