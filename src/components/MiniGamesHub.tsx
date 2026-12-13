import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Gamepad2,
  Play,
  RotateCcw,
  Share2,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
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
  loadGameHighScores,
  pickCpuReversiMove,
  saveGameHighScores,
  slide2048Board,
  spawn2048Tile,
  stepSnakeState,
  type Board2048,
  type Direction2048,
  type GameHighScores,
  type MemoryCardItem,
  type MiniGameId,
  type ReversiBoard,
  type SnakeDirection,
  type SnakeState,
} from '../utils/miniGames';

interface MiniGamesHubProps {
  activeRoomName?: string | null;
  onShareScoreToChat?: (summaryText: string) => Promise<void>;
}

const GAME_CARDS: ReadonlyArray<{
  id: MiniGameId;
  title: string;
  subtitle: string;
  accent: string;
}> = [
  { id: '2048', title: '2048', subtitle: '数字を合体して2048を目指せ', accent: 'from-amber-500 to-orange-500' },
  { id: 'reversi', title: 'リバーシ', subtitle: '8×8 CPU対戦オセロ', accent: 'from-emerald-600 to-teal-600' },
  { id: 'snake', title: 'スネーク', subtitle: 'Canvas2D アーケード', accent: 'from-sky-600 to-indigo-600' },
  { id: 'memory', title: '神経衰弱', subtitle: '絵文字ペア早見つけ', accent: 'from-rose-500 to-fuchsia-600' },
];

const TILE_COLORS: Record<number, string> = {
  0: 'bg-slate-200/70 text-transparent',
  2: 'bg-slate-100 text-slate-800',
  4: 'bg-amber-50 text-slate-800',
  8: 'bg-orange-200 text-slate-900',
  16: 'bg-orange-400 text-white',
  32: 'bg-rose-400 text-white',
  64: 'bg-rose-600 text-white',
  128: 'bg-amber-300 text-slate-950',
  256: 'bg-amber-400 text-slate-950',
  512: 'bg-yellow-500 text-slate-950',
  1024: 'bg-emerald-500 text-white',
  2048: 'bg-gradient-to-br from-amber-400 to-rose-500 text-white shadow-md',
};

export function MiniGamesHub({ activeRoomName, onShareScoreToChat }: MiniGamesHubProps) {
  const [selectedGame, setSelectedGame] = useState<MiniGameId>('2048');
  const [scores, setScores] = useState<GameHighScores>(() => loadGameHighScores());
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [shareFeedback, setShareFeedback] = useState('');
  const audioCtxRef = useRef<AudioContext | null>(null);

  const playTone = useCallback(
    (freq: number, durationSec: number = 0.06, type: OscillatorType = 'triangle') => {
      if (!soundEnabled || typeof window === 'undefined') return;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.06, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + durationSec);
      } catch {
        // Web Audio muted/unsupported fallback
      }
    },
    [soundEnabled]
  );

  const updateHighScore = useCallback((patch: Partial<GameHighScores>) => {
    setScores((prev) => {
      const next = { ...prev, ...patch };
      return saveGameHighScores(next);
    });
  }, []);

  const handleShare = async (text: string) => {
    if (!onShareScoreToChat) return;
    await onShareScoreToChat(text);
    setShareFeedback('トークにスコアを送信しました！');
    window.setTimeout(() => setShareFeedback(''), 2200);
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-50 overflow-hidden">
      <header className="h-14 shrink-0 px-4 border-b border-slate-200 flex items-center justify-between gap-2 bg-white">
        <div className="flex items-center gap-2 min-w-0">
          <Gamepad2 className="w-4 h-4 text-[#06C755] shrink-0" aria-hidden="true" />
          <h1 className="text-lg font-extrabold text-slate-900 tracking-tight truncate">
            ミニゲーム
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setSoundEnabled((prev) => !prev)}
          aria-label={soundEnabled ? '効果音をオフにする' : '効果音をオンにする'}
          className="min-h-[36px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
        >
          {soundEnabled ? (
            <Volume2 className="w-3.5 h-3.5 text-[#06C755]" aria-hidden="true" />
          ) : (
            <VolumeX className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          )}
          <span>{soundEnabled ? '音ON' : '消音'}</span>
        </button>
      </header>

      <div className="flex-1 overflow-y-auto chat-scroll p-3">
        <div className="w-full max-w-2xl mx-auto space-y-3">
        {/* Game Picker Grid */}
        <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="ミニゲーム一覧">
          {GAME_CARDS.map((card) => {
            const active = selectedGame === card.id;
            return (
              <button
                key={card.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`minigame-select-${card.id}`}
                onClick={() => setSelectedGame(card.id)}
                className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  active
                    ? 'border-[#06C755] bg-white ring-2 ring-[#06C755]/25 shadow-sm'
                    : 'border-slate-200 bg-white/80 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`px-2 py-0.5 rounded-lg bg-gradient-to-r ${card.accent} text-white text-[11px] font-extrabold`}
                  >
                    {card.title}
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 mt-1.5 truncate">{card.subtitle}</p>
              </button>
            );
          })}
        </div>

        {shareFeedback && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-bold text-[#059642] text-center">
            {shareFeedback}
          </div>
        )}

        {selectedGame === '2048' && (
          <Game2048Panel
            bestScore={scores.best2048}
            onBestScore={(val) => updateHighScore({ best2048: val })}
            playTone={playTone}
            canShare={Boolean(activeRoomName && onShareScoreToChat)}
            onShare={(score, maxTile) =>
              void handleShare(`🎮 【ミニゲーム 2048】スコア **${score}**（最大タイル: ${maxTile}）を達成しました！`)
            }
          />
        )}

        {selectedGame === 'reversi' && (
          <GameReversiPanel
            wins={scores.reversiWins}
            onWin={() => updateHighScore({ reversiWins: scores.reversiWins + 1 })}
            playTone={playTone}
            canShare={Boolean(activeRoomName && onShareScoreToChat)}
            onShare={(black, white) =>
              void handleShare(`⚪⚫ 【ミニゲーム リバーシ】黒 ${black} vs 白 ${white} で対戦しました！`)
            }
          />
        )}

        {selectedGame === 'snake' && (
          <GameSnakePanel
            bestScore={scores.bestSnake}
            onBestScore={(val) => updateHighScore({ bestSnake: val })}
            playTone={playTone}
            canShare={Boolean(activeRoomName && onShareScoreToChat)}
            onShare={(score) =>
              void handleShare(`🐍 【ミニゲーム スネーク】スコア **${score}** を記録しました！`)
            }
          />
        )}

        {selectedGame === 'memory' && (
          <GameMemoryPanel
            bestMoves={scores.bestMemoryMoves}
            onBestMoves={(moves) => updateHighScore({ bestMemoryMoves: moves })}
            playTone={playTone}
            canShare={Boolean(activeRoomName && onShareScoreToChat)}
            onShare={(moves) =>
              void handleShare(`🃏 【ミニゲーム 絵文字神経衰弱】**${moves}手** で全ペア揃えました！`)
            }
          />
        )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Subgame 1: 2048
// ============================================================================

function Game2048Panel({
  bestScore,
  onBestScore,
  playTone,
  canShare,
  onShare,
}: {
  bestScore: number;
  onBestScore: (score: number) => void;
  playTone: (freq: number, dur?: number) => void;
  canShare: boolean;
  onShare: (score: number, maxTile: number) => void;
}) {
  const [board, setBoard] = useState<Board2048>(() => createInitial2048Board());
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);

  const reset = () => {
    setBoard(createInitial2048Board());
    setScore(0);
    setGameOver(false);
    playTone(440);
  };

  const move = useCallback(
    (dir: Direction2048) => {
      if (gameOver) return;
      const res = slide2048Board(board, dir);
      if (!res.moved) return;
      const spawned = spawn2048Tile(res.board);
      const nextScore = score + res.scoreGained;
      setBoard(spawned);
      setScore(nextScore);
      if (nextScore > bestScore) onBestScore(nextScore);
      playTone(res.scoreGained > 0 ? 620 : 320, 0.05);
      if (!canMove2048(spawned)) {
        setGameOver(true);
        playTone(190, 0.18);
      }
    },
    [bestScore, board, gameOver, onBestScore, playTone, score]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
      if (e.key === 'ArrowUp' || e.key === 'w') {
        e.preventDefault();
        move('up');
      } else if (e.key === 'ArrowDown' || e.key === 's') {
        e.preventDefault();
        move('down');
      } else if (e.key === 'ArrowLeft' || e.key === 'a') {
        e.preventDefault();
        move('left');
      } else if (e.key === 'ArrowRight' || e.key === 'd') {
        e.preventDefault();
        move('right');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move]);

  const maxTile = getMax2048Tile(board);

  return (
    <div
      data-testid="minigame-2048"
      className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="px-2.5 py-1 rounded-xl bg-slate-900 text-white">
            <span className="text-[10px] text-slate-300 block leading-none">SCORE</span>
            <span className="text-sm font-extrabold tabular-nums">{score}</span>
          </div>
          <div className="px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
            <span className="text-[10px] text-amber-700 block leading-none">BEST</span>
            <span className="text-sm font-extrabold tabular-nums">{bestScore}</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {canShare && score > 0 && (
            <button
              type="button"
              onClick={() => onShare(score, maxTile)}
              className="min-h-[36px] px-2.5 rounded-xl bg-[#06C755]/12 text-[#059642] text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>共有</span>
            </button>
          )}
          <button
            type="button"
            onClick={reset}
            aria-label="2048をリセット"
            className="min-h-[36px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>やり直す</span>
          </button>
        </div>
      </div>

      <div className="relative bg-slate-300/80 rounded-2xl p-2 grid grid-cols-4 gap-2 max-w-[300px] mx-auto aspect-square">
        {board.flatMap((row, r) =>
          row.map((val, c) => (
            <div
              key={`${r}-${c}`}
              className={`rounded-xl flex items-center justify-center font-black tabular-nums select-none transition-colors ${
                val >= 1000 ? 'text-sm' : val >= 100 ? 'text-base' : 'text-lg'
              } ${TILE_COLORS[val] ?? 'bg-slate-900 text-white'}`}
            >
              {val > 0 ? val : ''}
            </div>
          ))
        )}

        {gameOver && (
          <div className="absolute inset-0 bg-slate-950/75 rounded-2xl flex flex-col items-center justify-center gap-2.5 text-white p-4 text-center">
            <Trophy className="w-8 h-8 text-amber-300" aria-hidden="true" />
            <p className="text-base font-extrabold">ゲーム終了！</p>
            <p className="text-xs text-white/80 tabular-nums">
              最終スコア: {score} / 最大: {maxTile}
            </p>
            <button
              type="button"
              onClick={reset}
              className="min-h-[40px] px-4 rounded-xl bg-[#06C755] text-white text-xs font-bold cursor-pointer"
            >
              もう一度遊ぶ
            </button>
          </div>
        )}
      </div>

      {/* Touch Directional Controls (>= 44px hitboxes) */}
      <div className="grid grid-cols-3 gap-1.5 max-w-[180px] mx-auto">
        <div />
        <button
          type="button"
          onClick={() => move('up')}
          aria-label="上にスライド"
          className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 active:bg-slate-300 flex items-center justify-center text-slate-800 cursor-pointer"
        >
          <ArrowUp className="w-5 h-5" aria-hidden="true" />
        </button>
        <div />
        <button
          type="button"
          onClick={() => move('left')}
          aria-label="左にスライド"
          className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 active:bg-slate-300 flex items-center justify-center text-slate-800 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => move('down')}
          aria-label="下にスライド"
          className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 active:bg-slate-300 flex items-center justify-center text-slate-800 cursor-pointer"
        >
          <ArrowDown className="w-5 h-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => move('right')}
          aria-label="右にスライド"
          className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 active:bg-slate-300 flex items-center justify-center text-slate-800 cursor-pointer"
        >
          <ArrowRight className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// Subgame 2: Reversi / Othello (8x8 vs CPU)
// ============================================================================

function GameReversiPanel({
  wins,
  onWin,
  playTone,
  canShare,
  onShare,
}: {
  wins: number;
  onWin: () => void;
  playTone: (freq: number, dur?: number) => void;
  canShare: boolean;
  onShare: (black: number, white: number) => void;
}) {
  const [board, setBoard] = useState<ReversiBoard>(() => createInitialReversiBoard());
  const [turn, setTurn] = useState<1 | 2>(1);
  const [statusMsg, setStatusMsg] = useState('あなたの番です（黒）');
  const [finished, setFinished] = useState(false);

  const counts = countReversiDiscs(board);
  const validMoves = turn === 1 && !finished ? getValidReversiMoves(board, 1) : [];

  const reset = () => {
    setBoard(createInitialReversiBoard());
    setTurn(1);
    setFinished(false);
    setStatusMsg('あなたの番です（黒）');
    playTone(460);
  };

  const finalizeMatch = useCallback(
    (finalBoard: ReversiBoard) => {
      const c = countReversiDiscs(finalBoard);
      setFinished(true);
      if (c.black > c.white) {
        setStatusMsg(`🎉 あなたの勝ち！（黒 ${c.black} - 白 ${c.white}）`);
        onWin();
        playTone(740, 0.14);
      } else if (c.white > c.black) {
        setStatusMsg(`CPUの勝ち（黒 ${c.black} - 白 ${c.white}）`);
        playTone(220, 0.14);
      } else {
        setStatusMsg(`引き分け（黒 ${c.black} - 白 ${c.white}）`);
      }
    },
    [onWin, playTone]
  );

  // CPU Turn handler
  useEffect(() => {
    if (finished || turn !== 2) return;
    const timer = window.setTimeout(() => {
      const cpuMove = pickCpuReversiMove(board, 2);
      if (!cpuMove) {
        const playerMoves = getValidReversiMoves(board, 1);
        if (playerMoves.length === 0) {
          finalizeMatch(board);
        } else {
          setStatusMsg('CPUはパスしました。あなたの番（黒）');
          setTurn(1);
        }
        return;
      }
      const next = applyReversiMove(board, cpuMove.r, cpuMove.c, 2) ?? board;
      playTone(400, 0.04);
      setBoard(next);

      const playerMoves = getValidReversiMoves(next, 1);
      const nextCpuMoves = getValidReversiMoves(next, 2);
      if (playerMoves.length > 0) {
        setTurn(1);
        setStatusMsg('あなたの番です（黒）');
      } else if (nextCpuMoves.length > 0) {
        setStatusMsg('あなたは打てる場所がありません（パス）');
        // keep turn === 2 -> effect re-runs cleanly
      } else {
        finalizeMatch(next);
      }
    }, 360);
    return () => window.clearTimeout(timer);
  }, [board, finalizeMatch, finished, playTone, turn]);

  const handleCellClick = (r: number, c: number) => {
    if (finished || turn !== 1) return;
    const next = applyReversiMove(board, r, c, 1);
    if (!next) return;
    playTone(540, 0.05);
    setBoard(next);

    const cpuMoves = getValidReversiMoves(next, 2);
    const playerMoves = getValidReversiMoves(next, 1);
    if (cpuMoves.length > 0) {
      setTurn(2);
      setStatusMsg('CPU思考中（白）...');
    } else if (playerMoves.length > 0) {
      setStatusMsg('CPUはパスしました。続けてあなたの番（黒）');
    } else {
      finalizeMatch(next);
    }
  };

  return (
    <div
      data-testid="minigame-reversi"
      className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold">
          <span className="px-2.5 py-1 rounded-xl bg-slate-900 text-white tabular-nums">
            ⚫ {counts.black}
          </span>
          <span className="px-2.5 py-1 rounded-xl bg-slate-100 border border-slate-300 text-slate-900 tabular-nums">
            ⚪ {counts.white}
          </span>
          <span className="text-[11px] text-amber-700 font-bold tabular-nums">
            {wins}勝
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {canShare && finished && (
            <button
              type="button"
              onClick={() => onShare(counts.black, counts.white)}
              className="min-h-[34px] px-2.5 rounded-xl bg-[#06C755]/12 text-[#059642] text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>共有</span>
            </button>
          )}
          <button
            type="button"
            onClick={reset}
            className="min-h-[34px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>最初から</span>
          </button>
        </div>
      </div>

      <p className="text-xs font-bold text-center text-slate-700 bg-slate-50 rounded-xl py-1.5">
        {statusMsg}
      </p>

      <div className="bg-emerald-800 p-1.5 rounded-2xl grid grid-cols-8 gap-1 max-w-[310px] mx-auto aspect-square shadow-inner">
        {board.flatMap((row, r) =>
          row.map((cell, c) => {
            const isLegal = validMoves.some((m) => m.r === r && m.c === c);
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                disabled={!isLegal}
                onClick={() => handleCellClick(r, c)}
                aria-label={`${r + 1}行${c + 1}列`}
                className={`rounded-md bg-emerald-700 flex items-center justify-center relative transition-colors ${
                  isLegal ? 'hover:bg-emerald-600 cursor-pointer' : 'cursor-default'
                }`}
              >
                {cell === 1 && (
                  <span className="w-[80%] h-[80%] rounded-full bg-slate-950 shadow-sm border border-slate-700" />
                )}
                {cell === 2 && (
                  <span className="w-[80%] h-[80%] rounded-full bg-white shadow-sm border border-slate-200" />
                )}
                {cell === 0 && isLegal && (
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-300/80" />
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

// ============================================================================
// Subgame 3: Snake Dash (Canvas2D Decoupled Engine)
// ============================================================================

function GameSnakePanel({
  bestScore,
  onBestScore,
  playTone,
  canShare,
  onShare,
}: {
  bestScore: number;
  onBestScore: (score: number) => void;
  playTone: (freq: number, dur?: number) => void;
  canShare: boolean;
  onShare: (score: number) => void;
}) {
  const [phase, setPhase] = useState<'ready' | 'playing' | 'gameover'>('ready');
  const [score, setScore] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<SnakeState>(createInitialSnakeState(16));
  const queuedDirRef = useRef<SnakeDirection | undefined>(undefined);
  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = bestScore;

  const drawSnakeCanvas = useCallback((st: SnakeState) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cell = w / st.gridSize;

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, w, h);

    // Subtle grid
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let i = 1; i < st.gridSize; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cell, 0);
      ctx.lineTo(i * cell, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cell);
      ctx.lineTo(w, i * cell);
      ctx.stroke();
    }

    // Food apple
    ctx.fillStyle = '#F43F5E';
    ctx.beginPath();
    ctx.arc(
      (st.food.x + 0.5) * cell,
      (st.food.y + 0.5) * cell,
      cell * 0.36,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Snake body
    st.snake.forEach((pt, idx) => {
      ctx.fillStyle = idx === 0 ? '#06C755' : '#34D399';
      const pad = idx === 0 ? 1.5 : 2.2;
      ctx.fillRect(pt.x * cell + pad, pt.y * cell + pad, cell - pad * 2, cell - pad * 2);
    });
  }, []);

  useEffect(() => {
    drawSnakeCanvas(stateRef.current);
  }, [drawSnakeCanvas]);

  const startOrRestart = useCallback(() => {
    const initial = createInitialSnakeState(16);
    stateRef.current = initial;
    queuedDirRef.current = undefined;
    setScore(0);
    setPhase('playing');
    drawSnakeCanvas(initial);
    playTone(520);
  }, [drawSnakeCanvas, playTone]);

  // Decoupled rAF step loop (updates React state ONLY on food/crash)
  useEffect(() => {
    if (phase !== 'playing') return;
    let rafId = 0;
    let lastTick = performance.now();

    const frame = (now: number) => {
      const intervalMs = Math.max(90, 165 - Math.floor(stateRef.current.score / 30) * 8);
      if (now - lastTick >= intervalMs) {
        lastTick = now;
        const { state: next, ateFood, crashed } = stepSnakeState(
          stateRef.current,
          queuedDirRef.current
        );
        queuedDirRef.current = undefined;
        stateRef.current = next;
        drawSnakeCanvas(next);

        if (ateFood) {
          setScore(next.score);
          playTone(660, 0.05);
          if (next.score > bestScoreRef.current) {
            onBestScore(next.score);
          }
        }
        if (crashed) {
          setPhase('gameover');
          playTone(180, 0.2);
          return;
        }
      }
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [drawSnakeCanvas, onBestScore, phase, playTone]);

  useEffect(() => {
    if (phase !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w') {
        e.preventDefault();
        queuedDirRef.current = 'up';
      } else if (e.key === 'ArrowDown' || e.key === 's') {
        e.preventDefault();
        queuedDirRef.current = 'down';
      } else if (e.key === 'ArrowLeft' || e.key === 'a') {
        e.preventDefault();
        queuedDirRef.current = 'left';
      } else if (e.key === 'ArrowRight' || e.key === 'd') {
        e.preventDefault();
        queuedDirRef.current = 'right';
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  return (
    <div
      data-testid="minigame-snake"
      className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="px-2.5 py-1 rounded-xl bg-slate-900 text-white">
            <span className="text-[10px] text-slate-300 block leading-none">SCORE</span>
            <span className="text-sm font-extrabold tabular-nums">{score}</span>
          </div>
          <div className="px-2.5 py-1 rounded-xl bg-sky-50 border border-sky-200 text-sky-900">
            <span className="text-[10px] text-sky-700 block leading-none">BEST</span>
            <span className="text-sm font-extrabold tabular-nums">{bestScore}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {canShare && score > 0 && (
            <button
              type="button"
              onClick={() => onShare(score)}
              className="min-h-[36px] px-2.5 rounded-xl bg-[#06C755]/12 text-[#059642] text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>共有</span>
            </button>
          )}
          <button
            type="button"
            onClick={startOrRestart}
            className="min-h-[36px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>リセット</span>
          </button>
        </div>
      </div>

      {/* Zero backdrop-blur over Canvas2D viewport */}
      <div className="relative max-w-[288px] mx-auto rounded-2xl overflow-hidden border border-slate-800 bg-slate-900">
        <canvas
          ref={canvasRef}
          width={288}
          height={288}
          className="block w-full aspect-square"
        />

        {phase !== 'playing' && (
          <div className="absolute inset-0 bg-slate-950/78 flex flex-col items-center justify-center gap-3 text-white p-4 text-center">
            <p className="text-base font-extrabold">
              {phase === 'gameover' ? `ゲームオーバー (${score}点)` : 'スネークダッシュ'}
            </p>
            <button
              type="button"
              data-testid="snake-start-btn"
              onClick={startOrRestart}
              className="min-h-[44px] px-5 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              <span>{phase === 'gameover' ? 'もう一度遊ぶ' : 'ゲーム開始'}</span>
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1.5 max-w-[180px] mx-auto">
        <div />
        <button
          type="button"
          onClick={() => {
            queuedDirRef.current = 'up';
          }}
          aria-label="上へ移動"
          className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 active:bg-slate-300 flex items-center justify-center text-slate-800 cursor-pointer"
        >
          <ArrowUp className="w-5 h-5" aria-hidden="true" />
        </button>
        <div />
        <button
          type="button"
          onClick={() => {
            queuedDirRef.current = 'left';
          }}
          aria-label="左へ移動"
          className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 active:bg-slate-300 flex items-center justify-center text-slate-800 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => {
            queuedDirRef.current = 'down';
          }}
          aria-label="下へ移動"
          className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 active:bg-slate-300 flex items-center justify-center text-slate-800 cursor-pointer"
        >
          <ArrowDown className="w-5 h-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => {
            queuedDirRef.current = 'right';
          }}
          aria-label="右へ移動"
          className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 active:bg-slate-300 flex items-center justify-center text-slate-800 cursor-pointer"
        >
          <ArrowRight className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// Subgame 4: Emoji Memory Game (4x4 = 8 pairs)
// ============================================================================

function GameMemoryPanel({
  bestMoves,
  onBestMoves,
  playTone,
  canShare,
  onShare,
}: {
  bestMoves: number;
  onBestMoves: (moves: number) => void;
  playTone: (freq: number, dur?: number) => void;
  canShare: boolean;
  onShare: (moves: number) => void;
}) {
  const [deck, setDeck] = useState<MemoryCardItem[]>(() => createMemoryDeck());
  const [flippedIds, setFlippedIds] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [locked, setLocked] = useState(false);

  const allMatched = deck.every((c) => c.matched);

  const reset = () => {
    setDeck(createMemoryDeck());
    setFlippedIds([]);
    setMoves(0);
    setLocked(false);
    playTone(480);
  };

  const handleCardClick = (cardId: number) => {
    if (locked || flippedIds.includes(cardId)) return;
    const target = deck.find((c) => c.id === cardId);
    if (!target || target.matched) return;

    playTone(500, 0.04);
    const nextFlipped = [...flippedIds, cardId];
    setFlippedIds(nextFlipped);

    if (nextFlipped.length === 2) {
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      const first = deck.find((c) => c.id === nextFlipped[0]);
      const second = deck.find((c) => c.id === nextFlipped[1]);
      if (first && second && first.emoji === second.emoji) {
        playTone(760, 0.09);
        const nextDeck = deck.map((c) =>
          c.id === first.id || c.id === second.id ? { ...c, matched: true } : c
        );
        setDeck(nextDeck);
        setFlippedIds([]);
        if (nextDeck.every((c) => c.matched)) {
          if (bestMoves === 0 || nextMoves < bestMoves) {
            onBestMoves(nextMoves);
          }
        }
      } else {
        setLocked(true);
        window.setTimeout(() => {
          setFlippedIds([]);
          setLocked(false);
        }, 620);
      }
    }
  };

  return (
    <div
      data-testid="minigame-memory"
      className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold">
          <span className="px-2.5 py-1 rounded-xl bg-slate-900 text-white tabular-nums">
            手数: {moves}
          </span>
          <span className="px-2.5 py-1 rounded-xl bg-fuchsia-50 border border-fuchsia-200 text-fuchsia-900 tabular-nums">
            最短: {bestMoves > 0 ? `${bestMoves}手` : '-'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {canShare && allMatched && (
            <button
              type="button"
              onClick={() => onShare(moves)}
              className="min-h-[34px] px-2.5 rounded-xl bg-[#06C755]/12 text-[#059642] text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>共有</span>
            </button>
          )}
          <button
            type="button"
            onClick={reset}
            className="min-h-[34px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>シャッフル</span>
          </button>
        </div>
      </div>

      {allMatched && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-center text-xs font-extrabold text-[#059642]">
          🎉 クリア！ {moves}手で全ペア揃えました！
        </div>
      )}

      <div className="grid grid-cols-4 gap-2 max-w-[290px] mx-auto">
        {deck.map((card) => {
          const revealed = card.matched || flippedIds.includes(card.id);
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => handleCardClick(card.id)}
              aria-label={revealed ? card.emoji : `カード ${card.id + 1}`}
              className={`aspect-square rounded-2xl border text-2xl flex items-center justify-center transition-all cursor-pointer select-none min-h-[48px] ${
                card.matched
                  ? 'bg-emerald-50 border-emerald-300 opacity-85'
                  : revealed
                    ? 'bg-white border-[#06C755] shadow-sm'
                    : 'bg-gradient-to-br from-slate-800 to-slate-700 border-slate-700 text-white/40 hover:from-slate-700'
              }`}
            >
              {revealed ? card.emoji : '？'}
            </button>
          );
        })}
      </div>
    </div>
  );
}
