'use strict';

// Alarm sesi dosya olmadan, tarayıcının ses motoruyla üretilir. İnternet veya ek dosya gerektirmez.
function createAlarmSound() {
  const patterns = {
    chime: { notes: [659.25, 830.61, 987.77, 1318.51], gap: .22, every: 2400, type: 'sine', decay: 1.1, gain: .6 },
    pulse: { notes: [880, 880, 880], gap: .17, every: 1400, type: 'square', decay: .12, gain: .22 },
    soft: { notes: [523.25, 659.25, 783.99], gap: .4, every: 3000, type: 'triangle', decay: 1.6, gain: .6 }
  };
  let context;
  let timer;
  let limit;
  function play(pattern, level) {
    const start = context.currentTime + .03;
    pattern.notes.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const at = start + index * pattern.gap;
      oscillator.type = pattern.type;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(.0001, at);
      gain.gain.exponentialRampToValueAtTime(level, at + .015);
      gain.gain.exponentialRampToValueAtTime(.0001, at + pattern.decay);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(at);
      oscillator.stop(at + pattern.decay + .05);
    });
  }
  const alarm = {
    get ringing() { return Boolean(context); },
    start(sound, volume, limitMs = 120000) {
      alarm.stop();
      const pattern = patterns[sound] || patterns.chime;
      const level = Math.max(.05, Math.min(1, Number(volume) / 100 || .6)) * pattern.gain;
      context = new AudioContext();
      play(pattern, level);
      timer = setInterval(() => play(pattern, level), pattern.every);
      limit = setTimeout(alarm.stop, limitMs);
    },
    stop() {
      clearInterval(timer);
      clearTimeout(limit);
      context?.close().catch(() => {});
      context = undefined;
    }
  };
  return alarm;
}
