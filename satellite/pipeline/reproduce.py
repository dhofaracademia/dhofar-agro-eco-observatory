"""Replay the pinned optical snapshot, compare decoded rows rather than file metadata."""
import os,sys,json,subprocess,tempfile
from pathlib import Path
import pyarrow.parquet as pq
from history_store import ROOT,HERE,reconcile

def verify(snapshot):
    ref=ROOT/'history'
    for f in ('aou_monthly.json','baseline.json'):
        actual = json.loads((snapshot/f).read_text())
        expected = json.loads((ref/f).read_text())
        if f == 'baseline.json' and 'snapshot_release_id' in expected:
            expected['release_id'] = expected.pop('snapshot_release_id')
            expected.pop('run_id',None)
            # The site shows registered units only. Control/reference summaries
            # still have to match the entire frozen monthly input.
            from engines.history import summary
            full = summary(json.loads((ref/'aou_monthly.json').read_text()))
            if actual != full:
                raise ValueError('Changed full baseline')
            keys = {u['aou_id'] for u in json.loads((ROOT/'aou/aou_registry.json').read_text())['units']}
            actual['units'] = {k:actual['units'][k] for k in keys}
        if actual!=expected:
            raise ValueError('Changed '+f)
    for f in ('daily.parquet','aou_monthly.parquet'):
        reference = pq.read_table(ref/f)
        if f == 'daily.parquet':
            # Live rows beyond the frozen replay belong to later releases.
            from history_store import IDS
            import pyarrow.compute as pc
            reference = reference.filter(pc.less_equal(reference['date'],max(IDS)))
        if not pq.read_table(snapshot/f).equals(reference):
            raise ValueError('Changed '+f)
    reconcile([r for u in json.loads((snapshot/'ledger.json').read_text()) for r in u['observations']],
              pq.read_table(snapshot/'daily.parquet').to_pylist())
    from canonical import check_published
    check_published()

if __name__=='__main__':
    if len(sys.argv)==2:
        verify(Path(sys.argv[1]))
    else:
        rid=json.loads((ROOT/'history/aou_monthly.json').read_text())['release_id']
        if os.environ.get('RELEASE')!=rid:raise SystemExit('Expected frozen optical release '+rid)
        with tempfile.TemporaryDirectory() as tmp:
            cmd=[sys.executable,str(HERE/'history_store.py'),'--cache',str(HERE.parents[1]/'.replay'/rid)]
            subprocess.run(cmd,check=True)
            subprocess.run(cmd+['--require-complete','--export',tmp],check=True)
            path=next(Path(tmp).iterdir())
            subprocess.run([sys.executable,str(HERE/'engines/history.py'),str(path)],check=True)
            verify(path)
