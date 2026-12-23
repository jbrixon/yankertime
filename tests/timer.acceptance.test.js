import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const site = new URL('../docs/', import.meta.url);

async function visit(scenario) {
  const profile = await mkdtemp(join(tmpdir(), 'yankertime-test-'));
  const server = createServer(async (request, response) => {
    const path = new URL(request.url, 'http://localhost').pathname;
    try {
      const content = await readFile(new URL(`.${path === '/' ? '/index.html' : path}`, site));
      response.setHeader('Content-Type', path.endsWith('.js') ? 'text/javascript' : path.endsWith('.css') ? 'text/css' : 'text/html');
      response.end(path === '/' ? content.toString().replace('</body>', `<script type="module">
        try {
        document.body.dataset.result = btoa(JSON.stringify(await (async () => { ${scenario} })()));
        } catch (error) { document.body.dataset.error = error.message; }
      </script></body>`) : content);
    } catch {
      response.writeHead(404).end();
    }
  });
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const { stdout } = await run(process.env.CHROME_BIN || 'google-chrome', [
      '--headless', '--no-sandbox', '--disable-gpu', `--user-data-dir=${profile}`,
      '--dump-dom', '--virtual-time-budget=1000', `http://127.0.0.1:${server.address().port}/`,
    ], { timeout: 15000 });
    const result = stdout.match(/data-result="([^"]+)"/);
    assert.ok(result, stdout.match(/data-error="([^"]+)"/)?.[1] || 'The browser scenario should finish successfully');
    return JSON.parse(Buffer.from(result[1], 'base64').toString());
  } finally {
    await new Promise(resolve => server.close(resolve));
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  }
}

for (const workout of [false, true]) {
  test(`${workout ? 'workout' : 'normal'} timer should show the countdown only after starting and hide it again on reset`, async () => {
    const result = await visit(`
      document.getElementById('timer-tab').click();
      if (${workout}) document.getElementById('workout-switch').click();
      const readout = () => ({
        digits: document.querySelector('.digits').checkVisibility(),
        units: document.querySelector('.units').checkVisibility(),
        progress: document.querySelector('.second-track').checkVisibility(),
        editing: document.getElementById('duration-form').checkVisibility(),
      });
      const beforeStart = readout();
      document.querySelector('[data-duration="600"]').click();
      const afterPreset = readout();
      document.getElementById('duration-minutes').value = '12';
      document.getElementById('duration-minutes').dispatchEvent(new Event('input'));
      const afterEditing = readout();
      document.getElementById('toggle').click();
      const running = readout();
      await new Promise(resolve => setTimeout(resolve, 50));
      document.getElementById('toggle').click();
      const paused = readout();
      document.getElementById('toggle').click();
      const resumed = readout();
      document.getElementById('stopwatch-tab').click();
      document.getElementById('timer-tab').click();
      const afterReturning = readout();
      document.getElementById('reset').click();
      return { beforeStart, afterPreset, afterEditing, running, paused, resumed, afterReturning, reset: readout() };
    `);

    const editing = { digits: false, units: false, progress: false, editing: true };
    const started = { digits: true, units: true, progress: true, editing: false };
    assert.deepEqual(result, {
      beforeStart: editing, afterPreset: editing, afterEditing: editing,
      running: started, paused: started, resumed: started, afterReturning: started, reset: editing,
    });
  });
}

test('stopwatch should show its readout before starting and after reset', async () => {
  const result = await visit(`
    const beforeStart = document.querySelector('.digits').checkVisibility();
    document.getElementById('timer-tab').click();
    document.getElementById('stopwatch-tab').click();
    const afterReturning = document.querySelector('.digits').checkVisibility();
    document.getElementById('toggle').click();
    document.getElementById('reset').click();
    return { beforeStart, afterReturning, afterReset: document.querySelector('.digits').checkVisibility() };
  `);

  assert.deepEqual(result, { beforeStart: true, afterReturning: true, afterReset: true });
});

test('right over preset should select 150 minutes and support starting and resetting the timer', async () => {
  const result = await visit(`
    document.getElementById('timer-tab').click();
    const chip = [...document.querySelectorAll('[data-duration]')].find(button => button.textContent === 'I’ll be right over');
    chip.click();
    const duration = ['hours', 'minutes', 'seconds'].map(unit => document.getElementById('duration-' + unit).value);
    const selected = chip.classList.contains('active');
    document.getElementById('toggle').click();
    const running = document.getElementById('action-label').textContent;
    const editingWhileRunning = !document.getElementById('duration-form').hidden;
    document.getElementById('reset').click();
    return { duration, selected, running, editingWhileRunning,
      resetTime: ['hours', 'minutes', 'seconds'].map(unit => document.getElementById(unit).textContent) };
  `);

  assert.deepEqual(result, {
    duration: ['2', '30', '0'], selected: true, running: 'Pause', editingWhileRunning: false,
    resetTime: ['02', '30', '00'],
  });
});

test('right over preset should be hidden in workout mode and retain the normal timer selection on return', async () => {
  const result = await visit(`
    document.getElementById('timer-tab').click();
    const chip = [...document.querySelectorAll('[data-duration]')].find(button => button.textContent === 'I’ll be right over');
    chip.click();
    document.getElementById('workout-switch').click();
    const visibleInWorkout = chip.checkVisibility();
    document.querySelector('[data-duration="600"]').click();
    document.getElementById('workout-switch').click();
    return { visibleInWorkout, visibleNormally: chip.checkVisibility(), selected: chip.classList.contains('active'),
      time: ['hours', 'minutes', 'seconds'].map(unit => document.getElementById(unit).textContent) };
  `);

  assert.deepEqual(result, {
    visibleInWorkout: false, visibleNormally: true, selected: true, time: ['02', '30', '00'],
  });
});

test('right over preset should share selection behavior with numeric presets and stay hidden on the stopwatch', async () => {
  const result = await visit(`
    const chip = [...document.querySelectorAll('[data-duration]')].find(button => button.textContent === 'I’ll be right over');
    const visibleOnStopwatch = chip.checkVisibility();
    document.getElementById('timer-tab').click();
    chip.click();
    const numeric = document.querySelector('[data-duration="600"]');
    numeric.click();
    return { visibleOnStopwatch, rightOverSelected: chip.classList.contains('active'),
      numericSelected: numeric.classList.contains('active'), minutes: document.getElementById('duration-minutes').value };
  `);

  assert.deepEqual(result, { visibleOnStopwatch: false, rightOverSelected: false, numericSelected: true, minutes: '10' });
});
