import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

interface CoachAvatarProps {
  stance: 'orthodox' | 'southpaw';
  activePunch?: string | null;
}

export default function CoachAvatar({ stance, activePunch }: CoachAvatarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [halfSpeed, setHalfSpeed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let t = 0;

    const drawGlove = (
      x: number,
      y: number,
      r: number,
      baseColor: string,
      highlightColor: string
    ) => {
      const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
      grad.addColorStop(0, highlightColor);
      grad.addColorStop(1, baseColor);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      // Wrist cuff
      ctx.fillStyle = '#111827';
      ctx.fillRect(x - r * 0.55, y + r * 0.65, r * 1.1, 6);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x - r * 0.55, y + r * 0.65 + 2, r * 1.1, 2);
    };

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Subtle dark gym studio background
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#1e2636');
      bg.addColorStop(1, '#111622');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      if (!isPaused) {
        t += halfSpeed ? 0.035 : 0.07;
      }

      const cx = w / 2;
      const bob = Math.sin(t * 2) * 3.5;
      const cy = h / 2 + 12 + bob;
      const flip = stance === 'southpaw' ? -1 : 1;

      ctx.save();
      ctx.translate(cx, 0);
      ctx.scale(flip, 1);

      // Punch wave animation
      const wave = Math.sin(t);
      const leftExt = wave > 0.25 ? (wave - 0.25) / 0.75 : 0;
      const rightExt = wave < -0.25 ? (-wave - 0.25) / 0.75 : 0;

      // Shorts
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.roundRect(-28, cy + 28, 56, 40, [8, 8, 4, 4]);
      ctx.fill();

      // Legs
      ctx.fillStyle = '#c58c6d';
      ctx.fillRect(-24, cy + 62, 16, 30);
      ctx.fillRect(8, cy + 62, 16, 30);

      // Volt Waistband
      ctx.fillStyle = '#CCFF00';
      ctx.fillRect(-28, cy + 24, 56, 6);

      // Torso (3D shaded tank top)
      const torsoGrad = ctx.createLinearGradient(-30, cy - 30, 30, cy + 24);
      torsoGrad.addColorStop(0, '#3b4d6b');
      torsoGrad.addColorStop(1, '#1e293b');
      ctx.fillStyle = torsoGrad;
      ctx.beginPath();
      ctx.roundRect(-30, cy - 30, 60, 56, [18, 18, 6, 6]);
      ctx.fill();

      // Shoulders
      ctx.fillStyle = '#c58c6d';
      ctx.beginPath();
      ctx.arc(-32, cy - 18, 12, 0, Math.PI * 2);
      ctx.arc(32, cy - 18, 12, 0, Math.PI * 2);
      ctx.fill();

      // Neck & Head
      ctx.fillStyle = '#b57b5c';
      ctx.fillRect(-8, cy - 42, 16, 14);

      const headGrad = ctx.createRadialGradient(-4, cy - 58, 4, 0, cy - 54, 22);
      headGrad.addColorStop(0, '#d99e7c');
      headGrad.addColorStop(1, '#a1694b');
      ctx.fillStyle = headGrad;
      ctx.beginPath();
      ctx.ellipse(0, cy - 54, 17, 20, 0, 0, Math.PI * 2);
      ctx.fill();

      // Hair
      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.arc(0, cy - 64, 17, Math.PI, 0);
      ctx.fill();

      // Left Arm (Blue Glove)
      const lx = -24 - leftExt * 16;
      const ly = cy - 40 - leftExt * 14;
      const lr = 14 + leftExt * 6;
      ctx.strokeStyle = '#b57b5c';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-32, cy - 16);
      ctx.lineTo(-34 - leftExt * 6, cy + 4);
      ctx.lineTo(lx, ly);
      ctx.stroke();
      drawGlove(lx, ly, lr, '#1d4ed8', '#60a5fa');

      // Right Arm (Pink Glove)
      const rx = 20 + rightExt * 20;
      const ry = cy - 38 - rightExt * 14;
      const rr = 14 + rightExt * 7;
      ctx.strokeStyle = '#b57b5c';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(32, cy - 16);
      ctx.lineTo(36 + rightExt * 8, cy + 4);
      ctx.lineTo(rx, ry);
      ctx.stroke();
      drawGlove(rx, ry, rr, '#be123c', '#fb7185');

      ctx.restore();

      animId = requestAnimationFrame(draw);
    };

    draw();

    return () => cancelAnimationFrame(animId);
  }, [stance, isPaused, halfSpeed]);

  return (
    <div className="space-y-2.5">
      <div className="relative rounded-lg overflow-hidden border border-white/10 bg-[#111622] h-40 flex items-center justify-center">
        <canvas ref={canvasRef} width={260} height={170} className="w-full h-full object-cover" />
        <span className="absolute top-2 left-2 text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded bg-black/60 text-ringVolt">
          {activePunch ? activePunch : stance === 'orthodox' ? 'JAB • CROSS' : 'SOUTHPAW'}
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          onClick={() => setIsPaused((p) => !p)}
          className="flex-1 flex items-center justify-center gap-1 bg-[#151c27] hover:bg-white/10 border border-white/15 rounded-md py-1.5 text-[10px] font-bold uppercase tracking-wider text-ringBone/80"
        >
          {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
          {isPaused ? 'Play' : 'Pause'}
        </button>
        <button
          onClick={() => setHalfSpeed((s) => !s)}
          className={`flex-1 rounded-md py-1.5 text-[10px] font-bold uppercase tracking-wider border transition-colors ${
            halfSpeed
              ? 'bg-ringVolt/20 border-ringVolt text-ringVolt'
              : 'bg-[#151c27] border-white/15 text-ringBone/80 hover:bg-white/10'
          }`}
        >
          ½ speed
        </button>
      </div>
    </div>
  );
}