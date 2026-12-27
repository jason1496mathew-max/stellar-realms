/**
 * Tiny synthesized sound effects. No audio files, no dependencies.
 * Audio only starts after the player's first click or key press (browser rule).
 */

export type SfxKind = 'laser' | 'enemy' | 'hit' | 'shield' | 'charge' | 'boom' | 'win' | 'lose' | 'click';

let audio: AudioContext | null = null;
let muted = false;

try {
  muted = localStorage.getItem('sr-muted') === '1';
} catch {
  muted = false;
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean): void {
  muted = value;
  try {
    localStorage.setItem('sr-muted', value ? '1' : '0');
  } catch {
    /* storage can be unavailable; the setting then lasts for this visit only */
  }
}

function context(): AudioContext | null {
  if (!audio) {
    try {
      audio = new AudioContext();
    } catch {
      return null;
    }
  }
  if (audio.state === 'suspended') void audio.resume();
  return audio;
}

function tone(
  ac: AudioContext,
  from: number,
  to: number,
  duration: number,
  type: OscillatorType,
  volume: number,
  delay = 0,
): void {
  const start = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(to, 1), start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function noise(ac: AudioContext, duration: number, volume: number, cutoff: number, delay = 0): void {
  const start = ac.currentTime + delay;
  const length = Math.floor(ac.sampleRate * duration);
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoff, start);
  filter.frequency.exponentialRampToValueAtTime(80, start + duration);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(start);
}

export function sfx(kind: SfxKind): void {
  if (muted) return;
  const ac = context();
  if (!ac) return;
  try {
    switch (kind) {
      case 'laser':
        tone(ac, 1400, 280, 0.22, 'sawtooth', 0.06);
        break;
      case 'enemy':
        tone(ac, 520, 120, 0.3, 'square', 0.05);
        break;
      case 'hit':
        noise(ac, 0.25, 0.22, 2400);
        tone(ac, 160, 50, 0.22, 'sine', 0.18);
        break;
      case 'shield':
        tone(ac, 300, 900, 0.28, 'triangle', 0.08);
        break;
      case 'charge':
        tone(ac, 90, 420, 0.7, 'sawtooth', 0.05);
        break;
      case 'boom':
        noise(ac, 1.1, 0.35, 1800);
        tone(ac, 120, 30, 0.9, 'sine', 0.3);
        break;
      case 'win':
        [523, 659, 784, 1047].forEach((f, i) => tone(ac, f, f, 0.28, 'triangle', 0.09, i * 0.12));
        break;
      case 'lose':
        [330, 262, 196, 147].forEach((f, i) => tone(ac, f, f * 0.96, 0.35, 'sawtooth', 0.06, i * 0.16));
        break;
      case 'click':
        tone(ac, 700, 500, 0.06, 'square', 0.04);
        break;
    }
  } catch {
    /* a failed sound must never break the game */
  }
}
