import { useEffect, useRef } from 'react';
import { css, type SkyState } from '@/lib/sky';
import { FRAGMENT, VERTEX } from './skyShader';

/** Horizontal position 0–1. The sun and moon travel across the right, clear of the text. */
const across = (value: number) => 0.77 + value * 0.17;

function uniformsFor(sky: SkyState): Record<string, number[]> {
  return {
    u_top: sky.top,
    u_middle: sky.middle,
    u_horizon: sky.horizon,
    u_sun: [across(sky.sun.across), sky.sun.altitude],
    u_moon: [across(sky.moon.across), sky.moon.altitude],
    u_sunAlt: [sky.sun.altitude],
    u_moonAlt: [sky.moon.altitude],
    u_phase: [sky.moonPhase],
    u_cloud: [sky.cloud],
    u_rain: [sky.rain],
    u_snow: [sky.snow],
    u_fog: [sky.fog],
    u_storm: [sky.storm],
    u_wind: [sky.wind],
  };
}

function createProgram(gl: WebGLRenderingContext): WebGLProgram | null {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn('Sky shader failed to compile:', gl.getShaderInfoLog(shader));
      return null;
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

const FRAME_MS = 1000 / 30;

interface SkyCanvasProps {
  sky: SkyState;
  /** Height in pixels hidden behind the ribbon; the horizon sits above it. */
  baseHeight: number;
}

/** Paints the sky with WebGL. Without WebGL the gradient underneath still shows. */
export default function SkyCanvas({ sky, baseHeight }: SkyCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const target = useRef(sky);
  const base = useRef(baseHeight);
  const wake = useRef<() => void>(() => {});

  useEffect(() => {
    target.current = sky;
    base.current = baseHeight;
    wake.current();
  }, [sky, baseHeight]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas?.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!canvas || !gl) return;
    const program = createProgram(gl);
    if (!program) {
      canvas.style.display = 'none';
      return;
    }

    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const locations = new Map<string, WebGLUniformLocation | null>();
    const send = (name: string, value: number[]) => {
      if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name));
      const at = locations.get(name)!;
      if (value.length === 1) gl.uniform1fv(at, value);
      else if (value.length === 2) gl.uniform2fv(at, value);
      else gl.uniform3fv(at, value);
    };

    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const shown = uniformsFor(target.current);
    let frame = 0;
    let last = 0;
    let time = 20;
    let drift = 0;
    let onScreen = true;

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < FRAME_MS - 2) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;

      // Ease every value towards its target, so changing city or time blends the sky.
      const goal = uniformsFor(target.current);
      const ease = still.matches ? 1 : 1 - Math.exp(-dt * 5);
      for (const name in goal) {
        shown[name] = shown[name].map((v, i) => v + (goal[name][i] - v) * ease);
        send(name, shown[name]);
      }
      if (!still.matches) {
        time += dt;
        drift += dt * (0.006 + shown.u_wind[0] * 0.0007);
      }
      send('u_time', [time]);
      send('u_drift', [drift]);
      send('u_flip', [target.current.southern ? -1 : 1]);
      send('u_res', [canvas.width, canvas.height]);
      send('u_base', [base.current / Math.max(1, canvas.clientHeight)]);
      // Share of the width the text block can reach across.
      send('u_text', [Math.min(0.95, 660 / Math.max(1, canvas.clientWidth))]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Nothing moves under reduced motion, so one frame per change is enough.
      if (still.matches) cancelAnimationFrame(frame);
    };

    const run = () => {
      cancelAnimationFrame(frame);
      if (onScreen && !document.hidden) frame = requestAnimationFrame(draw);
    };
    wake.current = () => {
      if (still.matches) run();
    };

    const resize = new ResizeObserver(() => {
      const scale = Math.min(window.devicePixelRatio, 1.5) * (canvas.clientWidth > 1600 ? 0.6 : 0.8);
      canvas.width = Math.round(canvas.clientWidth * scale);
      canvas.height = Math.round(canvas.clientHeight * scale);
      gl.viewport(0, 0, canvas.width, canvas.height);
      run();
    });
    resize.observe(canvas);
    const visibility = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      run();
    });
    visibility.observe(canvas);
    document.addEventListener('visibilitychange', run);
    still.addEventListener('change', run);

    return () => {
      cancelAnimationFrame(frame);
      wake.current = () => {};
      resize.disconnect();
      visibility.disconnect();
      document.removeEventListener('visibilitychange', run);
      still.removeEventListener('change', run);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0"
      style={{
        background: `linear-gradient(to bottom, ${css(sky.top)}, ${css(sky.middle)} 55%, ${css(sky.horizon)})`,
      }}
    >
      <canvas ref={canvasRef} className="h-full w-full" />
    </div>
  );
}
