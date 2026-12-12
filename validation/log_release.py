import json,re
from pathlib import Path

def record(path,rid):
    if not re.fullmatch('[a-zA-Z0-9_-]+',rid):raise ValueError('Invalid release ID')
    if f'`{rid}`' not in path.read_text():
        with path.open('a') as f:
            print(f'- `{rid}`: compare only matching footprint methods; 2026 selection bias applies. Screening only. / قارن النطاقات المتطابقة فقط؛ تحيز اختيار ٢٠٢٦ قائم. للفرز فقط.',file=f)

if __name__=='__main__':
    record(Path('validation/limitations.md'),json.loads(Path('app/public/data/latest_release.json').read_text())['release_id'])
