import { SlowClock, formatTime } from './clock.js';

const $ = id => document.getElementById(id);
const now = () => performance.now();
const clocks = {
  normal: {
    stopwatch: new SlowClock({ now }),
    timer: new SlowClock({ now, duration: 300 }),
  },
  workout: {
    stopwatch: new SlowClock({ now, rate: 1.9 }),
    timer: new SlowClock({ now, duration: 300, rate: 1.9 }),
  },
};
let mode = 'stopwatch';
let pace = 'normal';
const fields = ['duration-hours', 'duration-minutes', 'duration-seconds'].map($);
let audio;

const activeClock = () => clocks[pace][mode];
const timerName = () => pace === 'workout' ? 'Workout timer' : 'Timer';

function render() {
  const clock = activeClock();
  const countdown = clock.duration !== null;
  const value = countdown ? Math.ceil(clock.value) : Math.floor(clock.value);
  const parts = formatTime(value).split(':');
  ['hours', 'minutes', 'seconds'].forEach((id, index) => $(id).textContent = parts[index]);
  $('action-label').textContent = clock.running ? 'Pause' : clock.elapsedMs > 0 && !clock.complete ? 'Resume' : `Start ${mode}`;
  $('action-icon').innerHTML = clock.running ? '<path d="M8 5h3v14H8ZM15 5h3v14h-3Z"/>' : '<path d="m9 5 10 7-10 7Z"/>';
  $('toggle').disabled = countdown && (clock.complete || !fields.every(field => field.validity.valid && field.value !== ''));
  $('status').textContent = pace === 'workout'
    ? clock.complete ? 'Workout done. That was quick.' : clock.running ? 'The Yanker’s workout: 1.9× faster.' : clock.elapsedMs > 0 ? 'Workout paused.' : countdown ? 'Set the time the Yanker claims he’ll work out.' : 'Time the Yanker’s workout at 1.9× speed.'
    : clock.complete ? 'Time’s up. Nicely unhurried.' : clock.running ? 'You’re on yankertime.' : clock.elapsedMs > 0 ? 'Paused. There’s no hurry.' : 'A little more time, just for you.';
  $('real-time').innerHTML = `Real time elapsed <strong>${formatTime(clock.elapsedMs / 1000)}</strong>`;
  $('second-progress').style.width = `${(clock.elapsedMs * clock.rate / 1000 % 1) * 100}%`;
  const editing = countdown && clock.elapsedMs === 0 && !clock.running;
  $('clock-display').hidden = editing;
  $('duration-form').hidden = !editing;
  $('right-over-preset').hidden = pace === 'workout';
  $('reset').setAttribute('aria-label', `Reset ${mode}`);
}

function toggle() {
  const clock = activeClock();
  if ($('toggle').disabled) return;
  if (clock.duration !== null && !audio) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (Audio) audio = new Audio();
  }
  if (audio?.state === 'suspended') audio.resume().catch(() => {});
  clock.running ? clock.pause() : clock.start();
  $('announcement').textContent = '';
  render();
}

function finishTimer(timerPace) {
  const timer = clocks[timerPace].timer;
  if (!timer.running || !timer.complete) return;
  timer.pause();
  if (mode === 'timer' && pace === timerPace) $('announcement').textContent = `${timerName()} finished. Reset to go again.`;
  document.title = 'Time’s up! — yankertime';
  if (audio?.state === 'running') {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.connect(gain); gain.connect(audio.destination);
    oscillator.frequency.value = 660;
    gain.gain.setValueAtTime(.12, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + 1);
    oscillator.start(); oscillator.stop(audio.currentTime + 1);
  }
}

function setMode(next) {
  mode = next;
  for (const name of ['stopwatch', 'timer']) {
    $(`${name}-tab`).classList.toggle('selected', name === mode);
    $(`${name}-tab`).setAttribute('aria-pressed', String(name === mode));
  }
  const duration = activeClock().duration;
  if (duration !== null) {
    fields[0].value = Math.floor(duration / 3600);
    fields[1].value = Math.floor(duration / 60) % 60;
    fields[2].value = duration % 60;
    updatePresets();
  }
  $('workout-switch').setAttribute('aria-checked', String(pace === 'workout'));
  $('pace-note').textContent = pace === 'workout' ? '1.9× faster' : '1.9× slower';
  $('ratio').textContent = pace === 'workout' ? '1.9s claimed = 1s real time' : '1s here = 1.9s out there';
  $('explanation-title').textContent = pace === 'workout' ? 'Big claims. Shorter workouts.' : 'Same minutes. Longer moments.';
  $('explanation-copy').textContent = pace === 'workout'
    ? 'Both clocks run 1.9× faster in workout mode. A claimed 19-minute workout takes just 10 real minutes.'
    : 'One second here is 1.9 seconds in real life. Still 60 seconds to a minute. Still 60 minutes to an hour. Just a little less hurry.';
  $('conversion').textContent = pace === 'workout' ? '19 min claimed → 10 min real time' : '1 slow minute → 1m 54s real time';
  $('announcement').textContent = activeClock().complete && duration > 0 ? `${timerName()} finished. Reset to go again.` : '';
  render();
}

function updatePresets() {
  document.querySelectorAll('[data-duration]').forEach(button => button.classList.toggle('active', Number(button.dataset.duration) === activeClock().duration));
}

function updateDuration() {
  if (!fields.every(field => field.validity.valid && field.value !== '')) {
    $('announcement').textContent = 'Enter hours from 0–99, and minutes and seconds from 0–59.';
    $('toggle').disabled = true;
    return;
  }
  const [hours, minutes, seconds] = fields.map(field => Number(field.value));
  activeClock().reset(hours * 3600 + minutes * 60 + seconds);
  $('announcement').textContent = activeClock().duration ? '' : 'Set a duration greater than zero.';
  updatePresets();
  render();
}

$('toggle').addEventListener('click', toggle);
$('reset').addEventListener('click', () => {
  activeClock().reset();
  document.title = 'yankertime — take your time.';
  $('announcement').textContent = '';
  render();
});
$('stopwatch-tab').addEventListener('click', () => setMode('stopwatch'));
$('timer-tab').addEventListener('click', () => setMode('timer'));
$('workout-switch').addEventListener('click', () => {
  pace = pace === 'normal' ? 'workout' : 'normal';
  setMode(mode);
});
fields.forEach(field => field.addEventListener('input', updateDuration));
$('duration-form').addEventListener('submit', event => { event.preventDefault(); toggle(); });
document.querySelectorAll('[data-duration]').forEach(button => button.addEventListener('click', () => {
  const duration = Number(button.dataset.duration);
  fields[0].value = Math.floor(duration / 3600);
  fields[1].value = Math.floor(duration / 60) % 60;
  fields[2].value = duration % 60;
  updateDuration();
}));
document.addEventListener('keydown', event => {
  if (event.code !== 'Space' || event.repeat || /INPUT|BUTTON|TEXTAREA|SELECT/.test(event.target.tagName) || event.target.isContentEditable) return;
  event.preventDefault(); toggle();
});
setInterval(() => { finishTimer('normal'); finishTimer('workout'); render(); }, 40);
render();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(error => {
      console.warn('Offline support could not be enabled.', error);
    });
  });
}
