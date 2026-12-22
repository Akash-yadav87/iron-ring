import { ArrowUpRight, Crosshair, Cpu, ShieldCheck } from 'lucide-react';

interface HeroSectionProps {
  onStart: () => void;
}

export default function HeroSection({ onStart }: HeroSectionProps) {
  return (
    <section className="relative min-h-[calc(100vh-80px)] flex flex-col justify-between overflow-hidden px-6 py-16">
      <div className="pointer-events-none select-none absolute -top-6 -right-10 font-display text-[18vw] font-bold leading-none outline-text uppercase z-0">
        STRIKE
      </div>

      <div className="max-w-7xl mx-auto w-full relative z-10 my-auto">
        <div className="inline-flex items-center gap-2 px-3 py-1 border border-ringRed/40 bg-ringRed/10 rounded-sm mb-8">
          <span className="w-2 h-2 rounded-full bg-ringRed animate-pulse" />
          <span className="text-xs font-bold tracking-[0.2em] uppercase text-ringBone/90">
            Phase 01 • Live Vision Engine
          </span>
        </div>

        <h1 className="font-display text-6xl sm:text-8xl lg:text-[9rem] font-bold uppercase leading-[0.88] tracking-tight text-ringBone max-w-5xl">
          TURN YOUR <br />
          WEBCAM INTO A <br />
          <span className="text-ringRed">FIGHT COACH.</span>
        </h1>

        <div className="mt-10 flex flex-col sm:flex-row sm:items-end justify-between gap-8 border-t border-white/15 pt-8">
          <p className="text-ringBone/70 text-lg max-w-xl leading-relaxed">
            Real-time biomechanical pose tracking running 100% inside your browser. No wearables, no sensors, no paid cloud APIs—just raw computer vision and instant feedback.
          </p>

          <button
            onClick={onStart}
            className="group inline-flex items-center gap-3 bg-ringVolt text-ringBlack px-8 py-4 font-display text-xl font-bold uppercase tracking-wider rounded-sm hover:bg-ringBone transition-colors shrink-0"
          >
            Launch Live Tracker
            <ArrowUpRight className="w-6 h-6 group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-14">
          <div className="bg-ringSurface/90 border border-white/10 p-6 rounded-sm backdrop-blur-sm">
            <Cpu className="w-6 h-6 text-ringRed mb-4" />
            <h3 className="font-display text-xl uppercase tracking-wide mb-2">33-Point Tracking</h3>
            <p className="text-sm text-ringBone/60">
              MediaPipe Pose Landmarker maps shoulders, elbows, wrists, hips, and knees at real-time FPS.
            </p>
          </div>
          <div className="bg-ringSurface/90 border border-white/10 p-6 rounded-sm backdrop-blur-sm">
            <Crosshair className="w-6 h-6 text-ringVolt mb-4" />
            <h3 className="font-display text-xl uppercase tracking-wide mb-2">Zero Latency</h3>
            <p className="text-sm text-ringBone/60">
              Runs locally on your laptop GPU/WebGL. Fast response with zero video frames leaving your device.
            </p>
          </div>
          <div className="bg-ringSurface/90 border border-white/10 p-6 rounded-sm backdrop-blur-sm">
            <ShieldCheck className="w-6 h-6 text-ringBone mb-4" />
            <h3 className="font-display text-xl uppercase tracking-wide mb-2">Built for Evolution</h3>
            <p className="text-sm text-ringBone/60">
              Engineered as a modular 5-phase platform ready for punch detection, combos, and leaderboards.
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full mt-12 flex items-center justify-between text-xs uppercase tracking-[0.2em] text-ringBone/40 relative z-10">
        <span>Zero-Cost Architecture • React + MediaPipe</span>
        <span>Made by Akash Yadav</span>
      </div>
    </section>
  );
}