export type SwipeCommit = "invite" | "maybe";

const AXIS_PX = 8;
const THRESHOLD_PX = 56;
const THRESHOLD_RATIO = 0.18;
const FLICK_PX = 20;
const FLICK_VELOCITY = 0.35;
const LINEAR_RATIO = 0.85;

export function swipeThreshold(width: number): number {
  return Math.max(THRESHOLD_PX, Math.round(width * THRESHOLD_RATIO));
}

export function lockSwipeAxis(dx: number, dy: number): "x" | "y" | null {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ax < AXIS_PX && ay < AXIS_PX) {
    return null;
  }
  return ax >= ay ? "x" : "y";
}

export function commitSwipe(
  offsetX: number,
  width: number,
  velocityX = 0,
): SwipeCommit | null {
  const threshold = swipeThreshold(width);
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
  if (width <= 0) {
    return dx;
  }
  const sign = dx < 0 ? -1 : 1;
  const ax = Math.abs(dx);
  const linear = width * LINEAR_RATIO;
  if (ax <= linear) {
    return sign * ax;
  }
  const extra = ax - linear;
  const damped = linear + extra * 0.12;
  return sign * Math.min(width, damped);
}

export function smoothVelocity(
  previous: number,
  travel: number,
  dt: number,
): number {
  if (dt <= 0) {
    return previous;
  }
  return previous * 0.7 + (travel / dt) * 0.3;
}

export function settleSwipeMs(
  from: number,
  to: number,
  velocityX: number,
): number {
  const remaining = Math.abs(to - from);
  const speed = Math.max(0.5, Math.abs(velocityX));
  return Math.round(Math.max(150, Math.min(220, remaining / speed)));
}
