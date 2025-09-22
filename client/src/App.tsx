import { useRef, useState } from 'react';
import { AvatarAgent } from './components/AvatarAgent';

const MODEL_Y01 = '/Live2DModels/LiveroiD_A-Y01/LiveroiD_A-Y01.model3.json';
const MODEL_Y02 = '/Live2DModels/LiveroiD_A-Y02/LiveroiD_A-Y02.model3.json';

export default function App() {
  const [modelUrl, setModelUrl] = useState<string>(MODEL_Y01);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  return (
    <>
      <AvatarAgent modelUrl={modelUrl} />
      <div
        style={{
          position: 'fixed',
          top: 12,
          left: 12,
          display: 'flex',
          gap: 8,
          padding: 8,
          borderRadius: 8,
          background: 'rgba(0,0,0,0.4)',
          color: '#fff',
        }}
      >
        <label htmlFor="model-select">Model:</label>
        <select
          id="model-select"
          value={modelUrl}
          onChange={(e) => setModelUrl(e.target.value)}
          style={{ padding: '4px 8px', borderRadius: 6 }}
        >
          <option value={MODEL_Y01}>LiveroiD_A-Y01</option>
          <option value={MODEL_Y02}>LiveroiD_A-Y02</option>
        </select>
      </div>
      {/* Transcript is included in AvatarAgent by default */}
    </>
  );
}
