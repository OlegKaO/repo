import { Game } from './game.js';

const canvas = document.getElementById('gameCanvas');
const ui = {
  progressBar: document.getElementById('progressBar'),
  attempts: document.getElementById('attempts'),
  status: document.getElementById('status'),
  speedControl: document.getElementById('speedControl'),
  jumpControl: document.getElementById('jumpControl'),
};

const game = new Game(canvas, ui);
requestAnimationFrame(game.loop);
