import type { RefObject } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Application } from '@pixi/app';
import { extensions } from '@pixi/extensions';
import { Ticker, TickerPlugin } from '@pixi/ticker';
import { InteractionManager } from '@pixi/interaction';
import { settings } from '@pixi/settings';
import { Live2DModel, Cubism4InternalModel } from 'pixi-live2d-display/cubism4';
import type { CubismSpec } from 'pixi-live2d-display/cubism4';

export interface UseLive2DOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  modelUrl: string;
  backgroundAlpha?: number;
}

export interface UseLive2DResult {
  ready: boolean;
  error?: string;
  expressions: CubismSpec.Expression[];
  applyExpression: (name: string) => Promise<void>;
  setMouthOpen: (value01: number) => void;
  startLipFlap: (options?: { rateHz?: number; amplitude?: number }) => void;
  stopLipFlap: (reset?: boolean) => void;
}

export function useLive2D({
  canvasRef,
  modelUrl,
  backgroundAlpha = 0,
}: UseLive2DOptions): UseLive2DResult {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [expressions, setExpressions] = useState<CubismSpec.Expression[]>([]);

  const didRegisterRef = useRef(false);
  const appRef = useRef<Application | null>(null);
  const modelRef = useRef<Live2DModel | null>(null);
  const cancelledRef = useRef(false);
  const onResizeRef = useRef<(() => void) | null>(null);
  const lipStateRef = useRef<{
    active: boolean;
    phase: number;
    rateHz: number;
    amplitude: number;
  }>({
    active: false,
    phase: 0,
    rateHz: 6,
    amplitude: 1,
  });
  const lipTickRef = useRef<((delta: number) => void) | null>(null);

  useEffect(() => {
    if (!didRegisterRef.current) {
      Live2DModel.registerTicker(Ticker);
      try {
        extensions.add(TickerPlugin, InteractionManager);
      } catch {}
      settings.ROUND_PIXELS = true;
      didRegisterRef.current = true;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    const app = new Application({
      view: canvas,
      autoStart: true,
      backgroundAlpha,
      antialias: true,
      autoDensity: true,
      resolution: window.devicePixelRatio || 1,
    });

    appRef.current = app;

    const resizeRenderer = () => {
      const w = Math.max(window.innerWidth, 320);
      const h = Math.max(window.innerHeight, 240);
      app.renderer.resize(w, h);
    };
    resizeRenderer();
    window.addEventListener('resize', resizeRenderer);

    cancelledRef.current = false;

    // Lip flap ticker (disabled until startLipFlap is called)
    lipTickRef.current = () => {
      const app = appRef.current;
      const model = modelRef.current;
      if (!app || !model) return;
      const state = lipStateRef.current;
      if (!state.active) return;
      const dt = app.ticker.deltaMS / 1000;
      state.phase += dt * state.rateHz * Math.PI * 2;
      const open = Math.max(
        0,
        Math.min(1, (Math.sin(state.phase) * 0.5 + 0.5) * state.amplitude)
      );
      if (model.internalModel instanceof Cubism4InternalModel) {
        model.internalModel.coreModel.setParameterValueById(
          'ParamMouthOpenY',
          open
        );
      }
    };
    if (lipTickRef.current) app.ticker.add(lipTickRef.current);

    // Model is managed in a separate effect

    return () => {
      cancelledRef.current = true;
      window.removeEventListener('resize', resizeRenderer);
      if (onResizeRef.current)
        window.removeEventListener('resize', onResizeRef.current);
      const app = appRef.current;
      try {
        if (app && lipTickRef.current) {
          app.ticker.remove(lipTickRef.current);
        }
        if (modelRef.current && app) {
          try {
            app.stage.removeChild(modelRef.current);
          } catch {}
          modelRef.current.destroy();
          modelRef.current = null;
        }
        if (app) {
          app.stop();
          app.destroy(false);
        }
      } finally {
        appRef.current = null;
      }
    };
  }, [canvasRef, backgroundAlpha]);

  // Load/replace model when modelUrl changes
  useEffect(() => {
    const app = appRef.current;
    if (!app) return;

    setReady(false);
    setError(undefined);
    setExpressions([]);

    let cancelled = false;

    const nextFrame = () =>
      new Promise<void>((resolve) => app.ticker.addOnce(() => resolve()));

    (async () => {
      try {
        // Parse expression names from model JSON
        try {
          const specRes = await fetch(modelUrl);
          if (specRes.ok) {
            const spec = (await specRes.json()) as CubismSpec.ModelJSON;
            const exprs: CubismSpec.Expression[] | undefined =
              spec.FileReferences?.Expressions;
            if (!cancelled && exprs && exprs.length) setExpressions(exprs);
          }
        } catch {}

        const m = await Live2DModel.from(modelUrl);
        if (cancelled) {
          m.destroy();
          return;
        }

        // remove old model if any
        if (modelRef.current) {
          try {
            app.stage.removeChild(modelRef.current);
          } catch {}
          modelRef.current.destroy();
          modelRef.current = null;
        }

        modelRef.current = m;
        app.stage.addChild(m);

        await nextFrame();
        await nextFrame();

        const fit = () => {
          const model = modelRef.current;
          if (!model) return;
          app.renderer.render(app.stage);
          const b = model.getBounds();
          const bw = Math.max(1, b.width);
          const bh = Math.max(1, b.height);
          const rw = app.renderer.width as number;
          const rh = app.renderer.height as number;
          const scaleFit = Math.min(rw / bw, rh / bh) * 0.9;
          const scale = Math.max(0.001, Math.min(scaleFit, 1));
          model.anchor.set(0.5, 0.5);
          model.scale.set(scale);
          model.position.set(app.screen.width / 2, app.screen.height / 2);
        };

        fit();
        if (onResizeRef.current)
          window.removeEventListener('resize', onResizeRef.current);
        onResizeRef.current = async () => {
          const w = Math.max(window.innerWidth, 320);
          const h = Math.max(window.innerHeight, 240);
          app.renderer.resize(w, h);
          await nextFrame();
          fit();
        };
        window.addEventListener('resize', onResizeRef.current);

        setReady(true);
      } catch (e: any) {
        if (!cancelled) setError(e?.message ?? 'Failed to load Live2D model');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [modelUrl]);

  const applyExpression = async (name: string) => {
    const model = modelRef.current;
    if (!model) return;
    await model.expression(name);
  };

  const setMouthOpen = (value01: number) => {
    const model = modelRef.current;
    if (!model) return;
    const v = Math.max(0, Math.min(1, value01));
    if (model.internalModel instanceof Cubism4InternalModel) {
      model.internalModel.coreModel.setParameterValueById('ParamMouthOpenY', v);
    }
  };

  const startLipFlap = (options?: { rateHz?: number; amplitude?: number }) => {
    if (options?.rateHz !== undefined)
      lipStateRef.current.rateHz = options.rateHz;
    if (options?.amplitude !== undefined)
      lipStateRef.current.amplitude = options.amplitude;
    lipStateRef.current.active = true;
  };

  const stopLipFlap = (reset: boolean = true) => {
    lipStateRef.current.active = false;
    if (reset) setMouthOpen(0);
  };

  return {
    ready,
    error,
    expressions,
    applyExpression,
    setMouthOpen,
    startLipFlap,
    stopLipFlap,
  };
}
