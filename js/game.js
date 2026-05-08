import { CONFIG, COLORS } from './config.js';
import { Player, aabb, makeParticle, pointInCircle } from './entities.js';
import { buildLevel } from './level.js';
import { RhythmAudio } from './audio.js';

export class Game {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ui = ui;

    this.player = new Player(120, 0, CONFIG.cubeSize);
    this.audio = new RhythmAudio(CONFIG.bpm);

    this.speed = CONFIG.baseSpeed;
    this.jumpVelocity = CONFIG.jumpVelocity;

    this.floorY = 0;
    this.obstacles = [];
    this.particles = [];
    this.attempts = 0;
    this.elapsed = 0;
    this.events = buildLevel(CONFIG.levelBeats);
    this.nextEventIdx = 0;
    this.beatPulse = 0;

    this.started = false;
    this.dead = false;
    this.lastTime = performance.now();

    this.resize();
    this.resetRun();
    this.bindInput();
  }

  bindInput() {
    const jumpHandler = (e) => {
      if (e) e.preventDefault?.();
      if (!this.started) {
        this.started = true;
        this.ui.status.textContent = 'Go!';
        this.audio.start();
      }
      if (this.dead) return;
      if (this.player.onGround) {
        this.player.vy = -this.jumpVelocity;
        this.player.onGround = false;
      }
    };

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') jumpHandler(e);
    });
    this.canvas.addEventListener('pointerdown', jumpHandler, { passive: false });

    window.addEventListener('resize', () => this.resize());

    this.ui.speedControl.addEventListener('input', (e) => {
      this.speed = Number(e.target.value);
    });

    this.ui.jumpControl.addEventListener('input', (e) => {
      this.jumpVelocity = Number(e.target.value);
    });
  }

  resize() {
    this.canvas.width = window.innerWidth * devicePixelRatio;
    this.canvas.height = window.innerHeight * devicePixelRatio;
    this.ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    this.floorY = window.innerHeight - CONFIG.floorHeight;
    this.player.y = Math.min(this.player.y, this.floorY - this.player.size);
  }

  resetRun() {
    this.dead = false;
    this.elapsed = 0;
    this.obstacles = [];
    this.particles = [];
    this.nextEventIdx = 0;
    this.player.x = 120;
    this.player.y = this.floorY - this.player.size;
    this.player.vy = 0;
    this.player.rotation = 0;
    this.player.onGround = true;
    this.audio.beatIndex = 0;
    this.ui.progressBar.style.width = '0%';
  }

  spawnFromEvent(event) {
    const x = window.innerWidth + 80;
    const laneY = this.floorY - event.lane * 85;

    if (event.type === 'spike') {
      const count = event.count || 1;
      for (let i = 0; i < count; i += 1) {
        this.obstacles.push({ type: 'spike', x: x + i * 30, y: this.floorY, w: 28, h: 32 });
      }
    }

    if (event.type === 'saw') {
      this.obstacles.push({
        type: 'saw',
        x,
        y: laneY - 30,
        r: event.radius || 20,
        angle: 0,
        spin: 5 + Math.random() * 2,
      });
    }

    if (event.type === 'platform') {
      this.obstacles.push({
        type: 'platform',
        x,
        y: laneY,
        baseY: laneY,
        w: event.width || 120,
        h: 22,
        amp: event.amp || 30,
        t: 0,
      });
    }
  }

  die() {
    this.dead = true;
    this.attempts += 1;
    this.ui.attempts.textContent = `Attempts: ${this.attempts}`;
    this.ui.status.textContent = 'Crash!';

    for (let i = 0; i < CONFIG.particleCountOnDeath; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const s = 90 + Math.random() * 250;
      this.particles.push(
        makeParticle(
          this.player.x + this.player.size / 2,
          this.player.y + this.player.size / 2,
          Math.cos(a) * s,
          Math.sin(a) * s,
          0.55 + Math.random() * 0.35,
          i % 2 === 0 ? COLORS.cube : COLORS.spike,
        ),
      );
    }

    setTimeout(() => {
      this.ui.status.textContent = 'Go!';
      this.resetRun();
    }, 220);
  }

  update(dt) {
    if (!this.started) return;

    if (!this.dead) {
      this.elapsed += dt;
      this.beatPulse = Math.max(0, this.beatPulse - dt * 2.6);

      const ramp = 1 + Math.min(0.85, (this.elapsed / 55) * CONFIG.difficultyRamp);
      const worldSpeed = this.speed * ramp;

      this.audio.schedule(dt, (beat) => {
        this.beatPulse = 1;
        while (this.nextEventIdx < this.events.length && this.events[this.nextEventIdx].beat <= beat) {
          this.spawnFromEvent(this.events[this.nextEventIdx]);
          this.nextEventIdx += 1;
        }
      });

      this.player.vy += CONFIG.gravity * dt;
      this.player.y += this.player.vy * dt;

      if (this.player.y >= this.floorY - this.player.size) {
        this.player.y = this.floorY - this.player.size;
        this.player.vy = 0;
        this.player.onGround = true;
      }

      this.player.rotation += (this.player.onGround ? 0 : 4.8) * dt;

      for (const obstacle of this.obstacles) {
        obstacle.x -= worldSpeed * dt;
        if (obstacle.type === 'saw') obstacle.angle += obstacle.spin * dt;
        if (obstacle.type === 'platform') {
          obstacle.t += dt;
          obstacle.y = obstacle.baseY + Math.sin(obstacle.t * 2.2) * obstacle.amp;
        }
      }

      this.obstacles = this.obstacles.filter((o) => o.x > -220);

      const p = this.player.bounds;
      for (const o of this.obstacles) {
        if (o.type === 'spike' && aabb(p, { x: o.x + 2, y: o.y - o.h, w: o.w - 4, h: o.h })) this.die();
        if (o.type === 'platform' && aabb(p, o)) this.die();
        if (o.type === 'saw') {
          const px = p.x + p.w / 2;
          const py = p.y + p.h / 2;
          if (pointInCircle(px, py, o.x, o.y, o.r + p.w * 0.35)) this.die();
        }
      }

      const progress = Math.min(1, (this.audio.beatIndex || 0) / CONFIG.levelBeats);
      this.ui.progressBar.style.width = `${(progress * 100).toFixed(2)}%`;

      if (progress >= 1) {
        this.ui.status.textContent = 'Loop';
        this.resetRun();
      }
    }

    for (const particle of this.particles) {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 360 * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  drawBackground() {
    const { ctx } = this;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const scroll = (this.elapsed * this.speed) % w;

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, COLORS.skyTop);
    grad.addColorStop(1, COLORS.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Parallax blocks/hills for more GD-like visual rhythm.
    ctx.fillStyle = COLORS.backHill;
    for (let i = -1; i < 6; i += 1) {
      const x = i * 280 - scroll * 0.2;
      ctx.beginPath();
      ctx.moveTo(x, this.floorY);
      ctx.lineTo(x + 90, this.floorY - 90);
      ctx.lineTo(x + 180, this.floorY);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = COLORS.midHill;
    for (let i = -1; i < 8; i += 1) {
      const x = i * 200 - scroll * 0.38;
      ctx.fillRect(x, this.floorY - 45, 72, 45);
      ctx.beginPath();
      ctx.moveTo(x, this.floorY - 45);
      ctx.lineTo(x + 36, this.floorY - 90);
      ctx.lineTo(x + 72, this.floorY - 45);
      ctx.closePath();
      ctx.fill();
    }

    ctx.strokeStyle = COLORS.grid;
    for (let x = -46; x < w + 46; x += 46) {
      const gx = x - ((this.elapsed * this.speed * 0.2) % 46);
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, this.floorY);
      ctx.stroke();
    }

    ctx.fillStyle = COLORS.groundTop;
    ctx.fillRect(0, this.floorY - 6, w, 6);
    ctx.fillStyle = COLORS.groundBody;
    ctx.fillRect(0, this.floorY, w, h - this.floorY);
  }

  drawPlayer() {
    const { ctx, player } = this;
    ctx.save();
    ctx.translate(player.x + player.size / 2, player.y + player.size / 2);
    ctx.rotate(player.rotation);

    ctx.fillStyle = COLORS.cubeDark;
    ctx.fillRect(-player.size / 2 + 2, -player.size / 2 + 2, player.size, player.size);
    ctx.fillStyle = COLORS.cube;
    ctx.fillRect(-player.size / 2, -player.size / 2, player.size, player.size);
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.strokeRect(-player.size / 2, -player.size / 2, player.size, player.size);

    // Simple face detail like an icon.
    ctx.fillStyle = COLORS.cubeEye;
    ctx.fillRect(-10, -7, 5, 5);
    ctx.fillRect(5, -7, 5, 5);
    ctx.fillRect(-8, 6, 16, 3);

    ctx.restore();
  }

  drawObstacles() {
    const { ctx } = this;

    for (const o of this.obstacles) {
      if (o.type === 'spike') {
        ctx.fillStyle = COLORS.spikeDark;
        ctx.beginPath();
        ctx.moveTo(o.x + 2, o.y);
        ctx.lineTo(o.x + o.w / 2 + 2, o.y - o.h);
        ctx.lineTo(o.x + o.w + 2, o.y);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = COLORS.spike;
        ctx.beginPath();
        ctx.moveTo(o.x, o.y);
        ctx.lineTo(o.x + o.w / 2, o.y - o.h);
        ctx.lineTo(o.x + o.w, o.y);
        ctx.closePath();
        ctx.fill();
      }

      if (o.type === 'platform') {
        ctx.fillStyle = COLORS.platformDark;
        ctx.fillRect(o.x + 2, o.y + 2, o.w, o.h);
        ctx.fillStyle = COLORS.platform;
        ctx.fillRect(o.x, o.y, o.w, o.h);
      }

      if (o.type === 'saw') {
        ctx.save();
        ctx.translate(o.x, o.y);
        ctx.rotate(o.angle);
        ctx.fillStyle = COLORS.saw;

        ctx.beginPath();
        for (let i = 0; i < 14; i += 1) {
          const t = (i / 14) * Math.PI * 2;
          const rr = i % 2 ? o.r * 0.72 : o.r * 1.12;
          const x = Math.cos(t) * rr;
          const y = Math.sin(t) * rr;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = COLORS.sawCore;
        ctx.beginPath();
        ctx.arc(0, 0, o.r * 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  drawParticles() {
    const { ctx } = this;
    for (const p of this.particles) {
      ctx.globalAlpha = p.life / p.maxLife;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, 3, 3);
    }
    ctx.globalAlpha = 1;
  }

  loop = (now) => {
    const dt = Math.min(0.033, (now - this.lastTime) / 1000);
    this.lastTime = now;

    this.update(dt);
    this.drawBackground();
    this.drawObstacles();
    this.drawPlayer();
    this.drawParticles();

    requestAnimationFrame(this.loop);
  };
}
