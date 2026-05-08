/**
 * Central configuration so gameplay tuning is easy.
 */
export const CONFIG = {
  gravity: 1650,
  baseSpeed: 300,
  jumpVelocity: 620,
  floorHeight: 110,
  cubeSize: 34,
  bpm: 132,
  levelBeats: 170,
  difficultyRamp: 0.22,
  particleCountOnDeath: 28,
};

/**
 * More Geometry-Dash-like palette (flat bright colors, no neon glow).
 */
export const COLORS = {
  skyTop: '#4fc2ff',
  skyBottom: '#1e7fd1',
  backHill: '#2f5fa7',
  midHill: '#24498c',
  grid: 'rgba(255,255,255,0.08)',
  groundTop: '#1a3a67',
  groundBody: '#16345e',
  cube: '#ffd93a',
  cubeDark: '#d5b428',
  cubeEye: '#2a2a2a',
  spike: '#ff5c5c',
  spikeDark: '#c94444',
  saw: '#f4f4f4',
  sawCore: '#7e8fa3',
  platform: '#58c466',
  platformDark: '#3f9f4b',
};
