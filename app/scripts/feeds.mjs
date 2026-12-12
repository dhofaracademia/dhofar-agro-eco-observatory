import {cp,mkdir, readFile, writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const data=process.argv.includes('--publish')?'public/data/':'dist/data/';
const read=async path=>JSON.parse(await readFile(path,'utf8'));
const release=await read(data+'latest_release.json');
assert(/^releases\/[\w-]+$/.test(release.path) && release.path==='releases/'+release.release_id);
const ledger=await read(data+release.path+'/aou/aou_observations.json');
assert.equal(ledger.release_id,release.release_id);
const copy=await read('src/i18n/locales/Feeds.json');
const url='https://dhofar-agro-eco-observatory.vercel.app/data/feeds/';
const xml=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
await mkdir(data+'feeds',{recursive:true});
for(const {aou_id,observations} of ledger.units) {
  assert(/^AOU-[A-Z]+-\d+$/.test(aou_id));
  const rows=observations.map(({date,ndvi,ndmi,ag_class})=>({date,ndvi,ndmi,ag_class}))
    .sort((a,b)=>b.date.localeCompare(a.date));
  const doc={release_id:release.release_id,aou_id,provisional:true,validation:'not_validated',source:'satellite_only',observations:rows};
  await writeFile(data+'feeds/'+aou_id+'.json',JSON.stringify(doc));
  const desc=xml(copy.ar.note+' · '+copy.en.note);
  const items=rows.map(r=>'<item><title>'+xml(r.date+' · '+aou_id)+'</title><guid isPermaLink="false">'+
    xml(aou_id+':'+r.date)+'</guid><pubDate>'+new Date(r.date).toUTCString()+'</pubDate><description>'+
    xml('NDVI '+(r.ndvi??'—')+' · NDMI '+(r.ndmi??'—'))+' · '+desc+'</description></item>');
  const rss='<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>'+aou_id+
    '</title><link>'+url+aou_id+'.json</link><description>'+desc+' · '+xml(release.release_id)+
    '</description>'+items.join('')+'</channel></rss>';
  await writeFile(data+'feeds/'+aou_id+'.rss',rss);
}

// The data mirror serves HTML as plain text. Serve the bulletin from the web build.
if(data==='dist/data/') {
  const edition='bulletins/'+release.release_id;
  await cp(data+edition,'dist/'+edition,{recursive:true});
}
