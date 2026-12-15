import { expect, test } from '@playwright/test';

const password = process.env.CODELAB_DEMO_PASSWORD;

async function login(page, email, credential = password) {
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(credential);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

async function signup(page, { name, email }) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Register', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Account created');
  await login(page, email);
}

async function openSeedLab(page) {
  await page.getByRole('button', { name: /Programming Fundamentals/ }).click();
  await page.getByRole('button', { name: /Python Foundations/ }).click();
  await expect(page.getByRole('heading', { name: 'Python Foundations' })).toBeVisible();
}

async function replacePython(page, code) {
  const input = page.getByRole('textbox', { name: 'Python source code' });
  await input.focus();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText(code);
}

test('student completes the demo and teacher responds live', async ({ browser, baseURL }) => {
  expect(password?.length).toBeGreaterThanOrEqual(12);
  const teacherContext = await browser.newContext({ baseURL });
  const studentContext = await browser.newContext({ baseURL });
  const teacher = await teacherContext.newPage();
  const student = await studentContext.newPage();
  const suffix = Date.now();
  const name = 'Demo student ' + suffix;

  await teacher.addInitScript(() => {
    const NativeEventSource = globalThis.EventSource;
    globalThis.liveStreams = [];
    globalThis.liveEvents = [];
    globalThis.EventSource = class extends NativeEventSource {
      constructor(...args) {
        super(...args);
        globalThis.liveStreams.push(this);
        this.addEventListener('progress.updated', (event) => globalThis.liveEvents.push(JSON.parse(event.data)));
      }
    };
  });
  await login(teacher, 'teacher@codelab.test');
  await openSeedLab(teacher);
  await expect.poll(() => teacher.evaluate(() => globalThis.liveEvents.length)).toBeGreaterThan(0);
  await expect(teacher.getByRole('heading', { name: 'Student progress' })).toBeVisible();
  await expect(teacher.getByRole('heading', { name: 'Help requests' })).toBeVisible();

  await signup(student, { name, email: 'demo-' + suffix + '@codelab.test' });
  await student.getByLabel('Course code').fill('INVALID-CODE');
  await student.getByRole('button', { name: 'Join course' }).click();
  await expect(student.getByRole('alert')).toContainText('Check the course code');
  await student.getByLabel('Course code').fill('PYTHON-DEMO');
  await student.getByRole('button', { name: 'Join course' }).click();
  await student.getByRole('button', { name: /Python Foundations/ }).click();
  await student.getByRole('button', { name: /Trace the loop/ }).click();
  await expect(student.getByText('Their sum is 6.', { exact: false })).toHaveCount(0);
  await student.getByLabel('Your predicted output').fill('6');
  await student.getByRole('button', { name: 'Submit prediction' }).click();
  await expect(student.getByText('Correct prediction · 10/10')).toBeVisible();
  await student.getByRole('button', { name: 'Python Foundations' }).click();

  await student.getByRole('button', { name: /Double the input/ }).click();
  await replacePython(student, 'n = int(input())\nprint(n)');
  await expect(student.getByText('Draft up to date')).toBeVisible();
  await student.reload();
  await expect(student.getByRole('textbox', { name: 'Python source code' })).toBeVisible();
  await expect(student.locator('.view-lines')).toContainText('print(n)');
  await student.getByLabel('Run input').selectOption({ label: 'Public test · 4 → 8' });
  await student.getByRole('button', { name: 'Simulate run' }).click();
  await expect(student.getByText('Simulated result · wrong answer')).toBeVisible();
  await student.getByRole('button', { name: 'Reveal level 1' }).click();
  await expect(student.getByText('Level 1 · rule')).toBeVisible();
  await student.getByRole('button', { name: 'Reveal level 2' }).click();
  await expect(student.getByText('Level 2 · teacher')).toBeVisible();
  await student.getByRole('button', { name: 'Reveal level 3' }).click();
  await expect(student.getByText('Level 3 · teacher')).toBeVisible();
  await student.getByRole('button', { name: 'Dismiss guidance' }).click();
  await student.getByRole('button', { name: 'Show guidance' }).click();
  await expect(student.getByText('Guidance is paused for 30 seconds after dismissal.')).toBeVisible();

  const message = 'I need help with the expression ' + suffix;
  await student.getByLabel('Where are you stuck?').fill(message);
  const beforeHelp = await teacher.evaluate(() => globalThis.liveEvents.length);
  await student.getByRole('button', { name: 'Ask teacher' }).click();
  await expect.poll(() => teacher.evaluate(() => globalThis.liveEvents.length)).toBeGreaterThan(beforeHelp);
  await teacher.evaluate(() => globalThis.liveStreams.forEach((stream) => stream.close()));
  const ticket = teacher.locator('article').filter({ hasText: message });
  await expect(ticket).toBeVisible();
  await ticket.getByLabel('Response to ' + name).fill('Trace the public example first.');
  await ticket.getByRole('button', { name: 'Acknowledge' }).click();
  await expect(ticket.getByText('acknowledged', { exact: true })).toBeVisible();
  await ticket.getByRole('button', { name: 'Resolve' }).click();
  await expect(student.getByText('Trace the public example first.')).toBeVisible();
  await expect(student.getByText('resolved', { exact: true })).toBeVisible();

  await student.getByRole('button', { name: 'Python Foundations' }).click();
  await student.getByRole('button', { name: /Fix the counter/ }).click();
  await replacePython(student, 'n = int(input())\nprint(n + 1)');
  await student.getByRole('button', { name: 'Simulate submission' }).click();
  await expect(student.getByText('Simulated result · accepted')).toBeVisible();
  await expect(teacher.getByRole('row', { name: new RegExp(name) })).toContainText('2/3');

  await student.getByRole('button', { name: 'Use dark theme' }).click();
  await student.setViewportSize({ width: 390, height: 844 });
  await expect(student.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(student.getByRole('heading', { name: 'Teacher help' })).toBeVisible();
  await student.screenshot({ path: test.info().outputPath('student-mobile-dark.png'), fullPage: true });
  await teacher.screenshot({ path: test.info().outputPath('teacher-monitor.png'), fullPage: true });
  await student.keyboard.press('Control+Home');
  await student.getByRole('button', { name: 'Sign out' }).focus();
  await student.keyboard.press('Enter');
  await expect(student.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await teacherContext.close();
  await studentContext.close();
});

test('admin approves an applicant who authors and publishes a lab', async ({ browser, baseURL }) => {
  const adminContext = await browser.newContext({ baseURL });
  const teacherContext = await browser.newContext({ baseURL });
  const admin = await adminContext.newPage();
  const teacher = await teacherContext.newPage();
  const suffix = Date.now();
  const applicant = 'Applicant ' + suffix;
  const email = 'teacher-' + suffix + '@codelab.test';
  await teacher.goto('/');
  await teacher.getByRole('button', { name: 'Create an account' }).click();
  await teacher.getByLabel('Name', { exact: true }).fill(applicant);
  await teacher.getByLabel('Email').fill(email);
  await teacher.getByLabel('Password').fill(password);
  await teacher.getByLabel('Account type').selectOption('teacher');
  await teacher.getByRole('button', { name: 'Register', exact: true }).click();
  await expect(teacher.getByRole('status')).toContainText('Account created');
  await login(teacher, email);
  await expect(teacher.getByRole('heading', { name: 'Awaiting approval' })).toBeVisible();
  await login(admin, 'admin@codelab.test');
  const card = admin.locator('article').filter({ hasText: applicant });
  await card.getByRole('button', { name: 'Approve' }).click();
  await expect(card).toHaveCount(0);
  await teacher.getByRole('button', { name: 'Refresh account status' }).click();
  await teacher.getByLabel('Course title').fill('Browser Course');
  await teacher.getByLabel('Description', { exact: true }).fill('A browser-tested course.');
  await teacher.getByRole('button', { name: 'Create course' }).click();
  await expect(teacher.getByText('Course join code')).toBeVisible();
  await teacher.getByLabel('Lab title').fill('Browser Lab');
  await teacher.getByLabel('Instructions').fill('Write and run a program.');
  await teacher.getByRole('button', { name: 'Create draft' }).click();
  await teacher.getByRole('button', { name: 'Validate lab' }).click();
  await expect(teacher.getByText('Add at least one exercise.')).toBeVisible();
  await teacher.getByLabel('Exercise title').fill('Write a number');
  await teacher.getByLabel('Problem description').fill('Print the number eight.');
  await teacher.getByRole('button', { name: 'Add exercise' }).click();
  await teacher.getByText('Write a number', { exact: true }).click();
  await teacher.getByLabel('Expected output').fill('8');
  await teacher.getByRole('button', { name: 'Add test' }).click();
  await expect(teacher.getByText('Test added.')).toBeVisible();
  await teacher.getByLabel('Hint text').fill('Look at Python print.');
  await teacher.getByRole('button', { name: 'Add hint' }).click();
  await expect(teacher.getByText('Hint added.')).toBeVisible();
  await teacher.getByRole('button', { name: 'Validate lab' }).click();
  await expect(teacher.getByText('Ready to publish.')).toBeVisible();
  await teacher.getByRole('button', { name: 'Publish lab' }).click();
  await expect(teacher.getByRole('heading', { name: 'Published exercises' })).toBeVisible();
  await adminContext.close();
  await teacherContext.close();
});

test('seeded accounts show presentation data in each role', async ({ page }) => {
  async function signOut() {
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  }

  await login(page, 'admin@codelab.test');
  const application = page.locator('article').filter({ hasText: 'Noor Ahmed' });
  await expect(application.getByRole('button', { name: 'Approve' })).toBeVisible();
  await signOut();

  await login(page, 'applicant2@codelab.test');
  await expect(page.getByRole('heading', { name: 'Awaiting approval' })).toBeVisible();
  await signOut();

  await login(page, 'teacher@codelab.test');
  await page.getByRole('button', { name: /Programming Fundamentals/ }).click();
  await expect(page.getByRole('button', { name: /Python Loop Practice/ })).toContainText('draft');
  await page.getByRole('button', { name: /Python Foundations/ }).click();
  await expect(page.getByRole('row', { name: /Maya Chen/ })).toContainText('1/3');
  await expect(page.getByRole('row', { name: /Jordan Wilson/ })).toContainText('0/3');
  await expect(page.locator('article').filter({ hasText: 'Maya Chen' })).toContainText('open');
  await signOut();

  await login(page, 'student@codelab.test');
  await page.getByRole('button', { name: /Programming Fundamentals/ }).click();
  await expect(page.getByRole('button', { name: /Python Loop Practice/ })).toHaveCount(0);
  await page.getByRole('button', { name: /Python Foundations/ }).click();
  await page.getByRole('button', { name: /Double the input/ }).click();
  await expect(page.locator('.view-lines')).toContainText('print(n)');
  await expect(page.getByText('Draft up to date')).toBeVisible();
  await page.getByRole('button', { name: 'Python Foundations' }).click();
  await page.getByRole('button', { name: /Fix the counter/ }).click();
  await expect(page.getByText('Then look at the operator on the last line.', { exact: false })).toBeVisible();
});
