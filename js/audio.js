/**
 * Tiny rhythm audio engine using WebAudio.
 * It produces a kick + hat pulse and exposes beat callbacks.
 */
export class RhythmAudio {
  constructor(bpm) {
    this.bpm = bpm;
    this.ctx = null;
    this.nextBeatTime = 0;
    this.beatIndex = 0;
    this.isRunning = false;
  }

  async start() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume();

    this.isRunning = true;
    this.nextBeatTime = this.ctx.currentTime;
  }

  stop() {
    this.isRunning = false;
  }

  schedule(dt, onBeat) {
    if (!this.isRunning || !this.ctx) return;

    const secPerBeat = 60 / this.bpm;
    const horizon = this.ctx.currentTime + dt + 0.08;

    while (this.nextBeatTime < horizon) {
      this.playBeat(this.nextBeatTime, this.beatIndex);
      onBeat?.(this.beatIndex, this.nextBeatTime);
      this.beatIndex += 1;
      this.nextBeatTime += secPerBeat;
    }
  }

  playBeat(time, index) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = index % 4 === 0 ? 'square' : 'triangle';
    o.frequency.setValueAtTime(index % 4 === 0 ? 90 : 180, time);

    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.22, time + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.07);

    o.connect(g);
    g.connect(this.ctx.destination);
    o.start(time);
    o.stop(time + 0.09);

    const hat = this.ctx.createBufferSource();
    const hatGain = this.ctx.createGain();
    hat.buffer = this.noiseBuffer();
    hatGain.gain.setValueAtTime(0.0001, time + 0.01);
    hatGain.gain.exponentialRampToValueAtTime(0.05, time + 0.015);
    hatGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.04);
    hat.connect(hatGain);
    hatGain.connect(this.ctx.destination);
    hat.start(time + 0.01);
    hat.stop(time + 0.05);
  }

  noiseBuffer() {
    const duration = 0.05;
    const length = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    return buffer;
  }
}
