import { Buffer } from 'buffer';

interface BrowserProcessShim {
  env: Record<string, string | undefined>;
  browser: boolean;
  version: string;
  nextTick: (fn: (...args: unknown[]) => void, ...args: unknown[]) => void;
  stdout: { write: () => boolean };
  stderr: { write: () => boolean };
}

const g = globalThis as unknown as {
  global?: typeof globalThis;
  Buffer?: typeof Buffer;
  setImmediate?: (fn: (...args: unknown[]) => void, ...args: unknown[]) => ReturnType<typeof setTimeout>;
  process?: Partial<BrowserProcessShim>;
};

if (typeof g.global === 'undefined') {
  g.global = globalThis;
}

if (typeof g.Buffer === 'undefined') {
  g.Buffer = Buffer;
}

if (typeof g.setImmediate === 'undefined') {
  g.setImmediate = (fn, ...args) => setTimeout(() => fn(...args), 0);
}

const proc = g.process ?? (g.process = {});
if (!proc.env) proc.env = {};
proc.browser = true;
if (typeof proc.version !== 'string') proc.version = 'v18.0.0';
if (typeof proc.nextTick !== 'function') {
  proc.nextTick = (fn, ...args) => {
    Promise.resolve().then(() => fn(...args));
  };
}
if (!proc.stdout) proc.stdout = { write: () => true };
if (!proc.stderr) proc.stderr = { write: () => true };
