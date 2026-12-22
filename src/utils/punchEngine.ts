import type { NormalizedLandmark } from '@mediapipe/tasks-vision';

export type PunchType = 'JAB' | 'CROSS' | 'HOOK' | 'UPPERCUT' | 'DUCK';

export interface PunchEvent {
  type: PunchType;
  side: 'LEFT' | 'RIGHT' | 'BODY';
  speed: number;
  timestamp: number;
  feedback: string;
}

export interface TrackerState {
  prevLeftWrist: { x: number; y: number } | null;
  prevRightWrist: { x: number; y: number } | null;
  prevNoseY: number | null;
  lastPunchTime: number;
  lastLeftPunchTime: number;
  lastRightPunchTime: number;
  lastDuckTime: number;
}

export function createInitialTrackerState(): TrackerState {
  return {
    prevLeftWrist: null,
    prevRightWrist: null,
    prevNoseY: null,
    lastPunchTime: 0,
    lastLeftPunchTime: 0,
    lastRightPunchTime: 0,
    lastDuckTime: 0,
  };
}

// Check if a landmark is actually visible & inside the camera frame
function isVisible(lm: NormalizedLandmark | undefined, minVis = 0.65): boolean {
  if (!lm) return false;
  const vis = lm.visibility ?? 0;
  return (
    vis >= minVis &&
    lm.x >= 0.02 &&
    lm.x <= 0.98 &&
    lm.y >= 0.02 &&
    lm.y <= 0.98
  );
}

// 3 points ke beech ka angle (degrees mein)
function getAngle(a: NormalizedLandmark, b: NormalizedLandmark, c: NormalizedLandmark): number {
  const radians =
    Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
  let angle = Math.abs((radians * 180) / Math.PI);
  if (angle > 180) angle = 360 - angle;
  return angle;
}

function getDistance(
  p1: { x: number; y: number },
  p2: { x: number; y: number }
): number {
  return Math.hypot(p2.x - p1.x, p2.y - p1.y);
}

export function analyzePose(
  landmarks: NormalizedLandmark[],
  state: TrackerState,
  now: number
): { event: PunchEvent | null; formWarning: string | null } {
  // MediaPipe Pose Landmark indices
  const nose = landmarks[0];
  const leftShoulder = landmarks[11];
  const rightShoulder = landmarks[12];
  const leftElbow = landmarks[13];
  const rightElbow = landmarks[14];
  const leftWrist = landmarks[15];
  const rightWrist = landmarks[16];

  const shouldersVisible = isVisible(leftShoulder, 0.65) && isVisible(rightShoulder, 0.65);
  const leftArmVisible = isVisible(leftElbow, 0.6) && isVisible(leftWrist, 0.65);
  const rightArmVisible = isVisible(rightElbow, 0.6) && isVisible(rightWrist, 0.65);

  // If upper body is not clearly visible (e.g., sitting close-up with only face in frame),
  // reset previous positions so no phantom/jitter punches are ever triggered.
  if (!shouldersVisible) {
    state.prevLeftWrist = null;
    state.prevRightWrist = null;
    state.prevNoseY = null;
    return { event: null, formWarning: 'STEP BACK — SHOW SHOULDERS & HANDS' };
  }

  let event: PunchEvent | null = null;
  let formWarning: string | null = null;

  // Guard / Hands-up form check (only when both arms are visible)
  const shoulderAvgY = (leftShoulder.y + rightShoulder.y) / 2;
  if (
    leftArmVisible &&
    rightArmVisible &&
    leftWrist.y > shoulderAvgY + 0.18 &&
    rightWrist.y > shoulderAvgY + 0.18
  ) {
    formWarning = 'KEEP YOUR HANDS UP — PROTECT YOUR CHIN';
  }

  const leftElbowAngle = leftArmVisible ? getAngle(leftShoulder, leftElbow, leftWrist) : 0;
  const rightElbowAngle = rightArmVisible ? getAngle(rightShoulder, rightElbow, rightWrist) : 0;

  // Strict thresholds to avoid false positives from minor jitter
  const PUNCH_COOLDOWN = 420;
  const MIN_PUNCH_SPEED = 0.08;

  // --- LEFT HAND DETECTION (JAB / HOOK / UPPERCUT) ---
  if (leftArmVisible) {
    if (state.prevLeftWrist) {
      const dx = leftWrist.x - state.prevLeftWrist.x;
      const dy = leftWrist.y - state.prevLeftWrist.y;
      const speed = getDistance(state.prevLeftWrist, leftWrist);

      if (speed > MIN_PUNCH_SPEED && now - state.lastLeftPunchTime > PUNCH_COOLDOWN) {
        if (dy < -0.06 && leftElbowAngle < 130) {
          event = {
            type: 'UPPERCUT',
            side: 'LEFT',
            speed: Math.min(100, Math.round(speed * 700)),
            timestamp: now,
            feedback: 'Sharp upward drive!',
          };
        } else if (Math.abs(dx) > 0.075 && leftElbowAngle < 140) {
          event = {
            type: 'HOOK',
            side: 'LEFT',
            speed: Math.min(100, Math.round(speed * 700)),
            timestamp: now,
            feedback: 'Rotate hips through the hook!',
          };
        } else if (leftElbowAngle > 142) {
          event = {
            type: 'JAB',
            side: 'LEFT',
            speed: Math.min(100, Math.round(speed * 700)),
            timestamp: now,
            feedback: 'Clean extension — snap it back!',
          };
        }

        if (event) {
          state.lastLeftPunchTime = now;
          state.lastPunchTime = now;
        }
      }
    }
    state.prevLeftWrist = { x: leftWrist.x, y: leftWrist.y };
  } else {
    state.prevLeftWrist = null;
  }

  // --- RIGHT HAND DETECTION (CROSS / HOOK / UPPERCUT) ---
  if (rightArmVisible) {
    if (!event && state.prevRightWrist) {
      const dx = rightWrist.x - state.prevRightWrist.x;
      const dy = rightWrist.y - state.prevRightWrist.y;
      const speed = getDistance(state.prevRightWrist, rightWrist);

      if (speed > MIN_PUNCH_SPEED && now - state.lastRightPunchTime > PUNCH_COOLDOWN) {
        if (dy < -0.06 && rightElbowAngle < 130) {
          event = {
            type: 'UPPERCUT',
            side: 'RIGHT',
            speed: Math.min(100, Math.round(speed * 700)),
            timestamp: now,
            feedback: 'Explosive power from the legs!',
          };
        } else if (Math.abs(dx) > 0.075 && rightElbowAngle < 140) {
          event = {
            type: 'HOOK',
            side: 'RIGHT',
            speed: Math.min(100, Math.round(speed * 700)),
            timestamp: now,
            feedback: 'Keep elbow level on the hook!',
          };
        } else if (rightElbowAngle > 142) {
          event = {
            type: 'CROSS',
            side: 'RIGHT',
            speed: Math.min(100, Math.round(speed * 700)),
            timestamp: now,
            feedback: 'Heavy straight right!',
          };
        }

        if (event) {
          state.lastRightPunchTime = now;
          state.lastPunchTime = now;
        }
      }
    }
    state.prevRightWrist = { x: rightWrist.x, y: rightWrist.y };
  } else {
    state.prevRightWrist = null;
  }

  // --- DEFENSIVE DUCK DETECTION ---
  if (isVisible(nose, 0.7)) {
    if (!event && state.prevNoseY !== null) {
      const noseDrop = nose.y - state.prevNoseY;
      if (noseDrop > 0.065 && now - state.lastDuckTime > 750) {
        event = {
          type: 'DUCK',
          side: 'BODY',
          speed: Math.min(100, Math.round(noseDrop * 900)),
          timestamp: now,
          feedback: 'Nice head movement — slip & counter!',
        };
        state.lastDuckTime = now;
      }
    }
    state.prevNoseY = nose.y;
  } else {
    state.prevNoseY = null;
  }

  return { event, formWarning };
}