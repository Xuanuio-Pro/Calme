import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

const data = new Map();
globalThis.localStorage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key,value) => data.set(key,String(value)),
    removeItem: key => data.delete(key),
    key: index => [...data.keys()][index] ?? null,
    get length() { return data.size; },
};
let refreshes = 0;
let mode = 'normal';
const server = http.createServer(async (req,res) => {
    for await (const chunk of req) { /* consume request */ }
    res.setHeader('Content-Type','application/json');
    if (req.url === '/api/v1/auth/refresh') {
        refreshes++;
        await new Promise(resolve => setTimeout(resolve,40));
        if (mode === 'revoked') { res.statusCode=401; res.end('{"detail":"revoked"}'); return; }
        if (mode === 'offline') { res.statusCode=503; res.end('{"detail":"unavailable"}'); return; }
        res.end(JSON.stringify({data:{access_token:'new',refresh_token:'new-refresh',user:{id:1}}})); return;
    }
    if (req.url === '/api/v1/auth/login') { res.statusCode=401; res.end('{"detail":"Wrong password"}'); return; }
    if (req.url === '/api/v1/auth/logout') { res.end('{"data":null}'); return; }
    if (req.headers.authorization !== 'Bearer new') { res.statusCode=401; res.end('{"detail":"expired"}'); return; }
    res.end('{"data":{"ok":true}}');
});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const url = `http://127.0.0.1:${server.address().port}`;
globalThis.window = { location:{protocol:'http:',hostname:'example.test',origin:url}, dispatchEvent(){} };
const { apiClient, startSession, clearSession, refreshSession, endSession, authenticatedFetch } = await import('./client.js');

test('Concurrent 401s share one refresh and retry with new token', async () => {
    mode='normal';refreshes=0;startSession('old','refresh');
    const responses=await Promise.all([apiClient.get('/protected'),apiClient.get('/protected')]);
    assert.equal(refreshes,1);
    assert.ok(responses.every(r=>r.data.ok));
    assert.equal(localStorage.getItem('refresh_token'),'new-refresh');
});
test('Invalid login never refreshes or clears another active session',async()=>{
    const before=refreshes;
    await assert.rejects(apiClient.post('/api/v1/auth/login',{}),/Wrong password/);
    assert.equal(refreshes,before);
    assert.equal(localStorage.getItem('access_token'),'new');
});
test('Revoked refresh clears credentials; temporary service failure preserves them',async()=>{
    mode='revoked';startSession('old','refresh');
    await assert.rejects(apiClient.get('/protected'));
    assert.equal(localStorage.getItem('access_token'),null);
    mode='offline';startSession('old','refresh');
    await assert.rejects(apiClient.get('/protected'));
    assert.equal(localStorage.getItem('refresh_token'),'refresh');
});
test('Pending refresh cannot resurrect a cleared session',async()=>{
    mode='normal';startSession('old','refresh');
    const pending=refreshSession();clearSession();
    await assert.rejects(pending);
    assert.equal(localStorage.getItem('access_token'),null);
});
test('Logout revokes latest rotated token and clears private history',async()=>{
    mode='normal';startSession('old','refresh');
    localStorage.setItem('anonymous_letters:1','private');
    const pending=refreshSession();
    await endSession();await pending;
    assert.equal(localStorage.getItem('access_token'),null);
    assert.equal(localStorage.getItem('anonymous_letters:1'),null);
});
test('Streaming fetch refreshes once and rejects a third-party origin', async () => {
    mode='normal';refreshes=0;startSession('old','refresh');
    const response=await authenticatedFetch(url+'/protected');
    assert.equal(response.status,200);
    assert.equal(refreshes,1);
    await assert.rejects(authenticatedFetch('https://external.example/data'),/origin/);
});
test.after(()=>new Promise(resolve=>server.close(resolve)));
