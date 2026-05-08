/**
 * Example beat-synced layout.
 * Each entry declares obstacle spawn(s) on a beat index.
 */
export const LEVEL_PATTERN = [
  { beat: 4, type: 'spike', lane: 0 },
  { beat: 8, type: 'spike', lane: 0 },
  { beat: 12, type: 'platform', lane: 1, width: 120, amp: 35 },
  { beat: 16, type: 'saw', lane: 0, radius: 18 },
  { beat: 20, type: 'spike', lane: 0, count: 2 },
  { beat: 24, type: 'platform', lane: 2, width: 150, amp: 45 },
  { beat: 28, type: 'saw', lane: 1, radius: 22 },
  { beat: 32, type: 'spike', lane: 0, count: 3 },
  { beat: 36, type: 'platform', lane: 1, width: 130, amp: 25 },
  { beat: 40, type: 'saw', lane: 2, radius: 20 },
  { beat: 44, type: 'spike', lane: 0, count: 2 },
  { beat: 48, type: 'saw', lane: 0, radius: 22 },
  { beat: 52, type: 'platform', lane: 2, width: 170, amp: 50 },
  { beat: 56, type: 'spike', lane: 0, count: 4 },
  { beat: 60, type: 'saw', lane: 1, radius: 24 },
  { beat: 64, type: 'platform', lane: 1, width: 140, amp: 45 },
];

export function buildLevel(totalBeats) {
  const patternLen = LEVEL_PATTERN.length;
  const events = [];
  let cycleBeat = 0;

  while (cycleBeat < totalBeats) {
    for (const item of LEVEL_PATTERN) {
      const beat = cycleBeat + item.beat;
      if (beat > totalBeats) break;
      events.push({ ...item, beat });
    }
    cycleBeat += patternLen * 2;
  }

  return events;
}
