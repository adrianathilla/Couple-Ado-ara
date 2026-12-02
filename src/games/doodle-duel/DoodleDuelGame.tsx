import { ArrowLeft, Eraser, Pencil, RefreshCw, Send, Trash2 } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { DOODLE_WORDS } from '../../data/questionsAndChallenges';
import { audioEngine } from '../../services/audio/audioEngine';
import { CoupleRoom, PlayMode, UserProfile } from '../../types/duo';
import { useMultiplayerGameRoom } from '../shared/useMultiplayerRoom';

interface StrokeSegment {
  color: string;
  size: number;
  points: number[];
}

interface DoodleState extends Record<string, unknown> {
  round: number;
  drawerIndex: 0 | 1;
  secretWord: string;
  strokes: StrokeSegment[];
  scores: Record<string, number>;
  guessedCorrectly: boolean;
  lastGuessFeedback: string;
}

const PALETTE = ['#2B2130', '#FF7F6B', '#6C4D8B', '#389E6B', '#3B82C4', '#EAB308', '#FFF9F2'];

export function createInitialDoodleState(p1: string, p2: string): DoodleState {
  const word = DOODLE_WORDS[Math.floor(Math.random() * DOODLE_WORDS.length)];
  return {
    round: 1,
    drawerIndex: 0,
    secretWord: word,
    strokes: [],
    scores: { [p1]: 0, [p2]: 0 },
    guessedCorrectly: false,
    lastGuessFeedback: '',
  };
}

interface Props {
  mode: PlayMode;
  roomId?: string;
  user: UserProfile;
  partner?: UserProfile | null;
  couple?: CoupleRoom | null;
  onExit: () => void;
  onLocalMatchEnd?: (winnerName: string, scores: Record<string, number>) => void;
}

export const DoodleDuelGame: React.FC<Props> = ({
  mode,
  roomId,
  user,
  partner,
  couple,
  onExit,
  onLocalMatchEnd,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const activePointsRef = useRef<number[]>([]);
  const [brushColor, setBrushColor] = useState('#2B2130');
  const [brushSize, setBrushSize] = useState(5);
  const [eraser, setEraser] = useState(false);
  const [guessInput, setGuessInput] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(60);

  const { room, state, status, p1Uid, p2Uid, p1Name, p2Name, pushState, rematch } =
    useMultiplayerGameRoom<DoodleState>({
      mode,
      roomId,
      gameId: 'doodle-duel',
      gameName: 'Doodle Duel',
      initialLocalState: createInitialDoodleState(user.uid, 'partner_local'),
      user,
      partner,
      couple,
      onLocalMatchEnd,
    });

  const pA = room?.playerIds[0] || p1Uid;
  const pB = room?.playerIds[1] || p2Uid;

  // Render synced strokes onto HTML5 canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !state) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFF9F2';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (const seg of state.strokes) {
      if (seg.points.length < 4) continue;
      ctx.strokeStyle = seg.color;
      ctx.lineWidth = seg.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(seg.points[0], seg.points[1]);
      for (let i = 2; i < seg.points.length; i += 2) {
        ctx.lineTo(seg.points[i], seg.points[i + 1]);
      }
      ctx.stroke();
    }
  }, [state]);

  // Round timer
  useEffect(() => {
    setSecondsLeft(60);
  }, [state?.round]);

  useEffect(() => {
    if (status !== 'playing' || !state || state.guessedCorrectly) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [status, state?.guessedCorrectly, state]);

  if (!state) return null;

  const drawerUid = state.drawerIndex === 0 ? pA : pB;
  const guesserUid = state.drawerIndex === 0 ? pB : pA;
  const isDrawer = mode === 'same_device' ? true : user.uid === drawerUid;
  const isGuesser = mode === 'same_device' ? true : user.uid === guesserUid;

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return [0, 0];
    const rect = canvas.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * canvas.width);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * canvas.height);
    return [x, y];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawer || status !== 'playing' || state.guessedCorrectly) return;
    drawingRef.current = true;
    const [x, y] = getCoords(e);
    activePointsRef.current = [x, y];
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const [x, y] = getCoords(e);
    const pts = activePointsRef.current;
    if (ctx && pts.length >= 2) {
      ctx.strokeStyle = eraser ? '#FFF9F2' : brushColor;
      ctx.lineWidth = eraser ? brushSize * 2 : brushSize;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[pts.length - 2], pts[pts.length - 1]);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    pts.push(x, y);
  };

  const handlePointerUp = async () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const pts = activePointsRef.current;
    activePointsRef.current = [];
    if (pts.length < 2) return;

    const seg: StrokeSegment = {
      color: eraser ? '#FFF9F2' : brushColor,
      size: eraser ? brushSize * 2 : brushSize,
      points: pts.slice(0, 120),
    };
    const nextStrokes = [...state.strokes.slice(-55), seg];
    await pushState({ gameState: { ...state, strokes: nextStrokes } });
  };

  const handleClearCanvas = async () => {
    if (!isDrawer) return;
    await pushState({ gameState: { ...state, strokes: [] } });
  };

  const handleSubmitGuess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isGuesser || !guessInput.trim() || state.guessedCorrectly) return;
    const attempt = guessInput.trim().toLowerCase();
    const target = state.secretWord.toLowerCase();
    setGuessInput('');

    if (attempt === target) {
      audioEngine.playReward();
      const speedBonus = Math.max(10, Math.round(secondsLeft / 2) + 15);
      await pushState({
        gameState: {
          ...state,
          guessedCorrectly: true,
          scores: {
            ...state.scores,
            [guesserUid]: (state.scores[guesserUid] || 0) + speedBonus,
            [drawerUid]: (state.scores[drawerUid] || 0) + 15,
          },
          lastGuessFeedback: `Benar! "${state.secretWord}" (+${speedBonus} poin)`,
        },
      });
    } else {
      audioEngine.playTap();
      await pushState({
        gameState: {
          ...state,
          lastGuessFeedback: `"${attempt}" belum tepat, coba lagi!`,
        },
      });
    }
  };

  const handleNextRound = async () => {
    if (state.round >= 4) {
      const sA = state.scores[pA] || 0;
      const sB = state.scores[pB] || 0;
      const winner = sA === sB ? 'tie' : sA > sB ? pA : pB;
      await pushState({ status: 'finished', winnerUid: winner, gameState: state });
      return;
    }
    const nextWord = DOODLE_WORDS[(DOODLE_WORDS.indexOf(state.secretWord) + 3) % DOODLE_WORDS.length];
    await pushState({
      gameState: {
        ...state,
        round: state.round + 1,
        drawerIndex: state.drawerIndex === 0 ? 1 : 0,
        secretWord: nextWord,
        strokes: [],
        guessedCorrectly: false,
        lastGuessFeedback: '',
      },
    });
  };

  return (
    <div className="max-w-3xl mx-auto pb-8">
      <div className="flex items-center justify-between gap-3 mb-4">
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-white border border-[#2B2130]/10 text-sm font-medium flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Keluar</span>
        </button>
        <div className="text-center">
          <h2 className="font-display font-bold text-lg text-[#2B2130]">Doodle Duel</h2>
          <p className="text-xs text-[#6E5F74] tabular-nums">
            Ronde {state.round}/4 · {p1Name}: {state.scores[pA] || 0} · {p2Name}: {state.scores[pB] || 0}
          </p>
        </div>
        <div className="text-xs font-mono font-bold px-3 py-2 rounded-xl bg-[#E5D9F8] text-[#4C3268] tabular-nums">
          {secondsLeft}d
        </div>
      </div>

      {status === 'finished' ? (
        <div className="bg-white rounded-3xl p-6 text-center shadow-sm border border-[#2B2130]/10">
          <h3 className="font-display font-extrabold text-2xl text-[#2B2130]">Doodle Duel Selesai!</h3>
          <p className="text-sm text-[#6E5F74] mt-2 tabular-nums">
            {p1Name}: {state.scores[pA] || 0} poin · {p2Name}: {state.scores[pB] || 0} poin
          </p>
          <button
            type="button"
            onClick={() => rematch(createInitialDoodleState(pA, pB))}
            className="mt-5 min-h-[46px] px-6 py-2.5 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm inline-flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Main Lagi</span>
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-[#2B2130]/10">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="text-sm font-semibold text-[#2B2130]">
              Pelukis: <span className="text-[#6C4D8B]">{drawerUid === pA ? p1Name : p2Name}</span>
            </div>
            {isDrawer ? (
              <div className="text-sm font-display font-bold text-[#B9422E] bg-[#FFE2CE] px-3 py-1 rounded-xl">
                Kata Rahasia: {state.secretWord}
              </div>
            ) : (
              <div className="text-xs font-mono text-[#6E5F74]">
                Petunjuk: {state.secretWord.length} huruf
              </div>
            )}
          </div>

          <canvas
            ref={canvasRef}
            width={560}
            height={340}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className="w-full aspect-[560/340] rounded-2xl border-2 border-[#2B2130]/15 touch-none bg-[#FFF9F2] cursor-crosshair"
          />

          {/* Drawing Tools */}
          {isDrawer && (
            <div className="flex flex-wrap items-center justify-between gap-3 mt-3 pt-3 border-t border-[#2B2130]/10">
              <div className="flex items-center gap-1.5">
                {PALETTE.slice(0, 6).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setEraser(false);
                      setBrushColor(c);
                    }}
                    className={`w-8 h-8 rounded-full border-2 ${
                      !eraser && brushColor === c ? 'border-[#2B2130] scale-110' : 'border-white'
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label={`Warna ${c}`}
                  />
                ))}
              </div>

              <div className="flex items-center gap-2">
                {[3, 6, 11].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setBrushSize(sz)}
                    className={`min-h-[38px] px-2.5 rounded-xl text-xs font-bold ${
                      brushSize === sz ? 'bg-[#2B2130] text-white' : 'bg-[#FDF1E8] text-[#2B2130]'
                    }`}
                  >
                    {sz}px
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setEraser((e) => !e)}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1 ${
                    eraser ? 'bg-[#6C4D8B] text-white' : 'bg-[#FDF1E8] text-[#2B2130]'
                  }`}
                >
                  {eraser ? <Pencil className="w-3.5 h-3.5" /> : <Eraser className="w-3.5 h-3.5" />}
                  <span>{eraser ? 'Pensil' : 'Hapus'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearCanvas}
                  className="min-h-[38px] px-3 rounded-xl bg-red-50 text-red-700 text-xs font-semibold flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Bersihkan</span>
                </button>
              </div>
            </div>
          )}

          {/* Guessing Input */}
          <form onSubmit={handleSubmitGuess} className="mt-4 flex items-center gap-2">
            <input
              type="text"
              value={guessInput}
              disabled={!isGuesser || state.guessedCorrectly}
              onChange={(e) => setGuessInput(e.target.value)}
              placeholder={state.guessedCorrectly ? 'Tertebak!' : 'Ketik tebakan gambar di sini...'}
              className="flex-1 min-h-[44px] px-4 rounded-2xl bg-[#FFF9F2] border border-[#2B2130]/15 text-sm focus:outline-none focus:border-[#FF7F6B]"
            />
            <button
              type="submit"
              disabled={!isGuesser || state.guessedCorrectly || !guessInput.trim()}
              className="min-h-[44px] px-4 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm flex items-center gap-1.5 disabled:opacity-45"
            >
              <Send className="w-4 h-4" />
              <span>Tebak</span>
            </button>
          </form>

          {(state.lastGuessFeedback || state.guessedCorrectly || secondsLeft === 0) && (
            <div className="mt-3 flex items-center justify-between gap-3 text-sm">
              <span className="font-medium text-[#2B2130]">
                {state.lastGuessFeedback || (secondsLeft === 0 ? `Waktu habis! Jawabannya: ${state.secretWord}` : '')}
              </span>
              {(state.guessedCorrectly || secondsLeft === 0) && (
                <button
                  type="button"
                  onClick={handleNextRound}
                  className="min-h-[40px] px-4 rounded-xl bg-[#6C4D8B] text-white font-bold text-xs whitespace-nowrap"
                >
                  {state.round >= 4 ? 'Lihat Skor Akhir' : 'Ronde Berikutnya'}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
