export type Sound = "rain" | "sea" | "fan";

const SECONDS = 12;
/** Overlap that hides the seam of the loop. */
const SEAM = 1;

/** Makes one channel of steady noise; `at` is seconds into the loop. */
function voice(sound: Sound, rate: number, length: number) {
  const out = new Float32Array(length);
  let low = 0;
  let mid = 0;
  let previous = 0;
  for (let i = 0; i < length; i++) {
    const at = i / rate;
    const white = Math.random() * 2 - 1;
    low += (white - low) * 0.02;
    mid += (white - mid) * 0.25;
    if (sound === "rain") out[i] = (white - previous) * 0.05 + mid * 0.16;
    else if (sound === "fan")
      out[i] =
        low * (1.5 + 0.12 * Math.sin(at * 44)) +
        mid * 0.05 +
        0.012 * Math.sin(at * 2 * Math.PI * 96);
    else {
      // Two waves in each loop: a slow gather, a break, and the hiss running out.
      const phase = (at % 6) / 6;
      const swell = phase < 0.4 ? (phase / 0.4) ** 2 : Math.exp(-(phase - 0.4) * 4.2);
      out[i] = low * (0.7 + 1.1 * swell) + mid * 0.2 * swell + (white - previous) * 0.02 * swell;
    }
    previous = white;
  }
  if (sound === "rain")
    for (let drop = 0; drop < (length / rate) * 34; drop++) {
      const start = Math.floor(Math.random() * (length - rate * 0.03));
      const pitch = (1100 + Math.random() * 3200) * 2 * Math.PI;
      const loud = 0.22 * Math.random() ** 3;
      for (let i = 0; i < rate * 0.03; i++)
        out[start + i] += loud * Math.sin((pitch * i) / rate) * Math.exp((-i / rate) * 190);
    }
  return out;
}

function loopOf(audio: AudioContext, sound: Sound) {
  const { sampleRate: rate } = audio;
  const length = SECONDS * rate;
  const seam = SEAM * rate;
  const buffer = audio.createBuffer(2, length, rate);
  for (const channel of [0, 1]) {
    const raw = voice(sound, rate, length + seam);
    const data = buffer.getChannelData(channel);
    data.set(raw.subarray(0, length));
    for (let i = 0; i < seam; i++) {
      const share = i / seam;
      data[i] = raw[i] * Math.sqrt(share) + raw[length + i] * Math.sqrt(1 - share);
    }
  }
  return buffer;
}

/** Endless rain, sea or fan, made on the spot. Create it from a click. */
export function createPlayer(first: Sound) {
  const audio = new AudioContext();
  const master = audio.createGain();
  master.gain.value = 0;
  master.connect(audio.destination);
  let current: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  let playing: Sound | null = null;

  function play(sound: Sound) {
    if (sound === playing) return;
    playing = sound;
    const now = audio.currentTime;
    if (current) {
      current.gain.gain.setTargetAtTime(0, now, 0.35);
      current.source.stop(now + 2.5);
    }
    const source = audio.createBufferSource();
    source.buffer = loopOf(audio, sound);
    source.loop = true;
    const gain = audio.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(1, now, 0.35);
    source.connect(gain).connect(master);
    source.start();
    current = { source, gain };
  }
  play(first);
  return {
    play,
    volume(share: number) {
      master.gain.setTargetAtTime(share * 0.8, audio.currentTime, 0.25);
    },
    stop() {
      master.gain.setTargetAtTime(0, audio.currentTime, 0.12);
      setTimeout(() => audio.close(), 900);
    },
  };
}
