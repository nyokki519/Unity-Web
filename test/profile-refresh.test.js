import test from 'node:test';
import assert from 'node:assert/strict';
import { createQueuedRefresh } from '../public/js/profile-refresh.js';
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return{promise,resolve,reject};}
test('manual refresh during an in-flight poll waits for a second authoritative read',async()=>{
 const first=deferred(),second=deferred();let calls=0;
 const refresh=createQueuedRefresh(()=> (++calls===1?first.promise:second.promise));
 const automatic=refresh(),manual=refresh();assert.equal(calls,1);
 first.resolve({published:false});await new Promise(resolve=>setImmediate(resolve));assert.equal(calls,2);
 second.resolve({published:true});const results=await Promise.all([automatic,manual]);
 assert.deepEqual(results,[{published:true},{published:true}]);
});
test('multiple refresh clicks coalesce into exactly one follow-up read',async()=>{
 const first=deferred(),second=deferred();let calls=0;
 const refresh=createQueuedRefresh(()=> (++calls===1?first.promise:second.promise));
 const results=[refresh(),refresh(),refresh(),refresh()];first.resolve('stale');
 await new Promise(resolve=>setImmediate(resolve));assert.equal(calls,2);
 second.resolve('latest');assert.deepEqual(await Promise.all(results),['latest','latest','latest','latest']);
});
test('a queued manual refresh retries after the active request fails',async()=>{
 const first=deferred();let calls=0;
 const refresh=createQueuedRefresh(async()=>{calls++;if(calls===1)return first.promise;return{published:true};});
 const automatic=refresh(),manual=refresh();first.reject(new Error('temporary network failure'));
 assert.deepEqual(await Promise.all([automatic,manual]),[{published:true},{published:true}]);assert.equal(calls,2);
});
test('a failed refresh without a queued retry rejects instead of reporting success',async()=>{
 const refresh=createQueuedRefresh(async()=>{throw new Error('offline');});
 await assert.rejects(refresh(),/offline/);
});
