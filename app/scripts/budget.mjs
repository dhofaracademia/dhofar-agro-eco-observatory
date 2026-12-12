import {readFileSync,statSync} from 'node:fs';
const html=readFileSync('dist/index.html','utf8');
const main=html.match(/src="[^"]*assets\/(index-[^"]+\.js)"/)?.[1];
if(!main)throw Error('Missing entry');
const bytes=statSync('dist/assets/'+main).size;
console.log({main,bytes});
if(bytes>450000)throw Error('Entry exceeds 450 kB');
const values=process.argv.slice(2).map(f=>JSON.parse(readFileSync(f)).audits['largest-contentful-paint'].numericValue).sort((a,b)=>a-b);
if(values.length){
  console.log({mobileLCP:values});
  if(values.length!==3||!values.every(Number.isFinite)||values[1]>2500)throw Error('Median mobile LCP above 2.5s or unavailable');
}
