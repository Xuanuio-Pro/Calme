import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { buildLibrary, featured } = await import('./educationService.js');
const { booklets } = await import('../data/booklets.js');

const contents = [
    { id: 1, slug: 'quiz-emotions', title: 'Cảm xúc', content_type: 'EXERCISE', topic: 'emotional_regulation' },
    { id: 2, slug: 'practice-breathing', content_type: 'EXERCISE' },
    { id: 3, slug: 'booklet-3', content_type: 'BOOKLET' },
];

test('practice is not listed as a quiz, and booklets join their text by slug', () => {
    const library = buildLibrary(contents, {
        exercises: [{ content_id: 1, score: 40 }, { content_id: 1, score: 80 }, { content_id: 2, score: null }],
        booklets: [{ content_id: 3, progress_percent: 50 }],
    });
    assert.deepEqual(library.quizzes.map(q => [q.id, q.best]), [[1, 80]]);
    assert.equal(library.practice.breathing, 2);
    assert.deepEqual(library.books.map(b => [b.id, b.progress]), [[3, 50]]);
});

test('every booklet has a slug and chapters', () => {
    for (const book of booklets) {
        assert.match(book.slug, /^booklet-\d$/);
        assert.ok(book.chapters.length > 0);
    }
    assert.ok(featured.every(item => item.slug));
});
