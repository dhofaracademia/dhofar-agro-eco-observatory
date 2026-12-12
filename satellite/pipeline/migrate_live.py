"""One-time migration of the December release, preserving the previous immutable snapshot."""
import os
import tempfile
from pathlib import Path
from datetime import datetime,timezone
from canonical import ROOT,DAILY,read,write,build,check_published
from engines.observation_integrity import publish_release_with_pointer, verify_release_ids_match, stamp_release_id_on_doc
from engines.season import CONTROL_PATH,SUMMARY_PATH,publish_season
from engines.consistency import OUTPUT,publish
from engines.history import publish_snapshot
from run_decision_scaffolds import main as decisions


def migrate(source,target,stage):
    old = read(source/'latest_release.json')
    if old['release_id']!='20261209T185936Z-41967e6d':
        raise ValueError('Migration is only for the original December snapshot')
    now = datetime.now(timezone.utc)
    rid = now.strftime('%Y%m%dT%H%M%SZ')+'-a1000007'
    day = read(source/'meta/run_meta.json')['observation_date']
    for rel in ('meta/run_meta.json','meta/last_refresh.json','latest_alerts.geojson','timeseries.json'):
        doc = read(source/rel)
        stamp_release_id_on_doc(doc,rid)
        if rel.startswith('meta/'):
            doc.update(last_updated=now.isoformat(),aou_method='SCL45-native10-v2',supersedes=old['release_id'])
        for feature in doc.get('features',[]):
            p=feature['properties']
            p['release_id']=rid
            p.pop('aou_id',None)
            p.pop('aggregate_id',None)
        write(stage/rel,doc)
    grouped=build(source,stage,rid,day,[])
    os.environ.update(MONITOR_OUT_DATA=str(stage),MONITOR_RELEASE_ID=rid)
    if decisions():
        raise ValueError('Decision generation failed')
    publish_season(stage,grouped,{},[53.70,17.90,53.98,18.15],day,rid)
    publish(stage,rid)
    rels=old['artifacts']+[DAILY,CONTROL_PATH,SUMMARY_PATH,OUTPUT]+publish_snapshot(source,stage,rid,day)
    for rel in rels:
        if rel.startswith('decision/'):
            doc=read(stage/rel)
            if 'input_refs' in doc:
                doc['input_refs']={'aou_registry':'aou/aou_registry.json','aou_observations':'aou/aou_observations.json'}
            write(stage/rel,stamp_release_id_on_doc(doc,rid))
    errors=verify_release_ids_match(stage,rid,rels)
    if errors:
        raise ValueError(errors)
    publish_release_with_pointer(stage_root=stage,public_root=target,release_id=rid,relative_paths=rels)
    status=read(source/'meta/monitor_status.json')
    status['release_id']=rid
    write(target/'meta/monitor_status.json',status)
    check_published(target)


if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp:
        migrate(ROOT,ROOT,Path(tmp))
