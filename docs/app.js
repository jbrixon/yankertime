import { SlowClock, formatTime } from './clock.js';

const $ = id => document.getElementById(id);
const now = () => performance.now();
const clocks = {
  stopwatch: new SlowClock({ now }),
  timer: new SlowClock({ now, duration: 300 }),
  workout: new SlowClock({ now, duration: 300, rate: 1.9 }),
};
let mode = 'stopwatch';
const fields = ['duration-hours', 'duration-minutes', 'duration-seconds'].map($);
let audio;

function render() {
  const clock = clocks[mode];
  const countdown = clock.duration !== null;
  const value = countdown ? Math.ceil(clock.value) : Math.floor(clock.value);
  const parts = formatTime(value).split(':');
  ['hours', 'minutes', 'seconds'].forEach((id, index) => $(id).textContent = parts[index]);
  $('action-label').textContent = clock.running ? 'Pause' : clock.elapsedMs > 0 && !clock.complete ? 'Resume' : `Start ${mode}`;
  $('action-icon').innerHTML = clock.running ? '<path d="M8 5h3v14H8ZM15 5h3v14h-3Z"/>' : '<path d="m9 5 10 7-10 7Z"/>';
  $('toggle').disabled = countdown && (clock.complete || !fields.every(field => field.validity.valid && field.value !== ''));
  $('status').textContent = mode === 'workout'
    ? clock.complete ? 'Workout done. That was quick.' : clock.running ? 'The Yanker’s workout: 1.9× faster.' : clock.elapsedMs > 0 ? 'Workout paused.' : 'Set the time the Yanker claims he’ll work out.'
    : clock.complete ? 'Time’s up. Nicely unhurried.' : clock.running ? 'You’re on yankertime.' : clock.elapsedMs > 0 ? 'Paused. There’s no hurry.' : 'A little more time, just for you.';
  $('real-time').innerHTML = `Real time elapsed <strong>${formatTime(clock.elapsedMs / 1000)}</strong>`;
  $('second-progress').style.width = `${(clock.elapsedMs * clock.rate / 1000 % 1) * 100}%`;
  const editing = countdown && clock.elapsedMs === 0 && !clock.running;
  $('duration-form').hidden = !editing;
  $('reset').setAttribute('aria-label', `Reset ${mode}`);
}

function toggle() {
  const clock = clocks[mode];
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

function finishTimer(name) {
  const timer = clocks[name];
  if (!timer.running || !timer.complete) return;
  timer.pause();
  if (mode === name) $('announcement').textContent = `${name === 'workout' ? 'Workout' : 'Timer'} finished. Reset to go again.`;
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
  for (const name of Object.keys(clocks)) {
    $(`${name}-tab`).classList.toggle('selected', name === mode);
    $(`${name}-tab`).setAttribute('aria-pressed', String(name === mode));
  }
  const duration = clocks[mode].duration;
  if (duration !== null) {
    fields[0].value = Math.floor(duration / 3600);
    fields[1].value = Math.floor(duration / 60) % 60;
    fields[2].value = duration % 60;
    updatePresets();
  }
  $('ratio').textContent = mode === 'workout' ? '1.9s claimed = 1s real time' : '1s here = 1.9s out there';
  $('explanation-title').textContent = mode === 'workout' ? 'Big claims. Shorter workouts.' : 'Same minutes. Longer moments.';
  $('explanation-copy').textContent = mode === 'workout'
    ? 'Enter the workout time the Yanker claims. The countdown runs 1.9× faster, so a claimed 19 minutes takes 10 real minutes.'
    : 'One second here is 1.9 seconds in real life. Still 60 seconds to a minute. Still 60 minutes to an hour. Just a little less hurry.';
  $('conversion').textContent = mode === 'workout' ? '19 min claimed → 10 min real time' : '1 slow minute → 1m 54s real time';
  $('announcement').textContent = clocks[mode].complete && duration > 0 ? `${mode === 'workout' ? 'Workout' : 'Timer'} finished. Reset to go again.` : '';
  render();
}

function updatePresets() {
  document.querySelectorAll('[data-duration]').forEach(button => button.classList.toggle('active', Number(button.dataset.duration) === clocks[mode].duration));
}

function updateDuration() {
  if (!fields.every(field => field.validity.valid && field.value !== '')) {
    $('announcement').textContent = 'Enter hours from 0–99, and minutes and seconds from 0–59.';
    $('toggle').disabled = true;
    return;
  }
  const [hours, minutes, seconds] = fields.map(field => Number(field.value));
  clocks[mode].reset(hours * 3600 + minutes * 60 + seconds);
  $('announcement').textContent = clocks[mode].duration ? '' : 'Set a duration greater than zero.';
  updatePresets();
  render();
}

$('toggle').addEventListener('click', toggle);
$('reset').addEventListener('click', () => {
  clocks[mode].reset();
  document.title = 'yankertime — take your time.';
  $('announcement').textContent = '';
  render();
});
$('stopwatch-tab').addEventListener('click', () => setMode('stopwatch'));
$('timer-tab').addEventListener('click', () => setMode('timer'));
$('workout-tab').addEventListener('click', () => setMode('workout'));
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
setInterval(() => { finishTimer('timer'); finishTimer('workout'); render(); }, 40);
render();
