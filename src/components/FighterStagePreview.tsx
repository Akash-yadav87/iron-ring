import { useEffect, useRef } from 'react';

interface FighterStagePreviewProps {
  isDemoActive: boolean;
  activePunch?: string | null;
}

export default function FighterStagePreview({
  isDemoActive,
  activePunch,
}: FighterStagePreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let t = 0;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;

      // 1. Background Grid
      ctx.fillStyle = '#0b0f16';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(255,255,255,0.04)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 36) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      const cx = w / 2;
      const cy = h / 2 + 20;

      // 2. Center Fighter Silhouette
      ctx.fillStyle = '#3b4252';
      // Head
      ctx.beginPath();
      ctx.arc(cx, cy - 115, 42, 0, Math.PI * 2);
      ctx.fill();
      // Torso
      ctx.beginPath();
      ctx.roundRect(cx - 58, cy - 68, 116, 220, [58, 58, 0, 0]);
      ctx.fill();

      // 3. Arm Positions (Static in PREVIEW, Animated in DEMO)
      let leftElbow = { x: cx - 76, y: cy - 20 };
      let leftWrist = { x: cx - 68, y: cy - 78 };
      let rightElbow = { x: cx + 76, y: cy - 20 };
      let rightWrist = { x: cx + 145, y: cy - 58 };
      let leftDeg = 3;
      let rightDeg = 156;

      if (isDemoActive) {
        t += 0.08;
        const punchWave = Math.sin(t);
        const isLeftPunch = punchWave > 0;

        if (isLeftPunch) {
          const ext = punchWave;
          leftElbow = { x: cx - 76 - ext * 24, y: cy - 20 - ext * 10 };
          leftWrist = { x: cx - 68 - ext * 85, y: cy - 78 - ext * 18 };
          leftDeg = Math.round(25 + ext * 135);
          rightDeg = Math.round(12 + (1 - ext) * 18);
        } else {
          const ext = Math.abs(punchWave);
          rightElbow = { x: cx + 76 + ext * 28, y: cy - 20 - ext * 10 };
          rightWrist = { x: cx + 90 + ext * 110, y: cy - 68 - ext * 12 };
          rightDeg = Math.round(28 + ext * 132);
          leftDeg = Math.round(8 + (1 - ext) * 14);
        }
      }

      const drawArm = (
        shoulder: { x: number; y: number },
        elbow: { x: number; y: number },
        wrist: { x: number; y: number },
        color: string,
        deg: number,
        labelOffsetX: number
      ) => {
        // Motion line
        ctx.strokeStyle = color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(shoulder.x, shoulder.y);
        ctx.lineTo(elbow.x, elbow.y);
        ctx.lineTo(wrist.x, wrist.y);
        ctx.stroke();

        // Joint dots
        ctx.fillStyle = '#ffffff';
        [shoulder, elbow].forEach((pt) => {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
          ctx.fill();
        });

        // Glowing Wrist Ring
        ctx.strokeStyle = color;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(wrist.x, wrist.y, 13, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#0b0f16';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(wrist.x, wrist.y, 4, 0, Math.PI * 2);
        ctx.fill();

        // Degree Badge
        const bx = elbow.x + labelOffsetX;
        const by = elbow.y + 18;
        ctx.fillStyle = 'rgba(0,0,0,0.8)';
        ctx.fillRect(bx, by, 44, 22);
        ctx.fillStyle = color;
        ctx.font = 'bold 13px monospace';
        ctx.fillText(`${deg}°`, bx + 7, by + 15);
      };

      // Draw Left (Cyan) & Right (Pink) Arms
      drawArm({ x: cx - 64, y: cy - 35 }, leftElbow, leftWrist, '#38bdf8', leftDeg, -48);
      drawArm({ x: cx + 64, y: cy - 35 }, rightElbow, rightWrist, '#fb7185', rightDeg, -8);

      if (isDemoActive && activePunch) {
        ctx.fillStyle = 'rgba(204,255,0,0.9)';
        ctx.font = 'bold 14px sans-serif';
        ctx.fillText(`DEMO: ${activePunch}`, 16, h - 18);
      }

      if (isDemoActive) {
        animId = requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [isDemoActive, activePunch]);

  return (
    <canvas
      ref={canvasRef}
      width={640}
      height={360}
      className="w-full h-full object-cover"
    />
  );
}