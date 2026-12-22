/** Three double beeps, the way a kitchen timer does it. Call it from a click. */
export function beep() {
  const audio = new AudioContext();
  const loud = audio.createGain();
  loud.gain.value = 0.12;
  loud.connect(audio.destination);
  for (let i = 0; i < 6; i++) {
    const start = audio.currentTime + 0.02 + Math.floor(i / 2) * 0.62 + (i % 2) * 0.17;
    const tone = audio.createOscillator();
    const shape = audio.createGain();
    tone.type = "triangle";
    tone.frequency.value = 1760;
    shape.gain.setValueAtTime(0, start);
    shape.gain.linearRampToValueAtTime(1, start + 0.008);
    shape.gain.setValueAtTime(1, start + 0.1);
    shape.gain.linearRampToValueAtTime(0, start + 0.13);
    tone.connect(shape).connect(loud);
    tone.start(start);
    tone.stop(start + 0.15);
  }
  setTimeout(() => audio.close(), 2400);
}
