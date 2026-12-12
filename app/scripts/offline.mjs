import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const release=JSON.parse(await readFile('dist/data/latest_release.json','utf8'));
const assets=await readdir('dist/assets');
const urls=['ar/route.html','en/route.html','brand/dhofar-academia.jpg','previews/thumrait-20260313.webp',
  'ar/index.html','en/index.html','index.html','manifest.webmanifest','brand/observatory.svg',
  ...assets.map(f=>'assets/'+f),'data/latest_release.json','data/meta/monitor_status.json',
  ...release.artifacts.map(a=>'data/'+release.path+'/'+a),
  ...['decision/season_summary.json','controls/control_observations.json','validation/external_agreement.json',
      'events/pivot_candidates.geojson','history/baseline.json','radar/series.json'].map(p=>'data/'+p)];
const hash=createHash('sha256');
for(const url of urls){
  if(url.startsWith('/')||url.includes('..')||url.includes(':')) throw Error('Invalid offline path');
  hash.update(url).update(await readFile('dist/'+url));
}
const worker=await readFile('scripts/worker.js','utf8');
const version=hash.update(worker).digest('hex').slice(0,20);
await writeFile('dist/sw.js','const files='+JSON.stringify(urls)+', version="'+version+'", releaseId="'+release.release_id+'";\n'+worker);
