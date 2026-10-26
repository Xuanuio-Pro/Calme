import assert from 'node:assert/strict';
import test from 'node:test';

import { buildMoodNote, MOOD_NOTE_MAX } from './moodNote.js';

test('survey answers are kept in the note', () => {
    assert.equal(
        buildMoodNote('Buồn', { reason: ' Bị điểm kém ', company: 'Bạn thân', sleep: 'Khó ngủ 😫' }),
        'Buồn · Lý do: Bị điểm kém · Chơi với: Bạn thân · Giấc ngủ: Khó ngủ 😫',
    );
});

test('empty answers are skipped', () => {
    assert.equal(buildMoodNote('Vui vẻ', { reason: '  ', company: '', sleep: '' }), 'Vui vẻ');
    assert.equal(buildMoodNote('Vui vẻ'), 'Vui vẻ');
});

test('note never exceeds the backend limit', () => {
    assert.equal(buildMoodNote('Buồn', { reason: 'a'.repeat(1000) }).length, MOOD_NOTE_MAX);
});
