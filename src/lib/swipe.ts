export type SwipeCommit = "invite" | "maybe";

const AXIS_PX = 6;
const AXIS_RATIO = 1.15;
const THRESHOLD_PX = 64;
const THRESHOLD_RATIO = 0.2;
const FLICK_PX = 28;
const FLICK_VELOCITY = 0.45;

export function lockSwipeAxis(dx: number, dy: number): "x" | "y" | null {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ax < AXIS_PX && ay < AXIS_PX) {
    return null;
  }
  return ax >= ay * AXIS_RATIO ? "x" : "y";
}

export function commitSwipe(
  offsetX: number,
  width: number,
  velocityX = 0,
): SwipeCommit | null {
  const threshold = Math.max(THRESHOLD_PX, Math.round(width * THRESHOLD_RATIO));
  const flickedRight = offsetX > FLICK_PX && velocityX >= FLICK_VELOCITY;
  const flickedLeft = offsetX < -FLICK_PX && velocityX <= -FLICK_VELOCITY;
  if (offsetX >= threshold || flickedRight) {
    return "invite";
  }
  if (offsetX <= -threshold || flickedLeft) {
    return "maybe";
  }
  return null;
}

export function followSwipe(dx: number, width: number): number {
  const cap = Math.max(72, width * 0.42);
  if (Math.abs(dx) <= cap) {
    return dx;
  }
  const extra = Math.abs(dx) - cap;
  const damped = cap + extra * 0.16;
  return dx < 0 ? -damped : damped;
}
