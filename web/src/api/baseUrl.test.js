import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveApiBaseUrl } from './baseUrl.js';

test('explicit backend URL overrides local origin and strips trailing slash', () => {
    assert.equal(resolveApiBaseUrl(' http://localhost:18000/ ', new URL('http://localhost:13000')), 'http://localhost:18000');
});
test('local development defaults to port 8000', () => {
    for (const host of ['localhost', '127.0.0.1', '[::1]']) {
        assert.equal(resolveApiBaseUrl('', new URL(`http://${host}:5173`)), `http://${host}:8000`);
    }
});
test('same origin deployment preserves custom port', () => {
    assert.equal(resolveApiBaseUrl('', new URL('https://calmi.example:8443')), 'https://calmi.example:8443');
});
test('server rendering has a default', () => {
    assert.equal(resolveApiBaseUrl(undefined, undefined), 'http://localhost:8000');
});
