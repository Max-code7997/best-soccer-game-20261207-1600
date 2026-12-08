// Meadowlight Cup — WebAudio sound effects, synthesised in code.
// One job: kick thumps, whistles, goal cheers and save thuds, with no
// audio files and nothing loaded over the network.
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  // Unlock audio on the first user gesture; browsers need one.
  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol, filterFreq) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
  }

  return {
    unlock,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    kick() { tone(120, 0.12, 'sine', 0.7, 45); noise(0.06, 0.25, 900); },
    save() { tone(180, 0.1, 'triangle', 0.5, 90); },
    tackle() { noise(0.08, 0.3, 500); },
    whistle(kind) {
      // One peep to start, three to end the match.
      const peeps = kind === 'fulltime' ? 3 : kind === 'start' ? 1 : 2;
      for (let i = 0; i < peeps; i++) {
        setTimeout(() => tone(2200, 0.22, 'square', 0.16), i * 280);
      }
    },
    cheer() {
      noise(1.4, 0.5, 1100);
      noise(1.1, 0.35, 1800);
      tone(523, 0.5, 'triangle', 0.12, 784);
    },
  };
}
