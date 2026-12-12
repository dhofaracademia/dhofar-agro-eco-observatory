// Public, read-only observations. Only packaged release files can be read.
const {readFile} = require('node:fs/promises');
const {join} = require('node:path');
const {isIP} = require('node:net');
const latest = require('../app/public/data/latest_release.json').release_id;
const limit = 60;
const buckets = new Map();

function allowed(req) {
  const trusted = process.env.VERCEL === '1' && req.headers?.['x-vercel-forwarded-for'];
  const address = typeof trusted === 'string' && isIP(trusted) ? trusted : req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  if (buckets.size >= 4096) {
    for (const [key, value] of buckets) if (value.expiry <= now) buckets.delete(key);
    if (!buckets.has(address) && buckets.size >= 4096) return false;
  }
  const bucket = buckets.get(address);
  if (!bucket || now >= bucket.expiry) {
    buckets.set(address,{expiry:now + 60000, count:1});
    return true;
  }
  return ++bucket.count <= limit;
}

module.exports = async function observations(req,res) {
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Access-Control-Allow-Methods','GET, OPTIONS');
  res.setHeader('Access-Control-Expose-Headers','X-Evidence-Status, X-Release-Id, Retry-After');
  res.setHeader('X-Evidence-Status','provisional / not_validated');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  const error=(status,code)=>res.status(status).json({error:code});
  if (!allowed(req)) {
    res.setHeader('Retry-After','60');
    return error(429,'rate_limited');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') {
    res.setHeader('Allow','GET, OPTIONS');
    return error(405,'method_not_allowed');
  }
  const {release_id=latest,aou_id,...other}=req.query || {};
  if (Object.keys(other).length || typeof release_id!=='string' ||
      !/^\d{8}T\d{6}Z(?:-[a-f0-9]{8})?$/.test(release_id) ||
      (aou_id!==undefined && (typeof aou_id!=='string'||!/^AOU-NJ-\d{6}$/.test(aou_id)))) {
    return error(400,'invalid_query');
  }
  try {
    const file=join(process.cwd(),'app/public/data/releases',release_id,'aou/aou_observations.json');
    const data=JSON.parse(await readFile(file,'utf8'));
    if(data.release_id!==release_id) return error(409,'release_mismatch');
    const units=data.units.filter(u=>!aou_id||aou_id===u.aou_id).map(u=>({
      aou_id:u.aou_id, decision_tier:1, prohibited:["enforcement","subsidies","disputes"],
      observations:u.observations.map(({date,ndvi,ndmi,ndvi_iqr,ndmi_iqr,valid_pixels,footprint_pixels,green_pixels,green_fraction,product_id,tile,ag_class,assessability,observation_role})=>
        ({date,ndvi,ndmi,ndvi_iqr,ndmi_iqr,valid_pixels,footprint_pixels,green_pixels,green_fraction,product_id,tile,ag_class,assessability,observation_role})),
    }));
    if(!units.length) return error(404,'unit_not_found');
    res.setHeader('X-Release-Id',release_id);
    return res.status(200).json({release_id,provisional:true,validation:'not_validated',source:'satellite_only',units});
  } catch(e) {
    return e.code==='ENOENT' ? error(404,'release_not_found') : error(503,'unavailable');
  }
};
