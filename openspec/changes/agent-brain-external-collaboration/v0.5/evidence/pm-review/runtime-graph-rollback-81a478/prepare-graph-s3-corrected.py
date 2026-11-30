"""Own isolated S3-compatible fixture preparation, not candidate source mutation.
Reuses original Store authority, graph projection and snapshot components. The
original offline builder's macOS-only default node path is supplied explicitly
through NativeAuthority's existing constructor. No module/SDK monkeypatching.
"""
import pathlib,sys,json,hashlib,copy
root=pathlib.Path(__file__).resolve().parent
receipt=json.loads((root/'fixture-s3-corrected/evidence/independent-store-receipt.json').read_text())
source=pathlib.Path(receipt['source']);run=root/'fixture-s3-corrected';data=run/'asset-root';projects=run/'projects-root'
sys.path.insert(0,str(source/'scripts'))
from fourbase_l2.authority import NativeAuthority
from fourbase_l2.build_sc01s import _freeze,_freeze_bytes,_exact_refs,_checked_bytes
from fourbase_l2.readmodel import SnapshotStore,SnapshotError
from fourbase_l2.sc01s import make_sc01s_graph
from fourbase_l2.graph_constraints import validate_graph
refs=_exact_refs(receipt['refs']);authority=NativeAuthority(source,data,projects,node_binary=receipt['nodeBinary'])
ordered=refs['metrics']+[refs['method'],refs['enterprise'],refs['input'],refs['description']]
reads=authority.read_many(ordered)
if len(reads)!=len(ordered) or any(r.get('state')!='available' or 'payload' not in r for r in reads):
 (run/'evidence/initial-source-failure.json').write_text(json.dumps(reads,ensure_ascii=False,indent=2));raise SnapshotError('source-unavailable')
assets={'metric_document':reads[0]['payload']['document'],'method':reads[3]['payload']['version'],'enterprise':reads[4]['payload']['revision'],'input':reads[5]['payload'],'description':reads[6]['payload']}
excerpt_raw=_checked_bytes(pathlib.Path(receipt['sources']['metricExcerpt']['path']).read_bytes(),receipt['sources']['metricExcerpt']['sha256'],'excerpt-input-changed')
synthetic_raw=_checked_bytes(pathlib.Path(receipt['analysisInput']['path']).read_bytes(),receipt['analysisInput']['sha256'],'synthetic-input-changed')
assert assets['input']['sha256']==hashlib.sha256(synthetic_raw).hexdigest() and assets['input']['bytes']==len(synthetic_raw)
assert excerpt_raw.decode().strip() in assets['enterprise']['body']
store=SnapshotStore(run,authority);source_bytes=SnapshotStore(data,authority)
metric_ref,method_ref,input_ref=refs['metrics'][0],refs['method'],refs['input']
metric_raw=source_bytes._read(data/'metric-assets'/metric_ref['packageId']/(metric_ref['version']+'.sap.yaml'));body_raw=source_bytes._read(pathlib.Path(assets['enterprise']['bodyPath']))
assert all(metric_raw==r['payload']['canonicalYaml'].encode() and hashlib.sha256(metric_raw).hexdigest()==r['observedHash'] for r in reads[:3])
assert body_raw.decode()==assets['enterprise']['body'] and hashlib.sha256(body_raw).hexdigest()==assets['enterprise']['bodySha256']
dataset=data/'projects'/input_ref['projectId']/'data-context/datasets'/input_ref['datasetId']
assert source_bytes._read(data/'projects'/input_ref['projectId']/'data-context'/assets['input']['evidencePath'])==synthetic_raw
native_records={'method-publication':(data/'metric-assets/methods'/method_ref['methodId']/'versions'/(str(method_ref['version'])+'.json'),assets['method']),'input-version':(dataset/'versions'/input_ref['inputVersionId']/'record.json',assets['input']),'m2-description':(dataset/'descriptions'/(refs['description']['descriptionRevisionId']+'.json'),assets['description'])}
inputs=[]
for key,(p,expected) in native_records.items():
 raw=source_bytes._read(p);assert json.loads(raw)==expected;inputs.append(_freeze_bytes(run,key,raw,'asset-publication'))
inputs += [_freeze(run,'metric-publication',assets['metric_document'],'engineering-design'),_freeze(run,'enterprise-revision',assets['enterprise'],'engineering-design'),_freeze_bytes(run,'metric-publication-bytes',metric_raw,'asset-publication','.yaml'),_freeze_bytes(run,'enterprise-body',body_raw,'asset-publication','.txt'),_freeze_bytes(run,'metric-excerpt',excerpt_raw,'deidentified-source'),_freeze_bytes(run,'synthetic-input',synthetic_raw,'synthetic-data')]
graph=make_sc01s_graph(refs,assets,{'metric-excerpt':json.loads(excerpt_raw),'synthetic-input':json.loads(synthetic_raw)},{x['inputKey']:x['sha256'] for x in inputs})
constraints=validate_graph(graph['entities'],graph['relationships'],metric_refs=refs['metrics'])
(run/'evidence/independent-constraints.json').write_text(json.dumps({k:v for k,v in constraints.items()if k not in ['rdf_turtle','shacl_turtle']},ensure_ascii=False,indent=2)+'\n')
if not constraints['conforms']:raise SnapshotError('actual-graph-constraints-failed')
from semantica.ontology.engine import OntologyEngine
ontology=OntologyEngine(base_uri='https://example.invalid/optracall/sc01s/',min_occurrences=1).from_data({'entities':copy.deepcopy(graph['entities']),'relationships':copy.deepcopy(graph['relationships'])},name='IndependentSC01SFixture',min_occurrences=1,build_hierarchy=False)
snapshot=store.write(graph['entities'],graph['relationships'],ontology,inputs)
result={'scope':'Only public deidentified definitions and synthetic scene; actual original Store-derived Semantica snapshot; no real business/model adoption','sourceCandidate':receipt['sourceCandidate'],'snapshotId':snapshot,'refs':refs,'keys':graph['keys'],'counts':{'nodes':len(graph['entities']),'edges':len(graph['relationships'])},'inputIdentities':inputs,'constraints':{k:v for k,v in constraints.items()if k not in ['rdf_turtle','shacl_turtle']}}
(run/'evidence/scene-v2-corrected-build.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'snapshotId':snapshot,'counts':result['counts'],'conforms':constraints['conforms'],'nodeBinary':receipt['nodeBinary']},ensure_ascii=False))
