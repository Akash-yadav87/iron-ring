import { useEffect, useRef, useState } from 'react';
import { FilesetResolver, PoseLandmarker, DrawingUtils } from '@mediapipe/tasks-vision';
import {
  Camera,
  CameraOff,
  Loader2,
  Radio,
  RotateCcw,
  AlertTriangle,
  Zap,
  Volume2,
  VolumeX,
  Timer,
  Trophy,
} from 'lucide-react';
import {
  analyzePose,
  createInitialTrackerState,
  type PunchEvent,
  type PunchType,
} from '../utils/punchEngine';
import { soundEngine } from '../utils/soundEngine';
import {
  clearSessions,
  fetchCloudSessions,
  loadSessions,
  saveSession,
  type FightSession,
} from '../utils/sessionStorage';
import AnalyticsDashboard from './AnalyticsDashboard';

const EMPTY_COUNTS: Record<PunchType, number> = {
  JAB: 0,
  CROSS: 0,
  HOOK: 0,
  UPPERCUT: 0,
  DUCK: 0,
};

function getRank(xp: number) {
  if (xp >= 1500) return { title: 'CHAMPION', next: 3000 };
  if (xp >= 700) return { title: 'PRO FIGHTER', next: 1500 };
  if (xp >= 250) return { title: 'CONTENDER', next: 700 };
  return { title: 'ROOKIE', next: 250 };
}

export default function LiveTracker() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const poseLandmarkerRef = useRef<PoseLandmarker | null>(null);
  const requestRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackerStateRef = useRef(createInitialTrackerState());
  const flashTimeoutRef = useRef<number | null>(null);

  // Refs for fresh values inside animation & timer loops
  const totalStrikesRef = useRef(0);
  const bestComboRef = useRef(0);
  const countsRef = useRef<Record<PunchType, number>>({ ...EMPTY_COUNTS });
  const xpRef = useRef(0);
  const roundDurationRef = useRef(60);
  const isRoundActiveRef = useRef(false);

  const [isLoading, setIsLoading] = useState(true);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fps, setFps] = useState(0);
  const [landmarksCount, setLandmarksCount] = useState(0);

  // Phase 2 & 3 State
  const [counts, setCounts] = useState<Record<PunchType, number>>(EMPTY_COUNTS);
  const [totalStrikes, setTotalStrikes] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [xp, setXp] = useState(0);
  const [lastPunch, setLastPunch] = useState<PunchEvent | null>(null);
  const [formWarning, setFormWarning] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(true);

  // Round Timer State
  const [roundDuration, setRoundDuration] = useState(60); // seconds
  const [timeLeft, setTimeLeft] = useState(60);
  const [isRoundActive, setIsRoundActive] = useState(false);

  // Phase 4 Analytics State (local instant load + Supabase cloud sync)
  const [sessions, setSessions] = useState<FightSession[]>(() => loadSessions());

  useEffect(() => {
    fetchCloudSessions().then((data) => {
      if (data.length > 0) setSessions(data);
    });
  }, []);

  useEffect(() => {
    soundEngine.enabled = soundOn;
  }, [soundOn]);

  useEffect(() => {
    totalStrikesRef.current = totalStrikes;
  }, [totalStrikes]);

  useEffect(() => {
    bestComboRef.current = bestCombo;
  }, [bestCombo]);

  useEffect(() => {
    countsRef.current = counts;
  }, [counts]);

  useEffect(() => {
    xpRef.current = xp;
  }, [xp]);

  useEffect(() => {
    roundDurationRef.current = roundDuration;
  }, [roundDuration]);

  useEffect(() => {
    isRoundActiveRef.current = isRoundActive;
  }, [isRoundActive]);

  useEffect(() => {
    if (!isRoundActive) return;

    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setIsRoundActive(false);

          const finalStrikes = totalStrikesRef.current;
          const finalBestCombo = bestComboRef.current;
          const finalXp = xpRef.current;
          const finalRank = getRank(finalXp).title;

          soundEngine.playMatchEnd(finalStrikes, finalBestCombo);

          // Auto-save completed round to localStorage + Supabase
          const newSession: FightSession = {
            id: `${Date.now()}`,
            date: new Date().toLocaleString('en-IN', {
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            }),
            durationSec: roundDurationRef.current,
            totalStrikes: finalStrikes,
            bestCombo: finalBestCombo,
            xpEarned: finalXp,
            rank: finalRank,
            counts: { ...countsRef.current },
          };

          const updated = saveSession(newSession);
          setSessions(updated);

          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isRoundActive]);

  useEffect(() => {
    const initModel = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
        );

        poseLandmarkerRef.current = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
        });

        setIsLoading(false);
      } catch (err) {
        console.error(err);
        setError('Failed to load AI Pose model. Check your internet connection.');
        setIsLoading(false);
      }
    };

    initModel();

    return () => {
      stopCamera();
      poseLandmarkerRef.current?.close();
    };
  }, []);

  const resetSession = () => {
    setCounts(EMPTY_COUNTS);
    setTotalStrikes(0);
    setCombo(0);
    setBestCombo(0);
    setXp(0);
    setLastPunch(null);
    setFormWarning(null);
    setIsRoundActive(false);
    setTimeLeft(roundDuration);
    trackerStateRef.current = createInitialTrackerState();
  };

  const handleClearHistory = () => {
    clearSessions();
    setSessions([]);
  };

  const toggleRound = () => {
    if (!isCameraOn) {
      setError('Please start the camera first to begin the round!');
      return;
    }
    setError(null);

    if (!isRoundActive) {
      if (timeLeft <= 0) setTimeLeft(roundDuration);
      trackerStateRef.current = createInitialTrackerState();
      soundEngine.playMatchStart();
      setIsRoundActive(true);
    } else {
      setIsRoundActive(false);
    }
  };

  const startCamera = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 1280, height: 720, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          videoRef.current?.play();
          setIsCameraOn(true);
          soundEngine.playBell();
          predictLoop();
        };
      }
    } catch (err) {
      console.error(err);
      setError('Camera access denied. Please allow webcam permission in your browser.');
    }
  };

  const stopCamera = () => {
    if (requestRef.current) cancelAnimationFrame(requestRef.current);
    if (flashTimeoutRef.current) window.clearTimeout(flashTimeoutRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setIsCameraOn(false);
    setIsRoundActive(false);
    setFps(0);
    setLandmarksCount(0);
    setFormWarning(null);
  };

  const predictLoop = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const landmarker = poseLandmarkerRef.current;

    if (!video || !canvas || !landmarker) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let lastFpsTime = performance.now();
    let frameCount = 0;
    let lastVideoTime = -1;

    const render = () => {
      if (!video || video.paused || video.ended) return;

      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }

      const now = performance.now();
      frameCount++;
      if (now - lastFpsTime >= 1000) {
        setFps(frameCount);
        frameCount = 0;
        lastFpsTime = now;
      }

      if (video.currentTime !== lastVideoTime) {
        const results = landmarker.detectForVideo(video, now);
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (results.landmarks && results.landmarks.length > 0) {
          const landmark = results.landmarks[0];
          setLandmarksCount(landmark.length);

          // Draw Skeleton
          const drawingUtils = new DrawingUtils(ctx);
          drawingUtils.drawConnectors(landmark, PoseLandmarker.POSE_CONNECTIONS, {
            color: '#CCFF00',
            lineWidth: 4,
          });
          drawingUtils.drawLandmarks(landmark, {
            color: '#E63946',
            fillColor: '#F4F4EF',
            lineWidth: 2,
            radius: 5,
          });

          // ONLY analyze & record punches when the Round Timer is actively running
          if (isRoundActiveRef.current) {
            const { event, formWarning: warning } = analyzePose(
              landmark,
              trackerStateRef.current,
              now
            );
            setFormWarning(warning);

            if (event) {
              soundEngine.playPunch(event.type);
              setLastPunch(event);
              setCounts((prev) => ({
                ...prev,
                [event.type]: prev[event.type] + 1,
              }));
              setTotalStrikes((prev) => prev + 1);
              setXp((prev) => prev + (event.type === 'UPPERCUT' || event.type === 'HOOK' ? 15 : 10));
              setCombo((prev) => {
                const next = prev + 1;
                setBestCombo((best) => Math.max(best, next));
                return next;
              });

              if (flashTimeoutRef.current) window.clearTimeout(flashTimeoutRef.current);
              flashTimeoutRef.current = window.setTimeout(() => {
                setLastPunch(null);
              }, 850);
            }
          } else {
            setFormWarning(null);
          }
        } else {
          setLandmarksCount(0);
          setFormWarning(null);
        }
        lastVideoTime = now;
      }

      requestRef.current = requestAnimationFrame(render);
    };

    requestRef.current = requestAnimationFrame(render);
  };

  const rank = getRank(xp);
  const progressPct = Math.min(100, Math.round((xp / rank.next) * 100));
  const mins = String(Math.floor(timeLeft / 60)).padStart(2, '0');
  const secs = String(timeLeft % 60).padStart(2, '0');

  return (
    <>
      <section className="max-w-7xl mx-auto px-6 py-8">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <span className="text-[11px] font-bold tracking-[0.25em] uppercase text-ringRed">
              Phase 03 • Gamification &amp; Audio Engine
            </span>
            <h2 className="font-display text-4xl font-bold uppercase tracking-wide text-ringBone">
              Live Fight <span className="text-ringRed">Arena</span>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Audio Toggle */}
            <button
              onClick={() => setSoundOn((s) => !s)}
              className="flex items-center gap-2 border border-white/15 px-4 py-3 text-xs font-bold uppercase tracking-widest text-ringBone/70 hover:text-ringBone hover:border-white/40 transition-colors"
              title="Toggle Sound FX"
            >
              {soundOn ? <Volume2 className="w-4 h-4 text-ringVolt" /> : <VolumeX className="w-4 h-4" />}
              {soundOn ? 'SFX ON' : 'MUTED'}
            </button>

            <button
              onClick={resetSession}
              className="flex items-center gap-2 border border-white/15 px-4 py-3 text-xs font-bold uppercase tracking-widest text-ringBone/70 hover:text-ringBone hover:border-white/40 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reset
            </button>

            {!isCameraOn ? (
              <button
                onClick={startCamera}
                disabled={isLoading}
                className="flex items-center gap-2 bg-ringVolt text-ringBlack px-6 py-3 font-display font-bold uppercase tracking-wider hover:bg-ringBone transition-colors disabled:opacity-50"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Loading AI Model...
                  </>
                ) : (
                  <>
                    <Camera className="w-5 h-5" />
                    Start Camera
                  </>
                )}
              </button>
            ) : (
              <button
                onClick={stopCamera}
                className="flex items-center gap-2 bg-ringRed text-ringBone px-6 py-3 font-display font-bold uppercase tracking-wider hover:bg-ringBone hover:text-ringBlack transition-colors"
              >
                <CameraOff className="w-5 h-5" />
                Stop Camera
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="mb-6 p-4 border border-ringRed/50 bg-ringRed/10 text-ringBone text-sm">
            {error}
          </div>
        )}

        {/* Main Arena Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Video + Overlay Stage */}
          <div className="lg:col-span-3 relative bg-ringSurface border border-white/10 overflow-hidden aspect-video flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-cover -scale-x-100"
            />
            <canvas
              ref={canvasRef}
              className="absolute inset-0 w-full h-full object-cover -scale-x-100 pointer-events-none"
            />

            {/* Standby Overlay */}
            {!isCameraOn && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-ringBlack/85 backdrop-blur-sm">
                <div className="w-16 h-16 border border-white/20 rounded-full flex items-center justify-center mb-4">
                  <Camera className="w-7 h-7 text-ringBone/50" />
                </div>
                <p className="font-display text-2xl uppercase tracking-widest text-ringBone/80">
                  Arena Standby
                </p>
                <p className="text-xs text-ringBone/40 mt-2">
                  Step back 4–6 feet so your shoulders, arms, and hands are visible
                </p>
              </div>
            )}

            {/* Top Left Live Status */}
            {isCameraOn && (
              <div className="absolute top-4 left-4 flex items-center gap-3 px-3 py-1.5 bg-ringBlack/80 border border-white/15 backdrop-blur-md">
                <Radio
                  className={`w-4 h-4 ${
                    isRoundActive ? 'text-ringRed animate-pulse' : 'text-ringBone/40'
                  }`}
                />
                <span className="text-xs font-bold tracking-widest uppercase">
                  {isRoundActive ? `REC • ${fps} FPS` : `STANDBY • ${fps} FPS`}
                </span>
              </div>
            )}

            {/* Top Right Combo Badge */}
            {isCameraOn && (
              <div className="absolute top-4 right-4 px-4 py-1.5 bg-ringBlack/80 border border-ringVolt/50 backdrop-blur-md text-right">
                <span className="block text-[9px] tracking-[0.25em] uppercase text-ringBone/50">
                  Combo
                </span>
                <span className="font-display text-2xl font-bold text-ringVolt leading-none">
                  {combo}x
                </span>
              </div>
            )}

            {/* Idle Banner when camera is ON but round not started */}
            {isCameraOn && !isRoundActive && !lastPunch && (
              <div className="pointer-events-none absolute inset-x-4 bottom-4 flex items-center justify-center py-2 bg-ringBlack/80 border border-white/15 text-ringBone/80 text-xs font-bold tracking-[0.2em] uppercase">
                Press Start on Round Timer to Begin Tracking
              </div>
            )}

            {/* Center Punch Flash Alert */}
            {lastPunch && (
              <div className="pointer-events-none absolute inset-x-0 bottom-14 flex flex-col items-center animate-bounce">
                <div className="px-8 py-2 bg-ringRed text-ringBone font-display text-5xl font-bold uppercase tracking-wider shadow-2xl">
                  {lastPunch.type}
                </div>
                <div className="mt-1 px-4 py-1 bg-ringBlack/85 text-ringVolt text-xs font-bold uppercase tracking-widest flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5" />
                  Speed {lastPunch.speed}% • {lastPunch.feedback}
                </div>
              </div>
            )}

            {/* Form Warning Bar */}
            {isCameraOn && isRoundActive && formWarning && !lastPunch && (
              <div className="pointer-events-none absolute inset-x-4 bottom-4 flex items-center justify-center gap-2 py-2.5 bg-ringBlack/85 border border-ringRed/70 text-ringBone text-xs font-bold tracking-[0.2em] uppercase">
                <AlertTriangle className="w-4 h-4 text-ringRed" />
                {formWarning}
              </div>
            )}
          </div>

          {/* Side Telemetry HUD */}
          <div className="flex flex-col gap-3">
            {/* Round Timer Card */}
            <div className="bg-ringSurface border border-white/10 p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] uppercase tracking-[0.25em] text-ringBone/50 flex items-center gap-1.5">
                  <Timer className="w-3.5 h-3.5 text-ringRed" />
                  Round Timer
                </span>
                <div className="flex gap-1">
                  {[60, 120, 180].map((sec) => (
                    <button
                      key={sec}
                      onClick={() => {
                        setRoundDuration(sec);
                        setTimeLeft(sec);
                        setIsRoundActive(false);
                      }}
                      className={`px-2 py-0.5 text-[10px] font-bold border ${
                        roundDuration === sec
                          ? 'border-ringVolt text-ringVolt'
                          : 'border-white/10 text-ringBone/40 hover:text-ringBone'
                      }`}
                    >
                      {sec / 60}M
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-display text-4xl font-bold tracking-wider text-ringBone">
                  {mins}:{secs}
                </span>
                <button
                  onClick={toggleRound}
                  disabled={!isCameraOn}
                  className={`px-3 py-1.5 text-[11px] font-bold uppercase tracking-widest transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                    isRoundActive
                      ? 'bg-ringRed text-ringBone'
                      : 'bg-ringVolt text-ringBlack hover:bg-ringBone'
                  }`}
                >
                  {isRoundActive ? 'Pause' : 'Start'}
                </button>
              </div>
            </div>

            {/* Total Actions + XP Bar */}
            <div className="bg-ringSurface border border-white/10 p-4">
              <div className="flex items-end justify-between">
                <div>
                  <span className="text-[10px] uppercase tracking-[0.25em] text-ringBone/50">
                    Total Actions
                  </span>
                  <p className="font-display text-5xl font-bold text-ringVolt leading-none mt-1">
                    {totalStrikes}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[9px] uppercase tracking-widest text-ringBone/40 flex items-center justify-end gap-1">
                    <Trophy className="w-3 h-3 text-ringVolt" />
                    Best
                  </span>
                  <span className="font-display text-xl font-bold text-ringBone">{bestCombo}x</span>
                </div>
              </div>

              {/* XP Progress */}
              <div className="mt-3 pt-3 border-t border-white/10">
                <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest mb-1.5">
                  <span className="text-ringRed">{rank.title}</span>
                  <span className="text-ringBone/50">{xp} XP</span>
                </div>
                <div className="w-full h-1.5 bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-ringVolt transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
              <span className="block text-[10px] text-ringBone/40 mt-2">
                {landmarksCount > 0 ? `${landmarksCount}/33 joints locked` : 'Waiting for fighter'}
              </span>
            </div>

            {/* Strike Breakdown */}
            <div className="bg-ringSurface border border-white/10 p-4 flex flex-col gap-2">
              <span className="text-[10px] uppercase tracking-[0.25em] text-ringRed font-bold mb-1">
                Strike Breakdown
              </span>
              {(['JAB', 'CROSS', 'HOOK', 'UPPERCUT', 'DUCK'] as PunchType[]).map((type) => (
                <div
                  key={type}
                  className="flex items-center justify-between border-b border-white/5 pb-1 last:border-0 last:pb-0"
                >
                  <span className="text-xs font-bold tracking-widest text-ringBone/70">
                    {type}
                  </span>
                  <span className="font-display text-lg font-bold text-ringBone">
                    {counts[type]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Phase 4: Fight Lab Analytics & History */}
      <AnalyticsDashboard sessions={sessions} onClearHistory={handleClearHistory} />
    </>
  );
}