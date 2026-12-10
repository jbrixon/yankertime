import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SlowClock, formatTime } from '../docs/clock.js';

test('stopwatch should count one second after 1900 real milliseconds', () => {
  let time = 0;
  const clock = new SlowClock({ now: () => time });
  clock.start();
  time = 1900;
  assert.equal(clock.value, 1);
});
test('stopwatch should preserve elapsed time across pause and resume', () => {
  let time = 0;
  const clock = new SlowClock({ now: () => time });
  clock.start(); time = 1900; clock.pause(); time = 10000;
  assert.equal(clock.value, 1);
  clock.start(); time = 11900;
  assert.equal(clock.value, 2);
});
test('clock should roll over at 60 slow seconds and 60 slow minutes', () => {
  let time = 0;
  const clock = new SlowClock({ now: () => time });
  clock.start();
  time = 114000;
  assert.equal(formatTime(clock.value), '00:01:00');
  time = 6840000;
  assert.equal(formatTime(clock.value), '01:00:00');
});
test('timer should finish after its duration in slow seconds without becoming negative', () => {
  let time = 0;
  const clock = new SlowClock({ now: () => time, duration: 60 });
  clock.start();
  time = 114000;
  assert.equal(clock.complete, true);
  time = 120000;
  assert.equal(clock.value, 0);
});
test('reset should stop the clock and restore the timer duration', () => {
  let time = 0;
  const clock = new SlowClock({ now: () => time, duration: 60 });
  clock.start(); time = 1900;
  clock.reset();
  assert.equal(clock.running, false);
  assert.equal(clock.value, 60);
});

test('workout should count down 1.9 seconds per real second', () => {
  let time = 0;
  const clock = new SlowClock({ now: () => time, duration: 60, rate: 1.9 });

  clock.start();
  time = 1000;

  assert.equal(clock.value, 58.1);
  assert.equal(clock.complete, false);
});

test('workout stopwatch should count 19 seconds in 10 real seconds', () => {
  let time = 0;
  const clock = new SlowClock({ now: () => time, rate: 1.9 });

  clock.start();
  time = 10000;

  assert.equal(clock.value, 19);
  assert.equal(clock.complete, false);
});

test('workout stopwatch should preserve elapsed time while paused and keep its pace after reset', () => {
  let time = 0;
  const clock = new SlowClock({ now: () => time, rate: 1.9 });
  clock.start();
  time = 10000;

  clock.pause();
  time = 20000;

  assert.equal(clock.value, 19);

  clock.start();
  time = 30000;

  assert.equal(clock.value, 38);

  clock.reset();
  clock.start();
  time = 40000;

  assert.equal(clock.value, 19);
});

test('a claimed 19 minute workout should finish in 10 real minutes and stay at zero', () => {
  let time = 0;
  const clock = new SlowClock({ now: () => time, duration: 19 * 60, rate: 1.9 });
  clock.start();

  time = 10 * 60 * 1000;

  assert.equal(clock.value, 0);
  assert.equal(clock.complete, true);

  time += 1000;

  assert.equal(clock.value, 0);
});

test('workout should preserve its faster pace across pause, resume and reset', () => {
  let time = 0;
  const clock = new SlowClock({ now: () => time, duration: 60, rate: 1.9 });
  clock.start();
  time = 10000;

  clock.pause();
  time = 20000;

  assert.equal(clock.value, 41);

  clock.start();
  time = 30000;

  assert.equal(clock.value, 22);

  clock.reset(120);
  clock.start();
  time = 40000;

  assert.equal(clock.value, 101);
});
