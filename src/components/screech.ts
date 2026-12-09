/**
 * Syntezowany krzyk do jump scare'a (Web Audio), bez pliku dźwiękowego:
 * 1. cichy oddech/pomruk w ciemności (napięcie),
 * 2. po `delaySeconds` — atak naraz: ludzki wrzask (synteza formantowa), dysonansowe „psychozowe” smyczki,
 *    metaliczny pisk (modulacja kołowa), uderzenie basu, zwierzęcy charkot i trzask szumu, wszystko z pogłosem.
 */

let context: AudioContext | null = null;
let noiseCache: AudioBuffer | null = null;
let reverbCache: AudioBuffer | null = null;

function distortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 4096;
  const curve = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((1 + amount) * x) / (1 + amount * Math.abs(x));
  }
  return curve;
}

function noiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseCache && noiseCache.sampleRate === ctx.sampleRate) return noiseCache;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return (noiseCache = buffer);
}

function reverbImpulse(ctx: AudioContext): AudioBuffer {
  if (reverbCache && reverbCache.sampleRate === ctx.sampleRate) return reverbCache;
  const length = Math.floor(ctx.sampleRate * 2.8);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.6);
  }
  return (reverbCache = buffer);
}

function noiseSource(ctx: AudioContext, start: number, duration: number): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  src.loop = true;
  src.start(start, Math.random() * 2);
  src.stop(start + duration);
  return src;
}

/** Obwiednia głośności: natychmiastowy atak, podtrzymanie, wykładnicze wygaszenie. */
function envelope(ctx: AudioContext, start: number, peak: number, hold: number, release: number): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.006);
  gain.gain.setValueAtTime(peak, start + hold);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + hold + release);
  return gain;
}

/**
 * Uruchamia krzyk. Wywołuj z obsługi kliknięcia (gest użytkownika), inaczej przeglądarka zablokuje dźwięk.
 * Zwraca true, gdy udało się wystartować.
 */
export function playScreech(delaySeconds = 0): boolean {
  const Ctor =
    typeof window === "undefined"
      ? undefined
      : (window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  if (!Ctor) return false;

  try {
    context ??= new Ctor();
    void context.resume();
    const ctx = context;
    const now = ctx.currentTime + 0.02;
    const t = now + delaySeconds; // chwila ataku
    const D = 2.6; // długość krzyku

    // ——— szyna wyjściowa: zniekształcenie → pogłos → limiter ———
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.15;
    const output = ctx.createGain();
    output.gain.value = 0.85;
    limiter.connect(output).connect(ctx.destination);

    const reverb = ctx.createConvolver();
    reverb.buffer = reverbImpulse(ctx);
    const wet = ctx.createGain();
    wet.gain.value = 0.45;
    reverb.connect(wet).connect(limiter);

    const bus = ctx.createGain(); // wszystko, co ma brzmieć „brudno”
    const drive = ctx.createWaveShaper();
    drive.curve = distortionCurve(30);
    drive.oversample = "4x";
    bus.connect(drive);
    drive.connect(limiter);
    drive.connect(reverb);

    // ——— 1. napięcie: cichy oddech i pomruk w ciemności ———
    if (delaySeconds > 0.05) {
      const breath = noiseSource(ctx, now, delaySeconds);
      const breathFilter = ctx.createBiquadFilter();
      breathFilter.type = "bandpass";
      breathFilter.frequency.setValueAtTime(400, now);
      breathFilter.frequency.linearRampToValueAtTime(1100, t);
      breathFilter.Q.value = 1.5;
      const breathGain = ctx.createGain();
      breathGain.gain.setValueAtTime(0.0001, now);
      breathGain.gain.exponentialRampToValueAtTime(0.09, t - 0.06);
      breathGain.gain.exponentialRampToValueAtTime(0.0001, t - 0.01); // ułamek sekundy ciszy przed atakiem
      breath.connect(breathFilter).connect(breathGain).connect(limiter);

      const hum = ctx.createOscillator();
      hum.type = "sine";
      hum.frequency.value = 41;
      const humGain = ctx.createGain();
      humGain.gain.setValueAtTime(0.0001, now);
      humGain.gain.exponentialRampToValueAtTime(0.25, t - 0.06);
      humGain.gain.exponentialRampToValueAtTime(0.0001, t - 0.01);
      hum.connect(humGain).connect(limiter);
      hum.start(now);
      hum.stop(t);
    }

    // ——— 2a. ludzki wrzask: piłokształtne źródło przez formanty „aaa” ———
    const screamOut = envelope(ctx, t, 1.0, 1.1, D - 1.1);
    screamOut.connect(bus);
    const formants: [number, number, number][] = [
      [850, 7, 1.0],
      [1300, 9, 0.75],
      [2900, 11, 0.55],
      [3700, 13, 0.35],
    ];
    const formantInput = ctx.createGain();
    for (const [freq, q, level] of formants) {
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = freq;
      bp.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = level * 4;
      formantInput.connect(bp).connect(g).connect(screamOut);
    }
    for (const detune of [-14, 0, 19]) {
      const voice = ctx.createOscillator();
      voice.type = "sawtooth";
      voice.detune.value = detune;
      voice.frequency.setValueAtTime(480, t);
      voice.frequency.exponentialRampToValueAtTime(1150, t + 0.09);
      voice.frequency.setValueAtTime(1150, t + 0.6);
      voice.frequency.exponentialRampToValueAtTime(820, t + D);
      // nierówne, „histeryczne” drżenie głosu
      for (const [rate, depth] of [
        [5.7, 35],
        [11.3, 22],
        [17.9, 14],
      ] as const) {
        const lfo = ctx.createOscillator();
        lfo.type = "triangle";
        lfo.frequency.value = rate * (0.9 + Math.random() * 0.2);
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = depth;
        lfo.connect(lfoGain).connect(voice.frequency);
        lfo.start(t);
        lfo.stop(t + D);
      }
      voice.connect(formantInput);
      voice.start(t);
      voice.stop(t + D);
    }
    // chrypa w głosie
    const rasp = noiseSource(ctx, t, D);
    const raspGain = ctx.createGain();
    raspGain.gain.value = 0.35;
    rasp.connect(raspGain).connect(formantInput);

    // ——— 2b. dysonansowe smyczki (sekundy małe), jak w „Psychozie” ———
    const stabOut = envelope(ctx, t, 0.32, 0.25, 1.6);
    const stabHp = ctx.createBiquadFilter();
    stabHp.type = "highpass";
    stabHp.frequency.value = 900;
    stabHp.connect(stabOut).connect(bus);
    for (const freq of [1318.5, 1396.9, 1864.7, 1975.5, 2793]) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.linearRampToValueAtTime(freq * 1.06, t + 1.8);
      osc.connect(stabHp);
      osc.start(t);
      osc.stop(t + 1.9);
    }

    // ——— 2c. metaliczny pisk: modulacja kołowa ———
    const metal = ctx.createOscillator();
    metal.type = "sawtooth";
    metal.frequency.setValueAtTime(2400, t);
    metal.frequency.exponentialRampToValueAtTime(3300, t + D);
    const ring = ctx.createGain();
    ring.gain.value = 0;
    const ringMod = ctx.createOscillator();
    ringMod.frequency.value = 317;
    ringMod.connect(ring.gain);
    const metalOut = envelope(ctx, t, 0.22, 0.4, 1.8);
    metal.connect(ring).connect(metalOut).connect(bus);
    metal.start(t);
    ringMod.start(t);
    metal.stop(t + D);
    ringMod.stop(t + D);

    // ——— 2d. zwierzęcy charkot w basie ———
    const growl = ctx.createOscillator();
    growl.type = "sawtooth";
    growl.frequency.setValueAtTime(62, t);
    growl.frequency.exponentialRampToValueAtTime(44, t + D);
    const growlTrem = ctx.createGain();
    growlTrem.gain.value = 0.5;
    const tremLfo = ctx.createOscillator();
    tremLfo.type = "square";
    tremLfo.frequency.value = 27;
    const tremDepth = ctx.createGain();
    tremDepth.gain.value = 0.5;
    tremLfo.connect(tremDepth).connect(growlTrem.gain);
    const growlLp = ctx.createBiquadFilter();
    growlLp.type = "lowpass";
    growlLp.frequency.value = 420;
    const growlOut = envelope(ctx, t, 0.9, 1.2, D - 1.2);
    growl.connect(growlTrem).connect(growlLp).connect(growlOut).connect(bus);
    growl.start(t);
    tremLfo.start(t);
    growl.stop(t + D);
    tremLfo.stop(t + D);

    // ——— 2e. uderzenie: spadający bas + trzask szumu ———
    const boom = ctx.createOscillator();
    boom.type = "sine";
    boom.frequency.setValueAtTime(150, t);
    boom.frequency.exponentialRampToValueAtTime(28, t + 0.55);
    const boomOut = envelope(ctx, t, 1.6, 0.05, 0.6);
    boom.connect(boomOut).connect(limiter);
    boom.start(t);
    boom.stop(t + 0.7);

    const crash = noiseSource(ctx, t, 0.6);
    const crashHp = ctx.createBiquadFilter();
    crashHp.type = "highpass";
    crashHp.frequency.value = 1200;
    const crashOut = envelope(ctx, t, 0.9, 0.03, 0.45);
    crash.connect(crashHp).connect(crashOut).connect(bus);

    return true;
  } catch {
    return false;
  }
}
