import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { BookOpen, LifeBuoy, Play, Send } from 'lucide-react';
import { all, get, post } from './api.js';
import { Issue, readForm, Resource, ExecutionNotice } from './components.jsx';
import { useAction, useResource } from './hooks.js';
import { useDraft } from './useDraft.js';

const Editor = lazy(() => import('./Editor.jsx'));

function PythonEditor(props) {
  return <div className="editor"><Suspense fallback={<p className="muted editor-loading">Loading Python editor…</p>}>
    <Editor {...props} />
  </Suspense></div>;
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function awaitResult(kind, id) {
  for (let index = 0; index < 32; index += 1) {
    const path = kind === 'run' ? '/executions/' : '/submissions/';
    const current = await get(path + id);
    const status = current.job?.status ?? current.status;
    if (['completed', 'failed', 'timed_out', 'evaluated'].includes(status)) {
      return {
        status, attempt: current.attempt ?? await get('/attempts/' + current.attemptId),
        score: current.score,
      };
    }
    await wait(450);
  }
  throw new Error('The job is still pending. Retry to check the same job.');
}

function Review({ exercise, user, theme, fontSize, onAttempt }) {
  const storageKey = 'codelab-prediction:' + user.id + ':' + exercise.id;
  const saved = useRef(JSON.parse(localStorage.getItem(storageKey) ?? 'null'));
  const [answer, setAnswer] = useState(saved.current?.body?.output ?? saved.current?.body?.choiceId ?? '');
  const [result, setResult] = useState(saved.current?.result ?? null);
  const action = useAction();
  const output = exercise.question.kind === 'output';

  async function submit() {
    const body = output ? { output: answer } : { choiceId: answer };
    const last = saved.current;
    const key = JSON.stringify(last?.body) === JSON.stringify(body) ? last.key : crypto.randomUUID();
    saved.current = { body, key };
    localStorage.setItem(storageKey, JSON.stringify(saved.current));
    const graded = await post('/exercises/' + exercise.id + '/predictions', body, key);
    saved.current.result = graded;
    localStorage.setItem(storageKey, JSON.stringify(saved.current));
    setResult(graded);
    onAttempt(await get('/attempts/' + graded.submission.attemptId));
  }

  return <section className="card stack">
    <h2>Predict the output</h2>
    <p>{exercise.question.prompt}</p>
    <PythonEditor code={exercise.question.code} theme={theme} readOnly fontSize={fontSize} />
    {result ? <div className="result" role="status">
      <strong>{result.submission.correct ? 'Correct prediction' : 'Prediction graded'} · {result.submission.score}/{exercise.marks}</strong>
      {result.expectedOutput !== null && <pre>{result.expectedOutput}</pre>}
      {result.correctChoiceId && <p>{exercise.question.choices.find((choice) => choice.id === result.correctChoiceId)?.text}</p>}
      <p>{result.explanation}</p>
    </div> : <form className="form" onSubmit={(event) => {
      event.preventDefault();
      void action.run(submit);
    }}>
      {output
        ? <label>Your predicted output<textarea value={answer} className="mono" onChange={(event) => setAnswer(event.target.value)} /></label>
        : <label>Your prediction<select required value={answer} onChange={(event) => setAnswer(event.target.value)}>
          <option value="">Choose an answer</option>
          {exercise.question.choices.map((choice) => <option value={choice.id} key={choice.id}>{choice.text}</option>)}
        </select></label>}
      <button disabled={action.busy}>{action.busy ? 'Grading…' : 'Submit prediction'}</button>
      <Issue error={action.error} />
    </form>}
  </section>;
}

function CodeWorkspace({ exercise, user, theme, fontSize, executionAvailable, runnerReady, onAttempt, onSource }) {
  const saved = useDraft(exercise, user);
  const action = useAction();
  const [result, setResult] = useState(null);
  const [input, setInput] = useState('');
  const [publicTestId, setPublicTestId] = useState('');
  const previous = useRef(null);
  const tests = useResource(() => all('/exercises/' + exercise.id + '/public-tests'), exercise.id);
  const source = saved.draft?.source;
  useEffect(() => { if (source !== undefined) onSource(source); }, [source, onSource]);

  const enqueue = (kind) => action.run(async () => {
    const body = { exerciseId: exercise.id, language: 'python', sourceCode: source };
    if (kind === 'run') Object.assign(body, publicTestId ? { publicTestId } : { customInput: input });
    const signature = JSON.stringify({ kind, body });
    if (previous.current?.signature !== signature) previous.current = { signature, key: crypto.randomUUID() };
    const { key } = previous.current;
    const accepted = await post(kind === 'run' ? '/executions' : '/submissions', body, key);
    const outcome = await awaitResult(kind, accepted.job?.id ?? accepted.id);
    setResult({ ...outcome, executionAvailable });
    if (outcome.attempt.evaluation) onAttempt(outcome.attempt);
    previous.current = null;
  });

  return <section className="card stack">
    <div className="row spread">
      <h2>Python editor</h2>
      <span className="muted" role="status">{saved.saving ? 'Saving…' :
        saved.draft?.conflict ? 'Draft conflict' : saved.draft?.dirty ? 'Stored on this device' :
          saved.draft ? 'Draft up to date' : 'Loading draft…'}</span>
    </div>
    {saved.draft && <PythonEditor code={source} onChange={saved.change} theme={theme} fontSize={fontSize} />}
    <Issue error={saved.issue} retry={saved.draft?.conflict ? undefined : saved.draft ? saved.retrySave : saved.load} />
    {saved.draft?.conflict && <div className="notice stack">
      <span>Another session saved a newer version. Your version is still on this device.</span>
      <div className="row">
        <button className="secondary" onClick={() => navigator.clipboard.writeText(source)}>Copy my version</button>
        <button className="secondary" onClick={() => saved.load(true)}>Load saved version</button>
      </div>
    </div>}
    <Resource value={tests}>{(items) => <label>Run input<select value={publicTestId} onChange={(event) => setPublicTestId(event.target.value)}>
      <option value="">Custom input</option>
      {items.map((test) => <option key={test.id} value={test.id}>Public test · {test.input} → {test.expectedOutput}</option>)}
    </select></label>}</Resource>
    {!publicTestId && <label>Custom input<input value={input} onChange={(event) => setInput(event.target.value)} /></label>}
    <div className="row">
      <button className="secondary" disabled={action.busy || !saved.draft || !runnerReady} onClick={() => enqueue('run')}>
        <Play size={15} aria-hidden="true" /> {executionAvailable ? 'Run code' : 'Simulate run'}
      </button>
      <button disabled={action.busy || !saved.draft || !runnerReady} onClick={() => enqueue('submit')}>
        <Send size={15} aria-hidden="true" /> {executionAvailable ? 'Submit code' : 'Simulate submission'}
      </button>
      {action.busy && <span className="muted" role="status">Waiting for the execution job…</span>}
    </div>
    <Issue error={action.error} />
    {result && <div className="result stack" aria-live="polite">
      <strong>{result.executionAvailable ? 'Judge0 result' : 'Simulated result'} · {
        (result.attempt.evaluation?.outcome ?? result.status).replaceAll('_', ' ')
      }</strong>
      {result.attempt.sourceCode !== source && <p className="muted">This result refers to an earlier source snapshot.</p>}
      {result.attempt.evaluation && <>
        <p>{result.attempt.evaluation.diagnostic}</p>
        {result.attempt.evaluation.totalTests > 0 && <p>{result.attempt.evaluation.passedTests}/{result.attempt.evaluation.totalTests} tests passed</p>}
        {result.score != null && <p>Score {result.score}/{exercise.marks}</p>}
        {result.attempt.evaluation.stdout && <pre>{result.attempt.evaluation.stdout}</pre>}
        {result.attempt.evaluation.publicResults.map((test) => <p key={test.testId}>
          Public test · expected {test.expectedOutput} · received {test.actualOutput || '∅'}
        </p>)}
      </>}
    </div>}
  </section>;
}

function Guidance({ exercise, lab, attempt, setAttempt, source }) {
  const action = useAction();
  const [hidden, setHidden] = useState(false);
  const match = attempt && (exercise.type === 'comprehension' || attempt.sourceCode === source);
  const guidance = useResource(
    () => match ? get('/exercises/' + exercise.id + '/assistance?attemptId=' + attempt.id) : Promise.resolve(null),
    match ? attempt.id : 'no-attempt',
  );
  const policy = exercise.policy ?? lab.policy;
  const state = match && guidance.data?.attemptId === attempt?.id ? guidance.data : null;

  const prepare = () => action.run(async () => {
    const initial = await post('/exercises/' + exercise.id + '/initial-attempt',
      exercise.type === 'comprehension' ? { sourceCode: null, language: null } :
        { sourceCode: source, language: 'python' }, crypto.randomUUID());
    setHidden(false);
    setAttempt(initial);
  });

  return <section className="card stack">
    <h2><BookOpen size={19} aria-hidden="true" /> Progressive guidance</h2>
    {state?.suggested && !hidden && <p>Consider requesting a hint for this attempt.</p>}
    {!hidden && state?.revealedHints.map((hint) => <article className="hint" key={hint.id}>
      <strong>Level {hint.level} · {hint.source}</strong><p>{hint.text}</p>
    </article>)}
    {!policy.maxLevel && <p className="muted">Hints are disabled for this exercise.</p>}
    {!!policy.maxLevel && !match && <button className="secondary" disabled={action.busy ||
      (source === undefined && exercise.type !== 'comprehension')} onClick={prepare}>Start guidance</button>}
    {!hidden && !!state?.nextLevel && <button className="secondary" disabled={action.busy} onClick={() => action.run(async () => {
      await post('/assistance/requests', {
        exerciseId: exercise.id, attemptId: attempt.id, requestedLevel: state.nextLevel,
      }, crypto.randomUUID());
      await guidance.refresh();
    })}>Reveal level {state.nextLevel}</button>}
    {hidden && <button className="secondary" onClick={() => {
      setHidden(false);
      void guidance.refresh();
    }}>Show guidance</button>}
    {!hidden && state?.revealedHints.length > 0 && <button className="text-button" disabled={action.busy} onClick={() => action.run(async () => {
      await post('/assistance/dismiss', { attemptId: attempt.id });
      setHidden(true);
      await guidance.refresh();
    })}>Dismiss guidance</button>}
    {!hidden && state?.reason && <p className="muted">{state.reason}</p>}
    <Issue error={action.error ?? guidance.error} retry={guidance.error ? guidance.refresh : undefined} />
  </section>;
}

function StudentHelp({ exercise, lab }) {
  const action = useAction();
  const requests = useResource(() => all('/help-requests?labId=' + lab.id), lab.id,
    { labId: lab.id, interval: 3000 });
  const relevant = requests.data?.filter((item) => item.exerciseId === exercise.id) ?? [];
  return <section className="card stack">
    <h2><LifeBuoy size={19} aria-hidden="true" /> Teacher help</h2>
    <Issue error={requests.error} retry={requests.refresh} />
    {relevant.map((item) => <article className="help-ticket" key={item.id}>
      <span className="tag">{item.status}</span><p>{item.message}</p>
      {item.response && <p><strong>Teacher response</strong><br />{item.response}</p>}
    </article>)}
    {!relevant.some(({ status }) => status !== 'resolved') && <form className="form" onSubmit={(event) => {
      const form = readForm(event);
      const element = event.currentTarget;
      void action.run(async () => {
        await post('/help-requests', { exerciseId: exercise.id, labId: lab.id, message: form.get('message') }, crypto.randomUUID());
        element.reset();
        await requests.refresh();
      });
    }}>
      <label>Where are you stuck?<textarea name="message" maxLength="2000" required /></label>
      <button className="secondary" disabled={action.busy}>Ask teacher</button>
      <Issue error={action.error} />
    </form>}
  </section>;
}

export function Workspace({ exercise, lab, user, theme, fontSize }) {
  const [attempt, setAttempt] = useState(null);
  const [source, setSource] = useState();
  const health = useResource(() => get('/health'), 'execution-service');
  const executionAvailable = Boolean(health.data?.executionAvailable);
  return <div className="stack">
    <Issue error={health.error} retry={health.refresh} />
    {health.data && <ExecutionNotice executionAvailable={executionAvailable} />}
    <div className="workspace-grid">
      <div className="stack">
        <section className="card stack"><div className="row spread">
          <h2>Problem</h2><span className="tag">{exercise.type}</span>
        </div><p className="prose-copy">{exercise.description}</p></section>
        {exercise.type === 'comprehension'
          ? <Review {...{ exercise, user, theme, fontSize }} onAttempt={setAttempt} />
          : <CodeWorkspace {...{ exercise, user, theme, fontSize, executionAvailable }}
              runnerReady={Boolean(health.data)} onAttempt={setAttempt} onSource={setSource} />}
      </div>
      <aside className="stack">
        <Guidance {...{ exercise, lab, attempt, setAttempt, source }} />
        <StudentHelp {...{ exercise, lab }} />
      </aside>
    </div>
  </div>;
}
