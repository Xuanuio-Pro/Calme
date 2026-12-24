import assert from 'node:assert/strict';
import test from 'node:test';

const store = new Map([['access_token', 't']]);
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
globalThis.window ??= new EventTarget();
const { chatAPI } = await import('../api/chat.js');
const { AI_UNAVAILABLE, chatErrorReply, readEvents, sendMessage, toActions } = await import('./chatService.js');

const streamOf = chunks => new ReadableStream({ start(c) { chunks.forEach(chunk => c.enqueue(chunk)); c.close(); } });
const sse = (...events) => new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''));
const done = { type: 'done', content: { recommended_actions: ['OPEN_SOS_MODULE', 'UNKNOWN'] } };

test('events survive any split, including inside a Vietnamese letter', async () => {
    const bytes = new TextEncoder().encode('data: {"type":"token","content":"Chào bạn"}\n\ndata: {"type":"done"}\n\n');
    const seen = [];
    for await (const event of readEvents(streamOf(Array.from(bytes, b => new Uint8Array([b]))))) seen.push(event);
    assert.deepEqual(seen, [{ type: 'token', content: 'Chào bạn' }, { type: 'done' }]);
});

test('a missing conversation is replaced once and the message is sent again', async t => {
    t.mock.method(chatAPI, 'createSession', async () => ({ data: { session_id: 8 } }));
    const urls = [];
    t.mock.method(globalThis, 'fetch', async url => {
        urls.push(String(url));
        return urls.length === 1 ? sse({ type: 'error', content: 'Session not found' }) : sse({ type: 'token', content: 'Chào' }, done);
    });
    let session;
    const answer = await sendMessage(5, 'hi', () => {}, id => { session = id; });
    assert.equal(session, 8);
    assert.match(urls[1], /sessions\/8\//);
    assert.equal(answer.text, 'Chào');
    assert.deepEqual(answer.actions.map(a => a.action), ['emergency-contacts']);
});

test('an interrupted answer is an error, not a finished one', async t => {
    t.mock.method(globalThis, 'fetch', async () => sse({ type: 'token', content: 'Chà' }));
    await assert.rejects(sendMessage(5, 'hi', () => {}, () => {}), { code: 'INTERRUPTED' });
});

test('the server reason is shown when messages come too fast', async t => {
    t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ detail: 'Bạn gửi hơi nhanh.' }), { status: 429 }));
    await assert.rejects(sendMessage(5, 'hi', () => {}, () => {}), error => /^Bạn gửi hơi nhanh\./.test(chatErrorReply(error).text));
});

test('every failure still points to help', () => {
    for (const error of [null, { code: AI_UNAVAILABLE }, new Error('x')]) {
        const reply = chatErrorReply(error);
        assert.match(reply.text, /111/);
        assert.equal(reply.actions[0].action, 'emergency-contacts');
    }
    assert.deepEqual(toActions(undefined), []);
});
