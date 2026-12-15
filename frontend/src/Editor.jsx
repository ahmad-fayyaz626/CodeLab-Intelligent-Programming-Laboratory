import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api';
import 'monaco-editor/esm/vs/basic-languages/python/python.contribution';
import 'monaco-editor/min/vs/editor/editor.main.css';
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco });

export default function CodeEditor({ code, onChange, theme, readOnly = false, fontSize = 15 }) {
  return <Editor
    height={readOnly ? '230px' : '360px'}
    language="python"
    theme={theme === 'dark' ? 'vs-dark' : 'vs'}
    value={code}
    onChange={(value) => onChange?.(value ?? '')}
    loading={<p className="muted editor-loading" role="status">Loading Python editor…</p>}
    options={{
      readOnly, minimap: { enabled: false }, scrollBeyondLastLine: false,
      wordWrap: 'on', fontSize, fixedOverflowWidgets: true, automaticLayout: true,
      ariaLabel: readOnly ? 'Python example' : 'Python source code',
      padding: { top: 14, bottom: 10 }, tabIndex: 0,
    }}
  />;
}
