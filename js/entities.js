/** Lightweight entity helpers and drawing primitives. */

export class Player {
  constructor(x, y, size) {
    this.x = x;
    this.y = y;
    this.size = size;
    this.vy = 0;
    this.rotation = 0;
    this.onGround = false;
  }

  get bounds() {
    return { x: this.x, y: this.y, w: this.size, h: this.size };
  }
}

export function makeParticle(x, y, vx, vy, life, color) {
  return { x, y, vx, vy, life, maxLife: life, color };
}

export function aabb(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function pointInCircle(px, py, cx, cy, r) {
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy <= r * r;
}
