let context: AudioContext | undefined;

function play(render: (ctx: AudioContext, now: number) => void) {
  try {
    const Audio =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Audio) return;
    if (!context || context.state === "closed") context = new Audio();
    if (context.state === "suspended") {
      const audio = context;
      void audio
        .resume()
        .then(() => render(audio, audio.currentTime))
        .catch(() => {});
      return;
    }
    render(context, context.currentTime);
  } catch {
    // Audio is optional in embedded and restricted browsers.
  }
}

function tone(
  ctx: AudioContext,
  output: AudioNode,
  start: number,
  frequency: number,
  gain: number,
  duration: number,
  end = frequency,
  type: OscillatorType = "sine",
) {
  const wave = ctx.createOscillator();
  const envelope = ctx.createGain();
  wave.type = type;
  wave.frequency.setValueAtTime(frequency, start);
  wave.frequency.exponentialRampToValueAtTime(end, start + duration);
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(gain, start + 0.002);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  wave.connect(envelope);
  envelope.connect(output);
  wave.start(start);
  wave.stop(start + duration);
}

export function playCompleteSound() {
  play((ctx, now) => {
    const master = ctx.createGain();
    master.gain.value = 0.16;
    master.connect(ctx.destination);
    const click = ctx.createBiquadFilter();
    click.type = "bandpass";
    click.frequency.value = 2400;
    click.connect(master);
    tone(ctx, click, now, 3100, 0.42, 0.01, 1200, "triangle");
    for (const [index, hz] of [880, 1318.5].entries()) {
      const start = now + index * 0.052;
      tone(ctx, master, start, hz, 0.72, 0.17);
      tone(ctx, master, start, hz * 2, 0.075, 0.12, hz * 2, "triangle");
    }
  });
}

export function playUncompleteSound() {
  play((ctx, now) => tone(ctx, ctx.destination, now, 360, 0.055, 0.045, 270));
}
