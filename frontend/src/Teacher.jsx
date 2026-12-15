import { useState } from 'react';
import { all, get, patch, post, put } from './api.js';
import { Issue, readForm, Resource, ExecutionNotice } from './components.jsx';
import { useAction, useResource } from './hooks.js';

export function NewLab({ course, onCreated }) {
  const action = useAction();
  return <form className="card form" onSubmit={(event) => {
    const form = readForm(event);
    void action.run(async () => {
      const maxLevel = Number(form.get('maxLevel'));
      const lab = await post('/courses/' + course.id + '/labs', {
        title: form.get('title'), instructions: form.get('instructions'),
        learningObjectives: [], opensAt: null, closesAt: null,
        policy: { maxLevel, mode: maxLevel ? 'progressive' : 'disabled', maxGenerations: 0, suggestAfterFailures: 3 },
      });
      onCreated(lab);
    });
  }}>
    <h2>Create a lab</h2>
    <label>Lab title<input name="title" required /></label>
    <label>Instructions<textarea name="instructions" required /></label>
    <label>Maximum hint level<select name="maxLevel" defaultValue="4">
      {[0, 1, 2, 3, 4].map((level) => <option key={level} value={level}>{level}</option>)}
    </select></label>
    <Issue error={action.error} />
    <button disabled={action.busy}>Create draft</button>
  </form>;
}

function NewExercise({ labId, position, onCreated }) {
  const [type, setType] = useState('coding');
  const action = useAction();
  const prediction = type === 'comprehension';
  return <form className="card form" onSubmit={(event) => {
    const element = event.currentTarget;
    const form = readForm(event);
    void action.run(async () => {
      await post('/labs/' + labId + '/exercises', {
        title: form.get('title'), description: form.get('description'), type, position,
        marks: Number(form.get('marks')), examples: [], policy: null,
        languages: prediction ? [] : [{ language: 'python', starterCode: form.get('code') }],
        question: prediction ? { prompt: form.get('prompt'), code: form.get('code'), kind: 'output',
          language: 'python', choices: [] } : null,
      });
      element.reset();
      onCreated();
    });
  }}>
    <h2>Add exercise</h2>
    <div className="form-grid">
      <label>Exercise title<input name="title" required /></label>
      <label>Exercise type<select value={type} onChange={(e) => setType(e.target.value)}>
        <option value="coding">Coding</option><option value="debugging">Debugging</option>
        <option value="comprehension">Comprehension</option>
      </select></label>
    </div>
    <label>Problem description<textarea name="description" required /></label>
    {prediction && <label>Prediction question<input name="prompt" required /></label>}
    <label>{prediction ? 'Read-only Python example' : 'Python starter code'}
      <textarea className="mono" name="code" required={type !== 'coding'} />
    </label>
    <label>Marks<input name="marks" type="number" min="0" defaultValue="10" required /></label>
    <Issue error={action.error} />
    <button disabled={action.busy}>Add exercise</button>
  </form>;
}

function ExerciseConfiguration({ exercise, maxLevel }) {
  const action = useAction();
  const [message, setMessage] = useState('');
  const path = '/exercises/' + exercise.id;
  const prediction = exercise.type === 'comprehension';
  const tests = useResource(() => prediction
    ? get(path + '/answer-key').catch((error) => {
      if (error.status === 404) return null;
      throw error;
    })
    : all(path + '/tests'), exercise.id);
  const hints = useResource(() => all(path + '/teacher-hints'), exercise.id);
  return <details className="card">
    <summary><strong>{exercise.title}</strong> <span className="tag">{exercise.type}</span></summary>
    <div className="configuration">
      <form className="form" onSubmit={(event) => {
        const form = readForm(event);
        void action.run(async () => {
          if (prediction) {
            await put(path + '/answer-key', {
              expectedOutput: form.get('expectedOutput'), explanation: form.get('explanation'), correctChoiceId: null,
            });
          } else {
            await post(path + '/tests', {
              input: form.get('input'), expectedOutput: form.get('expectedOutput'),
              visibility: form.get('visibility'), weight: Number(form.get('weight')),
            });
          }
          setMessage(prediction ? 'Answer key saved.' : 'Test added.');
          void tests.refresh();
        });
      }}>
        <h3>{prediction ? 'Answer key' : 'Test cases'}</h3>
        {Array.isArray(tests.data) && tests.data.map((test) =>
          <span key={test.id} className="muted">{test.visibility} · {test.input} → {test.expectedOutput}</span>)}
        <Issue error={tests.error} retry={tests.refresh} />
        {!prediction && <label>Test input<textarea name="input" /></label>}
        <label>Expected output<textarea name="expectedOutput" defaultValue={tests.data?.expectedOutput ?? ''}
          key={tests.data?.expectedOutput ?? 'blank'} /></label>
        {prediction
          ? <label>Explanation<textarea name="explanation" defaultValue={tests.data?.explanation ?? ''}
              key={tests.data?.explanation ?? 'blank'} required /></label>
          : <div className="form-grid">
            <label>Visibility<select name="visibility"><option>public</option><option>hidden</option></select></label>
            <label>Weight<input type="number" name="weight" min="0.01" step="0.01" defaultValue="1" required /></label>
          </div>}
        <button disabled={action.busy}>{prediction ? 'Save answer key' : 'Add test'}</button>
      </form>
      {!prediction && maxLevel > 0 && <form className="form" onSubmit={(event) => {
        const element = event.currentTarget;
        const form = readForm(event);
        void action.run(async () => {
          await post(path + '/teacher-hints', { level: Number(form.get('level')), text: form.get('text'), diagnosticCode: null });
          element.reset();
          setMessage('Hint added.');
          void hints.refresh();
        });
      }}>
        <h3>Teacher hints</h3>
        {hints.data?.map((hint) => <span key={hint.id} className="muted">Level {hint.level} · {hint.text}</span>)}
        <Issue error={hints.error} retry={hints.refresh} />
        <label>Hint level<input type="number" name="level" min="1" max={maxLevel} defaultValue="1" required /></label>
        <label>Hint text<textarea name="text" required /></label>
        <button disabled={action.busy}>Add hint</button>
      </form>}
      <p role="status">{message}</p>
      <Issue error={action.error} />
    </div>
  </details>;
}

export function TeacherLab({ lab, onPublished }) {
  const exercises = useResource(() => all('/labs/' + lab.id + '/exercises'), lab.id);
  const action = useAction();
  const [preview, setPreview] = useState(null);
  if (lab.status !== 'draft') return <Monitor lab={lab} exercises={exercises} />;
  return <div className="columns">
    <section className="stack">
      <section className="card stack">
        <h2>Draft exercises</h2>
        <p className="muted">Maximum hint level {lab.policy.maxLevel}</p>
        <Resource value={exercises}>{(items) => items.length
          ? items.map((exercise) => <ExerciseConfiguration key={exercise.id} exercise={exercise} maxLevel={lab.policy.maxLevel} />)
          : <p className="muted">Add an exercise to get started.</p>}</Resource>
        <div className="row">
          <button className="secondary" disabled={action.busy} onClick={() => action.run(async () =>
            setPreview(await post('/labs/' + lab.id + '/validate')))}>Validate lab</button>
          <button disabled={action.busy} onClick={() => action.run(async () =>
            onPublished(await post('/labs/' + lab.id + '/publish')))}>Publish lab</button>
        </div>
        {preview && <div role="status">{preview.valid ? 'Ready to publish.' :
          <ul>{preview.issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}</div>}
        <Issue error={action.error} />
      </section>
    </section>
    <NewExercise labId={lab.id} position={exercises.data?.length ?? 0} onCreated={() => {
      setPreview(null);
      void exercises.refresh();
    }} />
  </div>;
}

function HelpReply({ item, refresh }) {
  const action = useAction();
  return <article className="help-ticket">
    <div className="row spread"><strong>{item.student.name}</strong><span className="tag">{item.status}</span></div>
    <p>{item.message}</p>
    {item.response && <p className="muted">Response · {item.response}</p>}
    {item.status !== 'resolved' && <form className="form" onSubmit={(event) => {
      const status = event.nativeEvent.submitter.value;
      const form = readForm(event);
      const response = form.get('response').trim();
      void action.run(async () => {
        await patch('/help-requests/' + item.id, { status, ...(response && { response }) });
        await refresh();
      });
    }}>
      <label>Response to {item.student.name}<textarea name="response" maxLength="2000" /></label>
      <div className="row">
        {item.status === 'open' && <button name="status" value="acknowledged" className="secondary" disabled={action.busy}>Acknowledge</button>}
        <button name="status" value="resolved" disabled={action.busy}>Resolve</button>
      </div>
    </form>}
    <Issue error={action.error} />
  </article>;
}

function Monitor({ lab, exercises }) {
  const health = useResource(() => get('/health'), 'execution-service');
  const snapshot = useResource(async () => {
    const [progress, help] = await Promise.all([
      all('/labs/' + lab.id + '/progress'), all('/help-requests?labId=' + lab.id),
    ]);
    return { progress, help };
  }, lab.id, { labId: lab.id, interval: 3000 });
  return <div className="stack">
    <ExecutionNotice executionAvailable={health.data?.executionAvailable} />
    <div className="columns">
      <section className="card stack">
        <h2>Student progress</h2>
        <Resource value={snapshot}>{({ progress }) => progress.length ? <div className="table-wrap"><table>
          <thead><tr><th>Student</th><th>Completed</th><th>Attempts</th><th>Hints</th></tr></thead>
          <tbody>{progress.map((item) => <tr key={item.student.id}>
            <td>{item.student.name}</td><td>{item.completedExercises}/{item.totalExercises}</td>
            <td>{item.attemptCount}</td><td>{item.hintCount}</td>
          </tr>)}</tbody>
        </table></div> : <p className="muted">Progress appears when students join the course.</p>}</Resource>
        <h3>Published exercises</h3>
        <Resource value={exercises}>{(items) => items.map((item) =>
          <div className="row spread detail-row" key={item.id}><span>{item.title}</span><span className="tag">{item.type}</span></div>)}</Resource>
      </section>
      <section className="card stack">
        <h2>Help requests</h2>
        <Resource value={snapshot}>{({ help }) => help.length
          ? help.map((item) => <HelpReply key={item.id} item={item} refresh={snapshot.refresh} />)
          : <p className="muted">No student has requested help yet.</p>}</Resource>
      </section>
    </div>
  </div>;
}
