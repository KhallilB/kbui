import { HEARD } from "./room";

const LOUD = 0.24;
/** Gain for a level in dB against the average, capped so a boomy note cannot shout. */
const gainOf = (level: number) => LOUD * 10 ** (Math.min(level, 6) / 20);

/** One bass tone at the level it would have in the chair. Made only after a click. */
export function createVoice() {
  let context: AudioContext | null = null;
  let tone: { oscillator: OscillatorNode; level: GainNode } | null = null;
  const start = () => {
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume();
    if (!tone) {
      const oscillator = context.createOscillator();
      const level = context.createGain();
      level.gain.value = 0;
      oscillator.connect(level).connect(context.destination);
      oscillator.start();
      tone = { oscillator, level };
    }
    const now = context.currentTime;
    tone.oscillator.frequency.cancelScheduledValues(now);
    tone.level.gain.cancelScheduledValues(now);
    return { now, frequency: tone.oscillator.frequency, gain: tone.level.gain };
  };
  return {
    /** Sounds while something is being changed, then fades. */
    touch(hertz: number, level: number) {
      const { now, frequency, gain } = start();
      frequency.setTargetAtTime(hertz, now, 0.015);
      gain.setTargetAtTime(gainOf(level), now, 0.03);
      gain.setTargetAtTime(0, now + 0.7, 0.15);
    },
    /** Every note from low to high, as loud as the chair would hear it. */
    sweep(curve: Float32Array) {
      const { now, frequency, gain } = start();
      const seconds = 5;
      frequency.setValueAtTime(HEARD.min, now);
      frequency.linearRampToValueAtTime(HEARD.max, now + seconds);
      gain.setValueCurveAtTime(Float32Array.from(curve, gainOf), now, seconds);
      gain.setTargetAtTime(0, now + seconds, 0.1);
    },
    hush() {
      void context?.close();
      context = null;
      tone = null;
    },
  };
}

const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
/** Nearest note, for people who think in notes rather than hertz. */
export function noteOf(hertz: number) {
  const semitone = Math.round(69 + 12 * Math.log2(hertz / 440));
  return `${NAMES[((semitone % 12) + 12) % 12]}${Math.floor(semitone / 12) - 1}`;
}
