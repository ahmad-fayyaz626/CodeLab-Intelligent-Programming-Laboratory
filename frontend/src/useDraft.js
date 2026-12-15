import { useEffect, useRef, useState } from 'react';
import { get, put } from './api.js';
import { restoreDraft } from './draft.js';

export function useDraft(exercise, user) {
  const base = '/exercises/' + exercise.id + '/drafts/python';
  const key = 'codelab-draft:' + user.id + ':' + exercise.id;
  const [draft, setDraft] = useState(null);
  const [issue, setIssue] = useState(null);
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);
  const current = useRef(null);

  function update(next) {
    current.current = next;
    setDraft(next);
    if (next.dirty) localStorage.setItem(key, JSON.stringify(next));
    else localStorage.removeItem(key);
  }

  async function load(useServer = false) {
    try {
      const remote = await get(base).catch((error) => {
        if (error.code === 'DRAFT_NOT_FOUND') return null;
        throw error;
      });
      const local = useServer ? null : JSON.parse(localStorage.getItem(key) ?? 'null');
      update(restoreDraft(remote, local, exercise.languages[0]?.starterCode ?? ''));
      setIssue(null);
    } catch (error) {
      setIssue(error);
    }
  }

  useEffect(() => { void load(); }, [base, key]);

  async function save() {
    if (!current.current?.dirty || current.current.conflict || saving) return;
    const { source, revision } = current.current;
    setSaving(true);
    try {
      const saved = await put(base, { sourceCode: source, revision });
      update({ ...current.current, revision: saved.revision, dirty: current.current.source !== source });
      setIssue(null);
    } catch (error) {
      if (error.code === 'DRAFT_CONFLICT') update({ ...current.current, conflict: true });
      setIssue(error);
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    if (!draft?.dirty || draft.conflict || saving || issue) return;
    const timer = setTimeout(save, 700);
    return () => clearTimeout(timer);
  }, [draft, retry, issue, saving]);

  const change = (source) => {
    if (current.current && current.current.source !== source) update({ ...current.current, source, dirty: true });
  };
  const retrySave = () => {
    setIssue(null);
    setRetry((number) => number + 1);
  };
  return { draft, issue, saving, change, load, retrySave };
}
