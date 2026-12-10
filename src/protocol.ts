export const Mode = {
  SideBySide: 'side-by-side',
  Blend: 'blend',
  Split: 'split',
  PixelDiff: 'pixel-diff'
} as const;

export type Mode = (typeof Mode)[keyof typeof Mode];

export const modes = Object.values(Mode);
export const defaultMode: Mode = Mode.SideBySide;

export function isMode(value: unknown): value is Mode {
  return modes.some((mode) => mode === value);
}

export interface Comparison {
  preview?: boolean;
  before: { label: string; src: string };
  after: { label: string; src: string };
  diff: string | null;
  diffCount: number;
  diffPercentage: number;
}

export interface PreparedImages {
  before: string;
  after: string;
}

export type HostToWebviewMessage =
  | { type: 'prepare'; requestId: number; images: PreparedImages }
  | { type: 'comparison'; data: Comparison }
  | { type: 'busy' }
  | { type: 'error'; message: string };

export type WebviewToHostMessage =
  | { type: 'ready' }
  | { type: 'refresh' }
  | { type: 'prepared'; requestId: number; images: PreparedImages | null }
  | { type: 'preparation-error'; requestId: number; message: string }
  | { type: 'display-error'; message: string };

export interface ViewerState {
  mode: Mode;
  blend: number;
  split: number;
  scale: number;
  panX: number;
  panY: number;
  fitted: boolean;
}
