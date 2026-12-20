/** A stand-in AudioContext: every node and parameter accepts any call; counts sounds started. */
export function fakeCtx() {
  let started = 0;
  const param = () => new Proxy({ value: 0 }, { get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : () => undefined) });
  const node = (): unknown => new Proxy({}, {
    get: (_t, k) => (k === 'start' ? () => { started += 1; } : ['frequency', 'gain', 'Q', 'detune', 'playbackRate'].includes(String(k)) ? param() : k === 'buffer' ? null : () => undefined),
    set: () => true,
  });
  const ctx = {
    currentTime: 0, sampleRate: 8000, state: 'running', destination: node(),
    resume: () => Promise.resolve(),
    createOscillator: node, createGain: node, createBiquadFilter: node, createBufferSource: node, createDynamicsCompressor: node,
    createBuffer: (_c: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
  };
  return { ctx: ctx as unknown as AudioContext, started: () => started };
}

