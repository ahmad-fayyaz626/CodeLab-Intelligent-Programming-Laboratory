import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowRight, BookOpen, LogOut, Moon, Sun } from 'lucide-react';
import { all, get, patch, post } from './api.js';
import { Back, Brand, Issue, readForm, Resource } from './components.jsx';
import { useAction, useResource } from './hooks.js';
import { NewLab, TeacherLab } from './Teacher.jsx';
import { Workspace } from './Workspace.jsx';
import './styles.css';

const demo = import.meta.env.DEV && import.meta.env.VITE_CODELAB_DEMO === '1';
const route = () => location.hash.slice(1).split('/').filter(Boolean);
const navigate = (...parts) => { location.hash = parts.length ? '/' + parts.join('/') : ''; };

function Header({ user, theme, setTheme, logout }) {
  return <header className="header"><div className="shell row spread">
    <a href="#" aria-label="CodeLab dashboard"><Brand /></a>
    <div className="row">
      {user && <span className="user"><strong>{user.name}</strong><small>{user.role}</small></span>}
      <button className="icon-button secondary" aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
        onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
        {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
      </button>
      {user && <button className="secondary" onClick={logout}><LogOut size={16} aria-hidden="true" /> Sign out</button>}
    </div>
  </div></header>;
}

function Auth({ onLogin }) {
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const action = useAction();
  return <div className="login-grid">
    <section className="login-intro">
      <BookOpen size={38} aria-hidden="true" />
      <h1>Programming<br />laboratory</h1>
      <p>Work through coding, debugging, and prediction exercises. Reveal guidance at your own pace, or ask your teacher for help.</p>
    </section>
    <section className="card form auth-card">
      <h2>{register ? 'Create an account' : 'Sign in'}</h2>
      <form className="form" onSubmit={(event) => {
        const form = readForm(event);
        void action.run(async () => {
          const credentials = { email: form.get('email'), password: form.get('password') };
          if (register) {
            await post('/auth/register', { ...credentials, name: form.get('name'), role: form.get('role') });
            setRegister(false);
            setMessage('Account created. Teachers need approval before opening the dashboard.');
          } else {
            onLogin(await post('/auth/login', credentials));
          }
        });
      }}>
        {register && <label>Name<input name="name" required maxLength="120" autoComplete="name" /></label>}
        <label>Email<input name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="username" /></label>
        <label>Password<input name="password" type="password" minLength={register ? 12 : undefined} maxLength="128"
          autoComplete={register ? 'new-password' : 'current-password'} key={register ? 'register' : 'login'} required /></label>
        {register && <label>Account type<select name="role"><option value="student">Student</option><option value="teacher">Teacher</option></select></label>}
        <Issue error={action.error} />
        {message && <p className="muted" role="status">{message}</p>}
        <button disabled={action.busy}>{register ? 'Register' : 'Sign in'} <ArrowRight size={16} aria-hidden="true" /></button>
      </form>
      <button className="text-button" onClick={() => { setRegister(!register); setMessage(''); }}>
        {register ? 'Return to sign in' : 'Create an account'}
      </button>
      {demo && !register && <div className="stack demo-accounts">
        <span className="muted">Demo accounts</span>
        <div className="row">{['admin', 'teacher', 'student', 'applicant'].map((role) =>
          <button className="small secondary" key={role} onClick={() => setEmail(role + '@codelab.test')}>{role}</button>)}</div>
      </div>}
    </section>
  </div>;
}

function Admin() {
  const pending = useResource(() => all('/admin/users?role=teacher&status=pending'), 'pending');
  const action = useAction();
  return <section className="stack">
    <div className="page-title"><h1>Teacher approvals</h1><p>Review teacher applications and grant access to course tools.</p></div>
    <Resource value={pending}>{(users) => users.length ? users.map((teacher) =>
      <article className="card row spread" key={teacher.id}>
        <div><h2>{teacher.name}</h2><p className="muted">{teacher.email}</p></div>
        <div className="row">{['rejected', 'approved'].map((decision) =>
          <button disabled={action.busy} className={decision === 'rejected' ? 'secondary' : ''} key={decision}
            onClick={() => action.run(async () => {
              await patch('/admin/teachers/' + teacher.id + '/approval', { decision });
              await pending.refresh();
            })}>{decision === 'approved' ? 'Approve' : 'Reject'}</button>)}</div>
      </article>) : <div className="card muted">No pending teacher applications.</div>}</Resource>
    <Issue error={action.error} />
  </section>;
}

function Courses({ user }) {
  const courses = useResource(() => all('/courses'), 'courses');
  const action = useAction();
  const teacher = user.role === 'teacher';
  return <div className="stack">
    <div className="page-title"><h1>Your courses</h1><p>{teacher ? 'Publish labs and follow student progress.' : 'Join a course to open its published labs.'}</p></div>
    <div className="columns">
      <section className="stack">
        <Resource value={courses}>{(items) => items.length ? items.map((course) =>
          <button className="card-link card" key={course.id} onClick={() => navigate('courses', course.id)}>
            <div><h2>{course.title}</h2><p className="muted">{course.description}</p></div><ArrowRight size={18} aria-hidden="true" />
          </button>) : <div className="card muted">Your courses will appear here.</div>}</Resource>
      </section>
      <form className="card form" onSubmit={(event) => {
        const form = readForm(event);
        const element = event.currentTarget;
        void action.run(async () => {
          if (teacher) {
            const course = await post('/courses', { title: form.get('title'), description: form.get('description') });
            navigate('courses', course.id);
          } else {
            const enrollment = await post('/enrollments/join', { code: form.get('code') });
            navigate('courses', enrollment.courseId);
          }
          element.reset();
        });
      }}>
        <h2>{teacher ? 'Create a course' : 'Join a course'}</h2>
        {teacher ? <>
          <label>Course title<input name="title" maxLength="160" required /></label>
          <label>Description<textarea name="description" required /></label>
        </> : <label>Course code<input name="code" autoComplete="off" minLength="6" maxLength="64" required /></label>}
        <Issue error={action.error} />
        <button disabled={action.busy}>{teacher ? 'Create course' : 'Join course'}</button>
      </form>
    </div>
  </div>;
}

function Course({ course, teacher }) {
  const path = '/courses/' + course.id;
  const labs = useResource(() => all(path + '/labs'), course.id);
  const code = useResource(() => teacher ? get(path + '/join-code') : Promise.resolve(null), course.id);
  const [copied, setCopied] = useState(false);
  return <div className="stack">
    <Back onClick={() => navigate()}>Courses</Back>
    <div className="page-title"><h1>{course.title}</h1><p>{course.description}</p></div>
    {teacher && <Resource value={code}>{({ code: joinCode }) => <div className="card row">
      <strong>Course join code</strong><code>{joinCode}</code>
      <button className="secondary small" onClick={async () => {
        await navigator.clipboard.writeText(joinCode);
        setCopied(true);
      }}>{copied ? 'Copied' : 'Copy code'}</button>
    </div>}</Resource>}
    <div className="columns">
      <section className="stack"><h2>Labs</h2>
        <Resource value={labs}>{(items) => items.length ? items.map((lab) =>
          <button className="card-link card" key={lab.id} onClick={() => navigate('courses', course.id, 'labs', lab.id)}>
            <div><h3>{lab.title}</h3><p className="muted">{lab.instructions}</p></div><span className="tag">{lab.status}</span>
          </button>) : <div className="card muted">No labs available yet.</div>}</Resource>
      </section>
      {teacher && <NewLab course={course} onCreated={(lab) => navigate('courses', course.id, 'labs', lab.id)} />}
    </div>
  </div>;
}

function StudentLab({ lab }) {
  const exercises = useResource(() => all('/labs/' + lab.id + '/exercises'), lab.id);
  return <section className="stack">
    <h2>Exercises</h2>
    <Resource value={exercises}>{(items) => items.length ? items.map((exercise) =>
      <button className="card-link card" key={exercise.id} onClick={() =>
        navigate('courses', lab.courseId, 'labs', lab.id, 'exercises', exercise.id)}>
        <div><h3>{exercise.title}</h3><p className="muted">{exercise.description}</p></div><span className="tag">{exercise.type}</span>
      </button>) : <p className="muted">Exercises will appear once the lab opens.</p>}</Resource>
  </section>;
}

function LabPage({ labId, exerciseId, user, theme, fontSize }) {
  const lab = useResource(() => get('/labs/' + labId), labId);
  const exercise = useResource(() => exerciseId ? get('/exercises/' + exerciseId) : Promise.resolve(null), exerciseId);
  return <Resource value={lab}>{(item) => <div className="stack">
    <Back onClick={() => exerciseId ? navigate('courses', item.courseId, 'labs', item.id) : navigate('courses', item.courseId)}>
      {exerciseId ? item.title : 'Course'}
    </Back>
    {exerciseId && user.role === 'student' ? <Resource value={exercise}>{(task) => <>
      <div className="page-title"><h1>{task.title}</h1><p>{item.title} · {task.marks} marks</p></div>
      <Workspace key={task.id} exercise={task} lab={item} {...{ user, theme, fontSize }} />
    </>}</Resource> : <>
      <div className="page-title"><h1>{item.title}</h1><p>{item.instructions}</p></div>
      {user.role === 'teacher' ? <TeacherLab lab={item} onPublished={lab.refresh} /> : <StudentLab lab={item} />}
    </>}
  </div>}</Resource>;
}

function CoursePage({ id, teacher }) {
  const resource = useResource(() => get('/courses/' + id), id);
  return <Resource value={resource}>{(course) => <Course key={course.id} {...{ course, teacher }} />}</Resource>;
}

function App() {
  const [theme, setTheme] = useState(localStorage.getItem('codelab-theme') ?? 'light');
  const [fontSize, setFontSize] = useState(Number(localStorage.getItem('codelab-font-size') ?? 15));
  const [parts, setParts] = useState(route);
  const [user, setUser] = useState(undefined);
  const action = useAction();
  const [, courseId, , labId, , exerciseId] = parts;

  const refreshUser = () => action.run(async () => {
    setUser(await get('/auth/me').catch((error) => {
      if (error.status === 401) return null;
      throw error;
    }));
  });

  useEffect(() => {
    void refreshUser();
    const handler = () => setParts(route());
    window.addEventListener('hashchange', handler);
    return () => window.removeEventListener('hashchange', handler);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('codelab-theme', theme);
  }, [theme]);
  useEffect(() => {
    localStorage.setItem('codelab-font-size', String(fontSize));
  }, [fontSize]);

  let content;
  if (user === undefined) content = action.error ? <button onClick={refreshUser}>Retry connection</button> : <p role="status">Loading…</p>;
  else if (!user) content = <Auth onLogin={(account) => { navigate(); setUser(account); }} />;
  else if (user.status !== 'approved') content = <section className="card stack">
    <h1>{user.status === 'pending' ? 'Awaiting approval' : 'Access restricted'}</h1>
    <p className="muted">Your account status is {user.status}.</p>
    <button className="secondary" disabled={action.busy} onClick={refreshUser}>Refresh account status</button>
  </section>;
  else if (user.role === 'admin') content = <Admin />;
  else if (labId) content = <LabPage key={labId} {...{ labId, exerciseId, user, theme, fontSize }} />;
  else if (courseId) content = <CoursePage key={courseId} id={courseId} teacher={user.role === 'teacher'} />;
  else content = <Courses user={user} />;

  return <>
    <a className="skip-link" href="#main-content" onClick={(event) => {
      event.preventDefault();
      document.getElementById('main-content').focus();
    }}>Skip to main content</a>
    <Header {...{ user, theme, setTheme }} logout={() => action.run(async () => {
      await post('/auth/logout');
      navigate();
      setUser(null);
    })} />
    <main className="shell main" id="main-content" tabIndex={-1}>
      {exerciseId && user && <div className="preferences row">
        <label>Editor font size <select value={fontSize} onChange={(event) => setFontSize(Number(event.target.value))}>
          {[12, 15, 18, 21, 24].map((size) => <option key={size}>{size}</option>)}
        </select></label>
      </div>}
      <Issue error={action.error} />
      {content}
    </main>
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
