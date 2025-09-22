import React, { useRef, useState } from 'react';
import { useRealtimeAgent } from '../hooks/useRealtimeAgent';
import { Live2DCanvas } from './Live2DCanvas';

export interface AvatarAgentProps {
  modelUrl: string;
  tokenEndpoint?: string;
  showTranscript?: boolean;
  style?: React.CSSProperties;
}

export function AvatarAgent({
  modelUrl,
  tokenEndpoint,
  showTranscript = true,
  style,
}: AvatarAgentProps) {
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);
  const { audioElement, autoExpressionName, history } = useRealtimeAgent({
    audioElement: audioEl,
    tokenEndpoint,
  });

  return (
    <>
      <Live2DCanvas
        modelUrl={modelUrl}
        audioElement={audioElement || undefined}
        autoExpressionName={autoExpressionName}
        style={style}
      />
      <audio
        ref={(el) => {
          audioElRef.current = el;
          if (el) {
            el.autoplay = true;
            setAudioEl(el);
          }
        }}
        style={{ position: 'fixed', left: -9999, width: 1, height: 1 }}
      />
      {showTranscript && (
        <div
          style={{
            position: 'fixed',
            right: 12,
            bottom: 12,
            width: 360,
            maxHeight: '50vh',
            overflow: 'auto',
            background: 'rgba(0,0,0,0.5)',
            color: '#fff',
            padding: 8,
            borderRadius: 8,
            fontSize: 12,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              marginBottom: 6,
            }}
          >
            <strong>Transcript</strong>
          </div>
          <div style={{ display: 'grid', gap: 6 }}>
            {history.map((m, i) => (
              <div key={i} style={{ opacity: 0.9 }}>
                <span style={{ color: '#9ae6b4' }}>
                  {m.role === 'assistant' ? 'AI' : m.role}:
                </span>{' '}
                <span>{m.text}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
