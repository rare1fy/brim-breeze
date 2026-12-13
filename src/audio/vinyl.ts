// Two original eight-bar arrangements. Render one side lazily into a mono
// buffer and loop it on the audio clock, independent of WebGL frame rate.
export const VINYL_HZ = 22050;
const tempo = [0, 76, 94];
export const vinylLength = (side: number) => Math.round(32 * 60 * VINYL_HZ / tempo[side]);

// Bass note followed by the four keys or strings, in MIDI pitches.
const sunset = [
  [41, 57, 60, 64, 67], [40, 55, 59, 62, 67],
  [38, 53, 57, 60, 64], [36, 52, 55, 59, 62],
  [41, 57, 60, 64, 67], [45, 55, 60, 64, 67],
  [38, 53, 57, 60, 64], [43, 53, 59, 62, 64],
];
const terrace = [
  [43, 67, 62, 67, 71], [38, 69, 62, 66, 69],
  [40, 67, 62, 64, 71], [36, 67, 60, 64, 72],
  [45, 69, 60, 64, 69], [47, 67, 62, 67, 71],
  [36, 67, 60, 64, 72], [38, 69, 60, 66, 69],
];

export async function renderVinyl(side: number, pcm: Float32Array): Promise<void> {
  const uke = side === 2;
  const chart = uke ? terrace : sunset;
  const beat = pcm.length / 32;
  const clips = new Map<number, Float32Array>();
  let seed = 17;
  const noise = () => (seed = seed * 16807 % 2147483647) / 1073741824 - 1;
  const sine = Float32Array.from({ length: 4096 }, (_, i) => Math.sin(i * Math.PI / 2048));
  const wave = (p: number) => sine[p & 4095];

  // Exponentially damped harmonics. Faster decay on the upper partials
  // gives the plucked strings a bright attack and a soft, rounded tail.
  const sample = (key: number) => {
    const cached = clips.get(key);
    if (cached) return cached;
    const bass = key < 50;
    const duration = key <= 0 ? .32 : bass ? 1.1 : uke ? 1.25 : 2.1;
    const clip = new Float32Array(Math.ceil(duration * VINYL_HZ));
    const hz = 440 * 2 ** ((key - 69) / 12);
    const attack = VINYL_HZ * (bass || !uke ? .008 : .0013);
    const decay = Math.exp(-5.5 / clip.length);
    const transientDecay = Math.exp(-85 / VINYL_HZ);
    let amp = 1;
    let transient = 1;
    let low = 0;
    for (let i = 0; i < clip.length; i++) {
      const t = i / VINYL_HZ;
      if (key === 0) {
        clip[i] = Math.sin(327 * t + 5 * (1 - Math.exp(-65 * t))) * Math.exp(-22 * t);
      } else if (key < 0) {
        const n = noise();
        low += .45 * (n - low);
        clip[i] = key === -1 ? (n - low) * Math.exp(-58 * t) : low * Math.exp(-23 * t);
      } else {
        const p = (t * hz + (uke ? .05 * (1 - transient) : .012 * wave(t * 19000))) * 4096;
        const harmonics = bass ? .30 * wave(p * 2) : uke
          ? .46 * wave(p * 2.002) + .36 * wave(p * 3.005) + .26 * wave(p * 4.008) + .11 * wave(p * 5.012)
          : .16 * wave(p * 2) + .25 * wave(p * 3.01);
        clip[i] = Math.min(1, i / attack) * amp *
          (wave(p) + amp * harmonics + (uke && !bass ? .27 * noise() * transient : 0));
        amp *= decay;
        transient *= transientDecay;
      }
    }
    clips.set(key, clip);
    return clip;
  };

  for (let bar = 0; bar < chart.length; bar++) {
    // Leave the event loop available for touch, audio and drawing between bars.
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    const [root, ...chord] = chart[bar];
    const play = (at: number, key: number, volume: number) => {
      const clip = sample(key);
      let offset = Math.round((bar * 4 + at) * beat);
      for (let j = 0; j < clip.length; j++) {
        if (offset >= pcm.length) offset = 0; // carry the final chord into the downbeat
        pcm[offset++] += clip[j] * volume;
      }
    };
    play(0, root, .17);
    play(2.03, root + (bar % 2 ? 0 : 7), .12);
    if (uke) {
      for (const strum of [0, 1.51, 2.51]) {
        chord.forEach((key, i) => play(strum + (strum === 0 ? i : 3 - i) * .019, key, strum === 0 ? .080 : .046));
      }
      play(.51, chord[1], .085);
      play(1, chord[2], .095);
      play(2, chord[3], .100);
      play(3, [74, 69, 76, 72, 76, 74, 72, 69][bar], .12);
      if (bar % 2 === 0) play(3.51, chord[3], .10);
      for (let i = 0; i < 4; i++) play(i + .50, -1, .032);
    } else {
      chord.forEach((key, i) => {
        play(.04 + i * .012, key, .094);
        play(2.58 + i * .009, key, .058);
      });
      if (bar % 4 !== 3) play(.58, chord[1] + 12, .10);
      play(bar % 2 ? 1.55 : 1.05, chord[2] + 12, .095);
      if (bar % 2 === 0) play(1.58, chord[3] + 12, .075);
      play(3.05, [76, 74, 72, 67, 69, 72, 69, 71][bar], .084);
      for (const t of [0, 2.56]) play(t, 0, .16);
      for (const t of [1.03, 3.03]) play(t, -2, .09);
      for (let i = 0; i < 4; i++) play(i + .57, -1, .050);
    }
  }
  // Short room reflections wrap over the loop as well.
  const dry = pcm.slice();
  for (let i = 0; i < pcm.length; i++) {
    pcm[i] = 1.42 * dry[i] + .22 * dry[(i + pcm.length - 1831) % pcm.length]
      + .14 * dry[(i + pcm.length - 3191) % pcm.length];
  }
}
