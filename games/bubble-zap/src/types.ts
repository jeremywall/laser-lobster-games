export interface Bubble {
  id: number;
  /** Position of the center, 0 to 100 across the board. */
  x: number;
  y: number;
  gold: boolean;
}

export interface State {
  phase: 'ready' | 'zapping' | 'done';
  /** Time left in this phase. A duration, because players' clocks disagree. */
  msLeft: number;
  bubbles: Bubble[];
  scores: Record<string, number>;
  lastZap: { bubbleId: number; playerId: string } | null;
}

export type Action = { zap: number };
