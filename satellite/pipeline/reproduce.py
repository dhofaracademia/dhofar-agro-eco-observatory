"""Replay the pinned optical snapshot, compare decoded rows rather than file metadata."""
import os,sys,json,subprocess,tempfile
from pathlib import Path
import pyarrow.parquet as pq
from history_store import ROOT,HERE,reconcile

def verify(snapshot):
    ref=ROOT/'history'
    for f in ('aou_monthly.json','baseline.json'):
        if json.loads((snapshot/f).read_text())!=json.loads((ref/f).read_text()):
            raise ValueError('Changed '+f)
    for f in ('daily.parquet','aou_monthly.parquet'):
        if not pq.read_table(snapshot/f).equals(pq.read_table(ref/f)):
            raise ValueError('Changed '+f)
    reconcile([r for u in json.loads((snapshot/'ledger.json').read_text()) for r in u['observations']],
              pq.read_table(ref/'daily.parquet').to_pylist())

if __name__=='__main__':
    if len(sys.argv)==2:
        verify(Path(sys.argv[1]))
    else:
        rid=json.loads((ROOT/'history/baseline.json').read_text())['release_id']
        if os.environ.get('RELEASE')!=rid:raise SystemExit('Expected frozen optical release '+rid)
        with tempfile.TemporaryDirectory() as tmp:
            cmd=[sys.executable,str(HERE/'history_store.py'),'--cache',str(HERE.parents[1]/'.replay'/rid)]
            subprocess.run(cmd,check=True)
            subprocess.run(cmd+['--require-complete','--export',tmp],check=True)
            path=next(Path(tmp).iterdir())
            subprocess.run([sys.executable,str(HERE/'engines/history.py'),str(path)],check=True)
            verify(path)
