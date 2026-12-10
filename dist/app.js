import { SlowClock, formatTime } from './clock.js';

const $ = id => document.getElementById(id);
const now = () => performance.now();
const clocks = { stopwatch: new SlowClock({ now }), timer: new SlowClock({ now, duration: 300 }) };
let mode = 'stopwatch';
let timerFinished = false;
const fields = ['duration-hours', 'duration-minutes', 'duration-seconds'].map($);
let audio;

function render() {
  const clock = clocks[mode];
  const value = mode === 'timer' ? Math.ceil(clock.value) : Math.floor(clock.value);
  const parts = formatTime(value).split(':');
  ['hours', 'minutes', 'seconds'].forEach((id, index) => $(id).textContent = parts[index]);
  $('action-label').textContent = clock.running ? 'Pause' : clock.elapsedMs > 0 && !clock.complete ? 'Resume' : `Start ${mode}`;
  $('action-icon').innerHTML = clock.running ? '<path d="M8 5h3v14H8ZM15 5h3v14h-3Z"/>' : '<path d="m9 5 10 7-10 7Z"/>';
  $('toggle').disabled = mode === 'timer' && (clock.complete || !fields.every(field => field.validity.valid));
  $('status').textContent = clock.complete ? 'Time’s up. Nicely unhurried.' : clock.running ? 'You’re on yankertime.' : clock.elapsedMs > 0 ? 'Paused. There’s no hurry.' : 'A little more time, just for you.';
  $('real-time').innerHTML = `Real time elapsed <strong>${formatTime(clock.elapsedMs / 1000)}</strong>`;
  $('second-progress').style.width = `${(clock.elapsedMs / 1900 % 1) * 100}%`;
  const editing = mode === 'timer' && clock.elapsedMs === 0 && !clock.running;
  $('duration-form').hidden = !editing;
  $('reset').setAttribute('aria-label', `Reset ${mode}`);
}

function toggle() {
  const clock = clocks[mode];
  if ($('toggle').disabled) return;
  if (mode === 'timer' && !audio) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (Audio) audio = new Audio();
  }
  if (audio?.state === 'suspended') audio.resume().catch(() => {});
  clock.running ? clock.pause() : clock.start();
  $('announcement').textContent = '';
  render();
}

function finishTimer() {
  const timer = clocks.timer;
  if (!timer.running || !timer.complete || timerFinished) return;
  timer.pause();
  timerFinished = true;
  if (mode === 'timer') $('announcement').textContent = 'Timer finished. Reset to go again.';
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
  $('announcement').textContent = mode === 'timer' && timerFinished ? 'Timer finished. Reset to go again.' : '';
  render();
}

function updateDuration() {
  if (!fields.every(field => field.validity.valid && field.value !== '')) {
    $('announcement').textContent = 'Enter hours from 0–99, and minutes and seconds from 0–59.';
    $('toggle').disabled = true;
    return;
  }
  const [hours, minutes, seconds] = fields.map(field => Number(field.value));
  clocks.timer.reset(hours * 3600 + minutes * 60 + seconds);
  timerFinished = false;
  $('announcement').textContent = clocks.timer.duration ? '' : 'Set a duration greater than zero.';
  document.querySelectorAll('[data-duration]').forEach(button => button.classList.toggle('active', Number(button.dataset.duration) === clocks.timer.duration));
  render();
}

$('toggle').addEventListener('click', toggle);
$('reset').addEventListener('click', () => {
  clocks[mode].reset(); timerFinished = false;
  document.title = 'yankertime — take your time.';
  $('announcement').textContent = '';
  render();
});
$('stopwatch-tab').addEventListener('click', () => setMode('stopwatch'));
$('timer-tab').addEventListener('click', () => setMode('timer'));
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
setInterval(() => { finishTimer(); render(); }, 40);
render();
