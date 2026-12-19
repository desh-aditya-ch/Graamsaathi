// Browser recording -> 16 kHz mono 16-bit WAV, the format the backend's STT expects.

function encodeWav(samples: Float32Array, rate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + samples.length * 2, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true));
  return new Blob([buf], { type: "audio/wav" });
}

export async function toWav16k(blob: Blob): Promise<Blob> {
  const ctx = new AudioContext();
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  await ctx.close();
  const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * 16000), 16000);
  const src = off.createBufferSource();
  src.buffer = decoded; src.connect(off.destination); src.start();
  return encodeWav((await off.startRendering()).getChannelData(0), 16000);
}

export type PlayState = "playing" | "paused" | "stopped";
let player: HTMLAudioElement | null = null;
const listeners = new Set<(s: PlayState) => void>();
const setState = (s: PlayState) => listeners.forEach((f) => f(s));
/** Follow what Gramsaathi's voice is doing (for Pause / Resume buttons). Returns an unsubscribe function. */
export const onPlayState = (f: (s: PlayState) => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

export function playWav(b64?: string | null, onEnd?: () => void) {
  if (!b64) { onEnd?.(); return; }
  player?.pause();
  const p = new Audio("data:audio/wav;base64," + b64);
  player = p;
  p.onended = () => { if (player === p) setState("stopped"); onEnd?.(); };
  setState("playing");
  p.play().catch(() => { setState("stopped"); onEnd?.(); });   // autoplay blocked -> don't hang in "speaking"
}
export const stopAudio = () => { player?.pause(); setState("stopped"); };
export const pauseAudio = () => { if (player && !player.paused && !player.ended) { player.pause(); setState("paused"); } };
export const resumeAudio = () => { if (player?.paused && !player.ended) { setState("playing"); player.play().catch(() => setState("stopped")); } };
