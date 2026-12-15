export function restoreDraft(remote, local, starter) {
  const revision = remote?.revision ?? 0;
  const serverCode = remote?.sourceCode ?? starter;
  if (!local || local.source === serverCode) {
    return { source: serverCode, revision, dirty: false, conflict: false };
  }
  return {
    source: local.source, revision,
    dirty: true, conflict: local.revision !== revision,
  };
}
