import { describe, it, expect } from 'vitest';
import { TUNES } from '../src/comune/tunes.js';
import { sfx, toggleMute } from '../src/comune/audio.js';

describe('audio', () => {
  it('ogni musica ha 8 battute da 8 note', () => {
    for (const t of Object.values(TUNES)) {
      expect(t.chords).toHaveLength(8);
      expect(t.melody).toHaveLength(8);
      for (const bar of t.melody) expect(bar).toHaveLength(8);
    }
  });
  it('gli effetti non danno errori se l’audio non c’è, e si può spegnere', () => {
    for (const play of Object.values(sfx)) expect(play).not.toThrow();
    expect(toggleMute()).toBe(true);
    expect(toggleMute()).toBe(false);
  });
});
