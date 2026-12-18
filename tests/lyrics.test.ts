import { describe, expect, it } from 'vitest';
import { parseLrc } from '../src/main/providers/lyricsProvider';

describe('parseLrc', () => {
  it('parses synced timestamps and sorts chronologically', () => {
    const raw = `
[ti:Test]
[00:15.50]Second line
[00:02.10]First line
[00:30.00][01:05.25]Chorus line
[00:45.00]
`;
    const parsed = parseLrc(raw);
    expect(parsed).toEqual([
      { time: 2.1, text: 'First line' },
      { time: 15.5, text: 'Second line' },
      { time: 30, text: 'Chorus line' },
      { time: 65.25, text: 'Chorus line' },
    ]);
  });
});
