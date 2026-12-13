// Pure mini-game engines (2048, Reversi/Othello, Snake, Emoji Memory) & Local High Scores

export type MiniGameId = '2048' | 'reversi' | 'snake' | 'memory';

export interface GameHighScores {
  best2048: number;
  bestSnake: number;
  reversiWins: number;
  bestMemoryMoves: number;
}

const STORAGE_GAME_SCORES_KEY = 'line_chat_mini_game_scores_v1';

export const DEFAULT_GAME_SCORES: GameHighScores = {
  best2048: 0,
  bestSnake: 0,
  reversiWins: 0,
  bestMemoryMoves: 0,
};

export function loadGameHighScores(): GameHighScores {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_GAME_SCORES };
    }
    const raw = window.localStorage.getItem(STORAGE_GAME_SCORES_KEY);
    if (!raw) return { ...DEFAULT_GAME_SCORES };
    const parsed = JSON.parse(raw) as Partial<GameHighScores>;
    return {
      best2048: typeof parsed.best2048 === 'number' && parsed.best2048 > 0 ? parsed.best2048 : 0,
      bestSnake: typeof parsed.bestSnake === 'number' && parsed.bestSnake > 0 ? parsed.bestSnake : 0,
      reversiWins:
        typeof parsed.reversiWins === 'number' && parsed.reversiWins > 0 ? parsed.reversiWins : 0,
      bestMemoryMoves:
        typeof parsed.bestMemoryMoves === 'number' && parsed.bestMemoryMoves > 0
          ? parsed.bestMemoryMoves
          : 0,
    };
  } catch {
    return { ...DEFAULT_GAME_SCORES };
  }
}

export function saveGameHighScores(next: GameHighScores): GameHighScores {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_GAME_SCORES_KEY, JSON.stringify(next));
    }
  } catch {
    // Non-fatal storage error
  }
  return next;
}

// ============================================================================
// 1. 2048 Engine (4x4)
// ============================================================================

export type Board2048 = number[][];
export type Direction2048 = 'up' | 'down' | 'left' | 'right';

export function clone2048Board(board: Board2048): Board2048 {
  return board.map((row) => [...row]);
}

export function spawn2048Tile(board: Board2048, randFn: () => number = Math.random): Board2048 {
  const empty: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (board[r][c] === 0) {
        empty.push({ r, c });
      }
    }
  }
  if (empty.length === 0) return board;
  const pickIdx = Math.min(empty.length - 1, Math.floor(Math.max(0, randFn()) * empty.length));
  const cell = empty[pickIdx];
  const next = clone2048Board(board);
  next[cell.r][cell.c] = randFn() < 0.9 ? 2 : 4;
  return next;
}

export function createInitial2048Board(randFn: () => number = Math.random): Board2048 {
  const empty: Board2048 = [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];
  return spawn2048Tile(spawn2048Tile(empty, randFn), randFn);
}

function slideLineLeft(line: number[]): { next: number[]; gained: number; moved: boolean } {
  const nonZero = line.filter((n) => n !== 0);
  const merged: number[] = [];
  let gained = 0;
  let i = 0;
  while (i < nonZero.length) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const val = nonZero[i] * 2;
      merged.push(val);
      gained += val;
      i += 2;
    } else {
      merged.push(nonZero[i]);
      i += 1;
    }
  }
  while (merged.length < 4) merged.push(0);
  const moved = merged.some((v, idx) => v !== line[idx]);
  return { next: merged, gained, moved };
}

export function slide2048Board(
  board: Board2048,
  dir: Direction2048
): { board: Board2048; scoreGained: number; moved: boolean } {
  const next = clone2048Board(board);
  let scoreGained = 0;
  let anyMoved = false;

  if (dir === 'left' || dir === 'right') {
    for (let r = 0; r < 4; r++) {
      const row = dir === 'left' ? [...board[r]] : [...board[r]].reverse();
      const res = slideLineLeft(row);
      const finalRow = dir === 'left' ? res.next : [...res.next].reverse();
      next[r] = finalRow;
      scoreGained += res.gained;
      if (res.moved) anyMoved = true;
    }
  } else {
    for (let c = 0; c < 4; c++) {
      const col = [board[0][c], board[1][c], board[2][c], board[3][c]];
      const ordered = dir === 'up' ? col : [...col].reverse();
      const res = slideLineLeft(ordered);
      const finalCol = dir === 'up' ? res.next : [...res.next].reverse();
      for (let r = 0; r < 4; r++) {
        next[r][c] = finalCol[r];
      }
      scoreGained += res.gained;
      if (res.moved) anyMoved = true;
    }
  }

  return { board: next, scoreGained, moved: anyMoved };
}

export function canMove2048(board: Board2048): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const v = board[r][c];
      if (v === 0) return true;
      if (r + 1 < 4 && board[r + 1][c] === v) return true;
      if (c + 1 < 4 && board[r][c + 1] === v) return true;
    }
  }
  return false;
}

export function getMax2048Tile(board: Board2048): number {
  let max = 0;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (board[r][c] > max) max = board[r][c];
    }
  }
  return max;
}

// ============================================================================
// 2. Reversi / Othello Engine (8x8)
// ============================================================================

export type ReversiCell = 0 | 1 | 2; // 0: empty, 1: black (player), 2: white (CPU)
export type ReversiBoard = ReversiCell[][];

const REVERSI_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];

const REVERSI_WEIGHTS: ReadonlyArray<ReadonlyArray<number>> = [
  [100, -25, 10, 5, 5, 10, -25, 100],
  [-25, -40, -5, -5, -5, -5, -40, -25],
  [10, -5, 4, 2, 2, 4, -5, 10],
  [5, -5, 2, 1, 1, 2, -5, 5],
  [5, -5, 2, 1, 1, 2, -5, 5],
  [10, -5, 4, 2, 2, 4, -5, 10],
  [-25, -40, -5, -5, -5, -5, -40, -25],
  [100, -25, 10, 5, 5, 10, -25, 100],
];

export function createInitialReversiBoard(): ReversiBoard {
  const b: ReversiBoard = Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => 0 as ReversiCell)
  );
  b[3][3] = 2;
  b[3][4] = 1;
  b[4][3] = 1;
  b[4][4] = 2;
  return b;
}

export function getFlippedDiscsForMove(
  board: ReversiBoard,
  row: number,
  col: number,
  player: 1 | 2
): Array<{ r: number; c: number }> {
  if (row < 0 || row >= 8 || col < 0 || col >= 8 || board[row][col] !== 0) {
    return [];
  }
  const opponent: ReversiCell = player === 1 ? 2 : 1;
  const flips: Array<{ r: number; c: number }> = [];

  for (const [dr, dc] of REVERSI_DIRS) {
    const line: Array<{ r: number; c: number }> = [];
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8 && board[r][c] === opponent) {
      line.push({ r, c });
      r += dr;
      c += dc;
    }
    if (line.length > 0 && r >= 0 && r < 8 && c >= 0 && c < 8 && board[r][c] === player) {
      flips.push(...line);
    }
  }
  return flips;
}

export function getValidReversiMoves(
  board: ReversiBoard,
  player: 1 | 2
): Array<{ r: number; c: number; flips: number }> {
  const moves: Array<{ r: number; c: number; flips: number }> = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const flipped = getFlippedDiscsForMove(board, r, c, player);
      if (flipped.length > 0) {
        moves.push({ r, c, flips: flipped.length });
      }
    }
  }
  return moves;
}

export function applyReversiMove(
  board: ReversiBoard,
  row: number,
  col: number,
  player: 1 | 2
): ReversiBoard | null {
  const flipped = getFlippedDiscsForMove(board, row, col, player);
  if (flipped.length === 0) return null;
  const next = board.map((line) => [...line]);
  next[row][col] = player;
  for (const pos of flipped) {
    next[pos.r][pos.c] = player;
  }
  return next;
}

export function pickCpuReversiMove(
  board: ReversiBoard,
  cpuPlayer: 1 | 2 = 2
): { r: number; c: number } | null {
  const moves = getValidReversiMoves(board, cpuPlayer);
  if (moves.length === 0) return null;
  let best = moves[0];
  let bestScore = -Infinity;
  for (const m of moves) {
    const posWeight = REVERSI_WEIGHTS[m.r]?.[m.c] ?? 0;
    const score = posWeight + m.flips * 1.5;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return { r: best.r, c: best.c };
}

export function countReversiDiscs(board: ReversiBoard): {
  black: number;
  white: number;
  empty: number;
} {
  let black = 0;
  let white = 0;
  let empty = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c] === 1) black += 1;
      else if (board[r][c] === 2) white += 1;
      else empty += 1;
    }
  }
  return { black, white, empty };
}

// ============================================================================
// 3. Snake Dash Pure Grid Engine (Canvas2D backed)
// ============================================================================

export interface SnakePoint {
  x: number;
  y: number;
}

export type SnakeDirection = 'up' | 'down' | 'left' | 'right';

export interface SnakeState {
  gridSize: number;
  snake: SnakePoint[];
  direction: SnakeDirection;
  food: SnakePoint;
  score: number;
  alive: boolean;
}

export function isOppositeSnakeDirection(a: SnakeDirection, b: SnakeDirection): boolean {
  return (
    (a === 'up' && b === 'down') ||
    (a === 'down' && b === 'up') ||
    (a === 'left' && b === 'right') ||
    (a === 'right' && b === 'left')
  );
}

export function spawnSnakeFood(
  gridSize: number,
  snake: ReadonlyArray<SnakePoint>,
  randFn: () => number = Math.random
): SnakePoint {
  const occupied = new Set(snake.map((p) => `${p.x},${p.y}`));
  const available: SnakePoint[] = [];
  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      if (!occupied.has(`${x},${y}`)) {
        available.push({ x, y });
      }
    }
  }
  if (available.length === 0) return { x: 0, y: 0 };
  const idx = Math.min(available.length - 1, Math.floor(Math.max(0, randFn()) * available.length));
  return available[idx];
}

export function createInitialSnakeState(
  gridSize: number = 16,
  randFn: () => number = Math.random
): SnakeState {
  const startX = Math.max(3, Math.floor(gridSize * 0.3));
  const midY = Math.floor(gridSize / 2);
  const snake: SnakePoint[] = [
    { x: startX, y: midY },
    { x: startX - 1, y: midY },
    { x: startX - 2, y: midY },
  ];
  return {
    gridSize,
    snake,
    direction: 'right',
    food: spawnSnakeFood(gridSize, snake, randFn),
    score: 0,
    alive: true,
  };
}

export function stepSnakeState(
  state: SnakeState,
  nextDirection?: SnakeDirection,
  randFn: () => number = Math.random
): { state: SnakeState; ateFood: boolean; crashed: boolean } {
  if (!state.alive) {
    return { state, ateFood: false, crashed: false };
  }

  const direction =
    nextDirection && !isOppositeSnakeDirection(state.direction, nextDirection)
      ? nextDirection
      : state.direction;

  const head = state.snake[0];
  const delta =
    direction === 'up'
      ? { x: 0, y: -1 }
      : direction === 'down'
        ? { x: 0, y: 1 }
        : direction === 'left'
          ? { x: -1, y: 0 }
          : { x: 1, y: 0 };

  const newHead: SnakePoint = {
    x: head.x + delta.x,
    y: head.y + delta.y,
  };

  if (
    newHead.x < 0 ||
    newHead.x >= state.gridSize ||
    newHead.y < 0 ||
    newHead.y >= state.gridSize
  ) {
    return {
      state: { ...state, direction, alive: false },
      ateFood: false,
      crashed: true,
    };
  }

  const willEat = newHead.x === state.food.x && newHead.y === state.food.y;
  const bodyToCheck = willEat ? state.snake : state.snake.slice(0, -1);
  if (bodyToCheck.some((p) => p.x === newHead.x && p.y === newHead.y)) {
    return {
      state: { ...state, direction, alive: false },
      ateFood: false,
      crashed: true,
    };
  }

  const nextSnake = willEat
    ? [newHead, ...state.snake]
    : [newHead, ...state.snake.slice(0, -1)];

  const nextFood = willEat ? spawnSnakeFood(state.gridSize, nextSnake, randFn) : state.food;

  return {
    state: {
      ...state,
      snake: nextSnake,
      direction,
      food: nextFood,
      score: willEat ? state.score + 10 : state.score,
      alive: true,
    },
    ateFood: willEat,
    crashed: false,
  };
}

// ============================================================================
// 4. Emoji Memory Deck Generator (4x4 = 8 pairs)
// ============================================================================

export const MEMORY_EMOJIS = ['🍕', '🚀', '🐱', '🌸', '🎮', '💎', '🌈', '🍣'] as const;

export interface MemoryCardItem {
  id: number;
  emoji: string;
  matched: boolean;
}

export function createMemoryDeck(randFn: () => number = Math.random): MemoryCardItem[] {
  const pool = [...MEMORY_EMOJIS, ...MEMORY_EMOJIS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.max(0, Math.min(0.999999, randFn())) * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.map((emoji, idx) => ({
    id: idx,
    emoji,
    matched: false,
  }));
}
