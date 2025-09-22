import React, { useEffect, useRef } from 'react';
import { useLive2D } from '../hooks/useLive2D';

export interface Live2DCanvasProps {
  modelUrl: string;
  backgroundAlpha?: number;
  style?: React.CSSProperties;
  audioElement?: HTMLAudioElement;
  autoExpressionName?: string;
}

export function Live2DCanvas({
  modelUrl,
  backgroundAlpha = 0,
  style,
  audioElement,
  autoExpressionName,
}: Live2DCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const {
    expressions,
    applyExpression,
    startLipFlap,
    stopLipFlap,
    setMouthOpen,
  } = useLive2D({
    canvasRef,
    modelUrl,
    backgroundAlpha,
  });

  // Apply emotion tag-driven expression, if available
  useEffect(() => {
    if (!autoExpressionName) return;
    const found = expressions.find(
      (e) => e.Name.toLowerCase() === autoExpressionName.toLowerCase()
    );
    if (!found) return;
    void applyExpression(found.Name);
  }, [autoExpressionName, expressions, applyExpression]);

  // Audio-driven lipsync using WebAudio analyser on provided audio element
  useEffect(() => {
    if (!audioElement) return;
    console.log('[Lipsync] received audioElement', {
      hasSrcObject: !!audioElement.srcObject,
      paused: audioElement.paused,
    });
    let raf = 0;
    let ctx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let source: MediaElementAudioSourceNode | null = null;
    let streamSource: MediaStreamAudioSourceNode | null = null;
    let gain: GainNode | null = null;
    const buffer = new Uint8Array(512);
    let frames = 0;
    let lastOpen = 0;

    const loop = () => {
      if (!analyser) return;
      analyser.getByteTimeDomainData(buffer);
      let sum = 0;
      for (let i = 0; i < buffer.length; i++) {
        const v = (buffer[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / buffer.length);
      const raw = Math.max(0, (rms - 0.02) * 8);
      const clamped = Math.max(0, Math.min(1, raw));
      const open = lastOpen * 0.75 + clamped * 0.25;
      lastOpen = open;
      setMouthOpen(open);
      if (frames++ % 30 === 0) {
      }
      raf = requestAnimationFrame(loop);
    };

    const onPlaying = async () => {
      try {
        if (!ctx) {
          const AC = window.AudioContext;
          ctx = new AC();
          console.log('[Lipsync] AudioContext created');
        }
        if (ctx && ctx.state === 'suspended') await ctx.resume();
        if (!ctx) return;
        analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.2;
        const mediaEl: any = audioElement as any;
        const mediaStream: MediaStream | undefined = mediaEl.srcObject as
          | MediaStream
          | undefined;
        if (
          mediaStream &&
          typeof MediaStream !== 'undefined' &&
          mediaStream instanceof MediaStream
        ) {
          streamSource = ctx.createMediaStreamSource(mediaStream);
        } else {
          source = ctx.createMediaElementSource(audioElement);
        }
        gain = ctx.createGain();
        gain.gain.value = 0; // tap audio without echo
        if (streamSource) {
          streamSource.connect(analyser);
        } else if (source) {
          source.connect(analyser);
        }
        analyser.connect(gain);
        gain.connect(ctx.destination);
        console.log(
          '[Lipsync] analyser wired; ctx.state=',
          ctx.state,
          'paused=',
          audioElement.paused,
          'using=',
          streamSource ? 'MediaStreamSource' : 'MediaElementSource'
        );
        raf = requestAnimationFrame(loop);
      } catch {}
    };

    audioElement.addEventListener('playing', onPlaying);
    // if already playing
    if (!audioElement.paused) void onPlaying();

    return () => {
      audioElement.removeEventListener('playing', onPlaying);
      cancelAnimationFrame(raf);
      try {
        source?.disconnect();
      } catch {}
      try {
        streamSource?.disconnect();
      } catch {}
      try {
        analyser?.disconnect();
      } catch {}
      try {
        gain?.disconnect();
      } catch {}
      try {
        ctx?.close();
      } catch {}
    };
  }, [audioElement, setMouthOpen]);

  const w = typeof window !== 'undefined' ? window.innerWidth : 800;
  const h = typeof window !== 'undefined' ? window.innerHeight : 600;

  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <canvas
        ref={canvasRef}
        width={w}
        height={h}
        style={{ width: '100vw', height: '100vh', display: 'block', ...style }}
      />
      {expressions.length > 0 && (
        <div
          style={{
            position: 'absolute',
            left: 12,
            bottom: 12,
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            background: 'rgba(0,0,0,0.4)',
            padding: 8,
            borderRadius: 8,
          }}
        >
          <button
            onClick={() => startLipFlap({ rateHz: 6, amplitude: 1 })}
            style={{
              padding: '6px 10px',
              borderRadius: 6,
              border: '1px solid #888',
            }}
          >
            Lip Flap On
          </button>
          <button
            onClick={() => stopLipFlap(true)}
            style={{
              padding: '6px 10px',
              borderRadius: 6,
              border: '1px solid #888',
            }}
          >
            Lip Flap Off
          </button>
          {expressions.map((e) => (
            <button
              key={e.Name}
              onClick={() => void applyExpression(e.Name)}
              style={{
                padding: '6px 10px',
                borderRadius: 6,
                border: '1px solid #888',
              }}
            >
              {e.Name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
