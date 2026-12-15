import assert from 'node:assert/strict';
import { test } from 'node:test';
import { restoreDraft } from './draft.js';

test('a new draft uses starter code and revision zero', () => {
  assert.deepEqual(restoreDraft(null, null, 'starter'), {
    source: 'starter', revision: 0, dirty: false, conflict: false,
  });
});

test('unsent changes survive a reload', () => {
  const restored = restoreDraft({ sourceCode: 'old', revision: 1 }, { source: 'new', revision: 1 }, '');
  assert.deepEqual(restored, { source: 'new', revision: 1, dirty: true, conflict: false });
});

test('a competing edit preserves local code without authorizing overwrite', () => {
  const restored = restoreDraft({ sourceCode: 'other', revision: 3 }, { source: 'mine', revision: 2 }, '');
  assert.deepEqual(restored, { source: 'mine', revision: 3, dirty: true, conflict: true });
});
