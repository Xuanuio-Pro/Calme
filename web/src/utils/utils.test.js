import assert from 'node:assert/strict';
import test from 'node:test';
import { pushBackHandler, runBackHandler } from './backStack.js';
import { formatDate, initial, severityInfo, statusInfo } from './format.js';
import { recommend } from './recommend.js';

test('back closes the newest sheet first', () => {
    const calls = [];
    const removeA = pushBackHandler(() => calls.push('a'));
    const removeB = pushBackHandler(() => calls.push('b'));
    assert.equal(runBackHandler(), true);
    removeB();
    runBackHandler();
    removeA();
    assert.equal(runBackHandler(), false);
    assert.deepEqual(calls, ['b', 'a']);
});

test('labels fall back for unknown codes and dates never show Invalid Date', () => {
    assert.equal(statusInfo('NEW').label, 'Mới tiếp nhận');
    assert.equal(severityInfo('XYZ').label, 'XYZ');
    assert.equal(formatDate(null), '');
    assert.equal(formatDate('nope'), '');
    assert.equal(initial('Nguyễn Văn An'), 'A');
    assert.equal(initial(''), '?');
});

test('the suggestion follows recorded moods only', () => {
    const day = (mood_value, has_entry = true) => ({ mood_value, has_entry });
    assert.equal(recommend([]), null);
    assert.equal(recommend([day(0, false)]), null);
    assert.equal(recommend([day(20), day(0, false)]).view, 'calmi-chat');
    assert.equal(recommend([day(60)]).view, 'education');
    assert.equal(recommend([day(100)]).view, 'quiz-map');
});
