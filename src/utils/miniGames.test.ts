import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyReversiMove,
  canMove2048,
  countReversiDiscs,
  createInitial2048Board,
  createInitialReversiBoard,
  createInitialSnakeState,
  createMemoryDeck,
  getMax2048Tile,
  getValidReversiMoves,
  pickCpuReversiMove,
  slide2048Board,
  stepSnakeState,
} from './miniGames';

test('2048 engine merges lines, scores gains, and detects game over correctly', () => {
  const start = createInitial2048Board(() => 0.1);
  const nonZeroCount = start.flat().filter((n) => n > 0).length;
  assert.equal(nonZeroCount, 2);

  const board = [
    [2, 2, 4, 0],
    [4, 4, 4, 4],
    [0, 0, 0, 0],
    [2, 0, 2, 0],
  ];
  const left = slide2048Board(board, 'left');
  assert.equal(left.moved, true);
  assert.deepEqual(left.board[0], [4, 4, 0, 0]);
  assert.deepEqual(left.board[1], [8, 8, 0, 0]);
  assert.deepEqual(left.board[3], [4, 0, 0, 0]);
  assert.equal(left.scoreGained, 4 + 8 + 8 + 4);
  assert.equal(getMax2048Tile(left.board), 8);
  assert.equal(canMove2048(left.board), true);

  const locked = [
    [2, 4, 2, 4],
    [4, 2, 4, 2],
    [2, 4, 2, 4],
    [4, 2, 4, 2],
  ];
  assert.equal(canMove2048(locked), false);
});

test('Reversi engine validates moves, flips opponent discs, and lets CPU pick legal move', () => {
  const board = createInitialReversiBoard();
  assert.deepEqual(countReversiDiscs(board), { black: 2, white: 2, empty: 60 });

  const blackMoves = getValidReversiMoves(board, 1);
  assert.equal(blackMoves.length, 4);

  const illegal = applyReversiMove(board, 0, 0, 1);
  assert.equal(illegal, null);

  const afterBlack = applyReversiMove(board, 2, 3, 1);
  assert.ok(afterBlack);
  assert.deepEqual(countReversiDiscs(afterBlack!), { black: 4, white: 1, empty: 59 });

  const cpuPick = pickCpuReversiMove(afterBlack!, 2);
  assert.ok(cpuPick);
  const afterCpu = applyReversiMove(afterBlack!, cpuPick!.r, cpuPick!.c, 2);
  assert.ok(afterCpu);
});

test('Snake engine moves cleanly, ignores 180-degree reversals, eats apples, and crashes on walls', () => {
  const initial = createInitialSnakeState(10, () => 0.1);
  assert.equal(initial.alive, true);
  assert.equal(initial.snake.length, 3);

  // Trying to reverse straight left from right keeps heading right
  const step1 = stepSnakeState(initial, 'left');
  assert.equal(step1.crashed, false);
  assert.equal(step1.state.direction, 'right');

  // Place food right ahead of head and eat it
  const beforeEat = {
    ...initial,
    food: { x: initial.snake[0].x + 1, y: initial.snake[0].y },
  };
  const ate = stepSnakeState(beforeEat, 'right');
  assert.equal(ate.ateFood, true);
  assert.equal(ate.state.score, 10);
  assert.equal(ate.state.snake.length, 4);

  // Move right up to the edge -> crash
  const atWall = {
    gridSize: 10,
    snake: [
      { x: 9, y: 5 },
      { x: 8, y: 5 },
      { x: 7, y: 5 },
    ],
    direction: 'right' as const,
    food: { x: 1, y: 1 },
    score: 20,
    alive: true,
  };
  const wallCrash = stepSnakeState(atWall, 'right');
  assert.equal(wallCrash.crashed, true);
  assert.equal(wallCrash.state.alive, false);
});

test('Memory game deck generates 16 cards consisting of 8 emoji pairs', () => {
  const deck = createMemoryDeck(() => 0.42);
  assert.equal(deck.length, 16);
  const counts = new Map<string, number>();
  for (const card of deck) {
    assert.equal(card.matched, false);
    counts.set(card.emoji, (counts.get(card.emoji) ?? 0) + 1);
  }
  assert.equal(counts.size, 8);
  for (const cnt of counts.values()) {
    assert.equal(cnt, 2);
  }
});
