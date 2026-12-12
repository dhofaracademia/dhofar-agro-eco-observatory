const test=require('node:test');
const assert=require('node:assert/strict');
const handler=require('../api/observations.js');
const {release_id}=require('../app/public/data/latest_release.json');
async function request(query={},method='GET',remoteAddress='localhost'){
  const headers={};
  const response={headers,setHeader(k,v){headers[k]=v},status(code){this.code=code;return this},
    json(body){this.body=body},end(){}};
  await handler({method,query,socket:{remoteAddress}},response);
  assert.equal(headers['X-Evidence-Status'],'provisional / not_validated');
  assert.equal(headers['Access-Control-Allow-Origin'],'*');
  return response;
}
test('release and unit filter, method and error semantics',async()=>{
  const all=await request();
  assert.equal(all.body.release_id,release_id);
  const aou_id=all.body.units[0].aou_id;
  const one=await request({release_id,aou_id});
  assert.deepEqual(one.body.units,[all.body.units[0]]);
  assert.equal(one.headers['X-Release-Id'],release_id);
  assert.equal((await request({},'OPTIONS')).code,204);
  assert.equal((await request({},'POST')).code,405);
  assert.equal((await request({release_id:'unknown'})).code,400);
  assert.equal((await request({aou_id:[aou_id]})).code,400);
  assert.equal((await request({aou_id:'AOU-NJ-999999'})).code,404);
});
test('bounded per-instance request budget',async()=>{
  for(let i=0;i<60;i++) assert.equal((await request({},'OPTIONS','test')).code,204);
  assert.equal((await request({},'GET','test')).code,429);
  assert.equal((await request({},'OPTIONS','other')).code,204);
});
