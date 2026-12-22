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
  Trophy,
  Play,
  ShieldCheck,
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
import FighterStagePreview from './FighterStagePreview';
import CoachAvatar from './CoachAvatar';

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

function calcAngle(
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number }
) {
  const radians = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
  let angle = Math.abs((radians * 180) / Math.PI);
  if (angle > 180) angle = 360 - angle;
  return Math.round(angle);
}

export default function LiveTracker() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const poseLandmarkerRef = useRef<PoseLandmarker | null>(null);
  const requestRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackerStateRef = useRef(createInitialTrackerState());
  const flashTimeoutRef = useRef<number | null>(null);
  const demoIntervalRef = useRef<number | null>(null);

  // Refs for fresh values inside animation & timer loops
  const totalStrikesRef = useRef(0);
  const bestComboRef = useRef(0);
  const countsRef = useRef<Record<PunchType, number>>({ ...EMPTY_COUNTS });
  const xpRef = useRef(0);
  const roundDurationRef = useRef(60);
  const isRoundActiveRef = useRef(false);

  const [isLoading, setIsLoading] = useState(true);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fps, setFps] = useState(0);
  const [landmarksCount, setLandmarksCount] = useState(0);

  // Pro Controls State
  const [stance, setStance] = useState<'orthodox' | 'southpaw'>('orthodox');
  const [drill, setDrill] = useState<'free' | 'jab-cross' | 'speed'>('free');
  const [peakAngle, setPeakAngle] = useState<number | null>(null);
  const [guardStatus, setGuardStatus] = useState<string>('Waiting');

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
  const [roundDuration, setRoundDuration] = useState(60);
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
      stopDemo();
      stopCamera();
      poseLandmarkerRef.current?.close();
    };
  }, []);

  const stopDemo = () => {
    if (demoIntervalRef.current) {
      window.clearInterval(demoIntervalRef.current);
      demoIntervalRef.current = null;
    }
    setIsDemoMode(false);
  };

  const toggleDemo = () => {
    if (isDemoMode) {
      stopDemo();
      return;
    }
    if (isCameraOn) stopCamera();
    resetSession();
    setIsDemoMode(true);
    setGuardStatus('Locked (Demo)');

    const demoSequence: PunchType[] = ['JAB', 'CROSS', 'JAB', 'HOOK', 'DUCK', 'UPPERCUT'];
    let idx = 0;

    demoIntervalRef.current = window.setInterval(() => {
      const type = demoSequence[idx % demoSequence.length];
      idx++;
      const fakeSpeed = Math.floor(72 + Math.random() * 24);
      const fakeAngle = type === 'DUCK' ? 92 : Math.floor(145 + Math.random() * 30);

      setPeakAngle(fakeAngle);
      setLastPunch({
        type,
        speed: fakeSpeed,
        feedback: fakeSpeed > 85 ? 'Snappy!' : 'Good form',
        timestamp: performance.now(),
      } as PunchEvent);

      setCounts((prev) => ({ ...prev, [type]: prev[type] + 1 }));
      setTotalStrikes((prev) => prev + 1);
      setXp((prev) => prev + (type === 'UPPERCUT' || type === 'HOOK' ? 15 : 10));
      setCombo((prev) => {
        const next = prev + 1;
        setBestCombo((best) => Math.max(best, next));
        return next;
      });
    }, 1400);
  };

  const resetSession = () => {
    stopDemo();
    setCounts(EMPTY_COUNTS);
    setTotalStrikes(0);
    setCombo(0);
    setBestCombo(0);
    setXp(0);
    setLastPunch(null);
    setFormWarning(null);
    setPeakAngle(null);
    setGuardStatus(isCameraOn ? 'Ready' : 'Waiting');
    setIsRoundActive(false);
    setTimeLeft(roundDuration);
    trackerStateRef.current = createInitialTrackerState();
  };

  const handleClearHistory = () => {
    clearSessions();
    setSessions([]);
  };

  const toggleRound = () => {
    if (isDemoMode) {
      stopDemo();
    }
    if (!isCameraOn) {
      setError('Please enable the camera first to begin a live round!');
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
    stopDemo();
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
          setGuardStatus('Ready');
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
    setGuardStatus('Waiting');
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

          // Live elbow angle estimate
          const lAngle = calcAngle(landmark[11], landmark[13], landmark[15]);
          const rAngle = calcAngle(landmark[12], landmark[14], landmark[16]);
          setPeakAngle(Math.max(lAngle, rAngle));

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

          if (isRoundActiveRef.current) {
            const { event, formWarning: warning } = analyzePose(
              landmark,
              trackerStateRef.current,
              now
            );
            setFormWarning(warning);
            setGuardStatus(warning ? 'Check Guard' : 'Solid');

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
            setGuardStatus('Ready');
          }
        } else {
          setLandmarksCount(0);
          setFormWarning(null);
          setGuardStatus('No Fighter');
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

  const leftStrikes = counts.JAB + counts.HOOK;
  const rightStrikes = counts.CROSS + counts.UPPERCUT;

  return (
    <>
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-4">
        {/* Top Profile & XP Bar */}
        <div className="bg-[#0e131b] border border-white/10 rounded-xl px-5 py-3 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full border-2 border-ringVolt flex items-center justify-center font-display font-bold text-sm text-ringVolt">
              {rank.title.slice(0, 2)}
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-[0.2em] text-ringBone/40 block">
                Active Fighter • Cloud Synced
              </span>
              <span className="font-display text-lg font-bold tracking-wide text-ringBone">
                {rank.title} • {xp} XP
              </span>
            </div>
          </div>

          <div className="flex-1 max-w-md flex items-center gap-3">
            <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-ringVolt transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="text-xs font-bold text-ringBone/60 whitespace-nowrap">
              {xp} / {rank.next} XP
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleDemo}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider border transition-colors ${
                isDemoMode
                  ? 'bg-ringRed/20 border-ringRed text-ringRed'
                  : 'bg-white/5 border-white/15 text-ringBone hover:border-ringVolt'
              }`}
            >
              <Play className="w-3.5 h-3.5" />
              {isDemoMode ? 'Stop Demo' : 'Try Demo'}
            </button>

            {!isCameraOn ? (
              <button
                onClick={startCamera}
                disabled={isLoading}
                className="flex items-center gap-2 bg-ringVolt text-ringBlack px-5 py-2 rounded-lg font-display font-bold uppercase tracking-wider hover:bg-ringBone transition-colors disabled:opacity-50"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Loading AI...
                  </>
                ) : (
                  <>
                    <Camera className="w-4 h-4" />
                    Enable Camera
                  </>
                )}
              </button>
            ) : (
              <button
                onClick={stopCamera}
                className="flex items-center gap-2 bg-ringRed text-ringBone px-5 py-2 rounded-lg font-display font-bold uppercase tracking-wider hover:bg-ringBone hover:text-ringBlack transition-colors"
              >
                <CameraOff className="w-4 h-4" />
                Stop Camera
              </button>
            )}
          </div>
        </div>

        {/* Stance / Drill / Time Controls Bar */}
        <div className="bg-[#0e131b] border border-white/10 rounded-xl px-5 py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-ringBone/40 mb-1.5">
              Stance
            </label>
            <select
              value={stance}
              onChange={(e) => setStance(e.target.value as 'orthodox' | 'southpaw')}
              className="w-full bg-[#151c27] border border-ringVolt/40 rounded-lg px-3 py-2 text-sm text-ringBone focus:outline-none focus:border-ringVolt"
            >
              <option value="orthodox">Orthodox • left lead</option>
              <option value="southpaw">Southpaw • right lead</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-ringBone/40 mb-1.5">
              Drill
            </label>
            <select
              value={drill}
              onChange={(e) => setDrill(e.target.value as 'free' | 'jab-cross' | 'speed')}
              className="w-full bg-[#151c27] border border-white/15 rounded-lg px-3 py-2 text-sm text-ringBone focus:outline-none focus:border-ringVolt"
            >
              <option value="free">Free practice</option>
              <option value="jab-cross">1-2 Jab-Cross focus</option>
              <option value="speed">Speed &amp; defense drill</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-ringBone/40 mb-1.5">
              Time
            </label>
            <select
              value={roundDuration}
              onChange={(e) => {
                const sec = Number(e.target.value);
                setRoundDuration(sec);
                setTimeLeft(sec);
                setIsRoundActive(false);
              }}
              className="w-full bg-[#151c27] border border-white/15 rounded-lg px-3 py-2 text-sm text-ringBone focus:outline-none focus:border-ringVolt"
            >
              <option value={60}>1 Minute Round</option>
              <option value={120}>2 Minutes Round</option>
              <option value={180}>3 Minutes Round</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl border border-ringRed/50 bg-ringRed/10 text-ringBone text-sm">
            {error}
          </div>
        )}

        {/* Main Arena Grid: Camera / Preview Stage + Form Lab Coach Card */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          {/* Video + Overlay Stage */}
          <div className="lg:col-span-3 relative bg-[#0b0f16] border border-white/10 rounded-xl overflow-hidden aspect-video flex items-center justify-center">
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

            {/* Static PREVIEW / Animated DEMO Stage when Camera is OFF */}
            {!isCameraOn && (
              <div className="absolute inset-0">
                <FighterStagePreview
                  isDemoActive={isDemoMode}
                  activePunch={lastPunch?.type ?? null}
                />
              </div>
            )}

            {/* Top Left Status Pill */}
            <div className="absolute top-4 left-4 flex items-center gap-2 px-3 py-1 rounded-md bg-black/75 border border-white/15 backdrop-blur-md">
              <Radio
                className={`w-3.5 h-3.5 ${
                  isRoundActive || isDemoMode
                    ? 'text-ringRed animate-pulse'
                    : 'text-ringBone/40'
                }`}
              />
              <span className="text-[11px] font-bold tracking-widest uppercase">
                {isDemoMode
                  ? 'DEMO'
                  : isRoundActive
                  ? `LIVE • ${fps} FPS`
                  : isCameraOn
                  ? `PREVIEW • ${fps} FPS`
                  : 'PREVIEW'}
              </span>
            </div>

            {/* Top Right Combo Badge */}
            {(isCameraOn || isDemoMode) && (
              <div className="absolute top-4 right-4 px-4 py-1.5 rounded-lg bg-black/75 border border-ringVolt/50 backdrop-blur-md text-right">
                <span className="block text-[9px] tracking-[0.2em] uppercase text-ringBone/50">
                  Combo
                </span>
                <span className="font-display text-2xl font-bold text-ringVolt leading-none">
                  {combo}x
                </span>
              </div>
            )}

            {/* Center Punch Flash Alert */}
            {lastPunch && (
              <div className="pointer-events-none absolute inset-x-0 bottom-14 flex flex-col items-center">
                <div className="px-7 py-1.5 rounded-lg bg-ringRed text-ringBone font-display text-4xl font-bold uppercase tracking-wider shadow-2xl">
                  {lastPunch.type}
                </div>
                <div className="mt-1 px-4 py-1 rounded-full bg-black/85 text-ringVolt text-xs font-bold uppercase tracking-widest flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5" />
                  Speed {lastPunch.speed}% • {lastPunch.feedback}
                </div>
              </div>
            )}

            {/* Form Warning Bar */}
            {isCameraOn && isRoundActive && formWarning && !lastPunch && (
              <div className="pointer-events-none absolute inset-x-4 bottom-4 flex items-center justify-center gap-2 py-2 rounded-lg bg-black/85 border border-ringRed/70 text-ringBone text-xs font-bold tracking-[0.15em] uppercase">
                <AlertTriangle className="w-4 h-4 text-ringRed" />
                {formWarning}
              </div>
            )}

            {/* Bottom Volt Ready Bar */}
            {!isRoundActive && !isDemoMode && (
              <div className="absolute inset-x-0 bottom-0 bg-ringVolt text-ringBlack text-center py-1.5 text-xs font-bold tracking-wider uppercase">
                {isCameraOn
                  ? 'Ready • click Start Practice below to count punches'
                  : 'Ready • start practice or try demo to count'}
              </div>
            )}
          </div>

          {/* Right Form Lab Coach Card */}
          <div className="bg-[#0e131b] border border-white/10 rounded-xl p-4 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-ringBone/50">
                  Coach / Form Lab
                </span>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-ringVolt/15 text-ringVolt">
                  {stance}
                </span>
              </div>

              {/* Auto-Animating 3D-Style Coach Avatar */}
              <div className="mb-3">
                <CoachAvatar stance={stance} activePunch={lastPunch?.type ?? null} />
              </div>

              <div className="bg-[#151c27] border border-white/10 rounded-lg p-3.5 mb-3">
                <div className="flex items-center gap-2 text-ringVolt text-xs font-bold mb-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  Active Focus
                </div>
                <p className="text-xs text-ringBone/70 leading-relaxed">
                  {stance === 'orthodox'
                    ? 'Set your left foot forward, tuck your chin, and bring both fists back to your cheeks after every strike.'
                    : 'Set your right foot forward, keep elbows close to your ribs, and snap your rear cross straight from the guard.'}
                </p>
              </div>

              {/* Strike Breakdown Compact */}
              <div className="space-y-1.5">
                <span className="block text-[10px] uppercase tracking-[0.2em] text-ringRed font-bold mb-1">
                  Strike Breakdown
                </span>
                {(['JAB', 'CROSS', 'HOOK', 'UPPERCUT', 'DUCK'] as PunchType[]).map((type) => (
                  <div
                    key={type}
                    className="flex items-center justify-between text-xs border-b border-white/5 pb-1 last:border-0"
                  >
                    <span className="font-bold tracking-widest text-ringBone/60">{type}</span>
                    <span className="font-display text-base font-bold text-ringBone">
                      {counts[type]}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-white/10">
              <button
                onClick={() => setSoundOn((s) => !s)}
                className="flex-1 flex items-center justify-center gap-1.5 bg-white/5 hover:bg-white/10 border border-white/15 rounded-lg py-2 text-[11px] font-bold uppercase tracking-wider text-ringBone/80"
              >
                {soundOn ? (
                  <Volume2 className="w-3.5 h-3.5 text-ringVolt" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                {soundOn ? 'Voice On' : 'Muted'}
              </button>
              <button
                onClick={resetSession}
                className="flex-1 flex items-center justify-center gap-1.5 bg-white/5 hover:bg-white/10 border border-white/15 rounded-lg py-2 text-[11px] font-bold uppercase tracking-wider text-ringBone/80"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
          </div>
        </div>

        {/* Live Form Check Strip */}
        <div className="bg-[#0e131b] border border-white/10 border-l-4 border-l-ringVolt rounded-xl px-5 py-3.5 grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <span className="block text-[10px] uppercase tracking-[0.2em] text-ringBone/40">
              Live Form Check
            </span>
            <p className="text-sm font-semibold text-ringBone mt-0.5">
              {formWarning
                ? formWarning
                : isCameraOn
                ? 'Raise both fists & face camera'
                : 'Enable camera or try demo'}
            </p>
          </div>
          <div>
            <span className="block text-[10px] uppercase tracking-[0.2em] text-ringBone/40">
              Guard
            </span>
            <p className="text-sm font-bold text-ringVolt mt-0.5">{guardStatus}</p>
          </div>
          <div>
            <span className="block text-[10px] uppercase tracking-[0.2em] text-ringBone/40">
              Peak Elbow Angle
            </span>
            <p className="text-sm font-bold text-ringBone mt-0.5">
              {peakAngle !== null ? `${peakAngle}°` : '—'}
            </p>
          </div>
          <div>
            <span className="block text-[10px] uppercase tracking-[0.2em] text-ringBone/40">
              Tracking Status
            </span>
            <p className="text-sm font-bold text-ringBone mt-0.5">
              {landmarksCount > 0 ? `${landmarksCount}/33 joints locked` : '—'}
            </p>
          </div>
        </div>

        {/* Primary Stats & Start Practice Strip */}
        <div className="bg-[#0e131b] border border-white/10 rounded-xl px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-6 flex-1">
            <div>
              <span className="block text-[10px] uppercase tracking-[0.2em] text-ringBone/40">
                Total Punches
              </span>
              <span className="font-display text-4xl font-bold text-ringVolt">{totalStrikes}</span>
            </div>
            <div>
              <span className="block text-[10px] uppercase tracking-[0.2em] text-ringBone/40">
                Left
              </span>
              <span className="font-display text-4xl font-bold text-sky-400">{leftStrikes}</span>
            </div>
            <div>
              <span className="block text-[10px] uppercase tracking-[0.2em] text-ringBone/40">
                Right
              </span>
              <span className="font-display text-4xl font-bold text-ringRed">{rightStrikes}</span>
            </div>
            <div>
              <span className="block text-[10px] uppercase tracking-[0.2em] text-ringBone/40">
                Round Time
              </span>
              <span className="font-display text-4xl font-bold text-ringBone">
                {mins}:{secs}
              </span>
            </div>
            <div className="hidden sm:block">
              <span className="text-[10px] uppercase tracking-[0.2em] text-ringBone/40 flex items-center gap-1">
                <Trophy className="w-3 h-3 text-ringVolt" />
                Best Combo
              </span>
              <span className="font-display text-4xl font-bold text-ringBone">{bestCombo}x</span>
            </div>
          </div>

          <button
            onClick={toggleRound}
            disabled={!isCameraOn}
            className={`px-7 py-3 rounded-lg font-display text-base font-bold uppercase tracking-wider transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap ${
              isRoundActive
                ? 'bg-ringRed text-ringBone hover:bg-ringBone hover:text-ringBlack'
                : 'bg-ringVolt text-ringBlack hover:bg-ringBone'
            }`}
          >
            {isRoundActive ? 'Pause Round' : 'Start Practice'}
          </button>
        </div>
      </section>

      {/* Phase 4: Fight Lab Analytics & History */}
      <AnalyticsDashboard sessions={sessions} onClearHistory={handleClearHistory} />
    </>
  );
}