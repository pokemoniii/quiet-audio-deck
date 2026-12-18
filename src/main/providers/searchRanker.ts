import type { Track } from '../../shared/types';

const HIGH_PENALTY_TERMS = [
  'cover',
  'кавер',
  'karaoke',
  'караоке',
  'nightcore',
  'slowed',
  'sped up',
  'speed up',
  'type beat',
  'tribute',
  'piano cover',
  'guitar cover',
  'acoustic cover',
  'parody',
  'пародия',
];

const MEDIUM_PENALTY_TERMS = [
  'remix',
  'ремикс',
  'reverb',
  'instrumental',
  'минус',
  '8d',
  'bass boosted',
  'mashup',
  'bootleg',
  'flip',
  'ремейк',
];

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasTerm(text: string, term: string): boolean {
  const re = new RegExp(`(^|\\s)${escapeRegex(term)}(\\s|$)`, 'i');
  return re.test(text);
}

export function scoreTrack(track: Track, rawQuery: string): number {
  const qNorm = normalizeText(rawQuery);
  const qTokens = qNorm.split(' ').filter((t) => t.length >= 2);
  const artistNorm = normalizeText(track.artist);
  const titleNorm = normalizeText(track.title);
  const combined = `${artistNorm} ${titleNorm}`.trim();

  let score = 0;

  // 1. Artist & title relevance
  if (qNorm) {
    if (artistNorm === qNorm) score += 120;
    else if (artistNorm.startsWith(qNorm) || qNorm.includes(artistNorm)) score += 75;

    if (titleNorm === qNorm) score += 100;
    else if (titleNorm.startsWith(qNorm)) score += 40;

    if (qTokens.length > 0) {
      const allInArtist = qTokens.every((t) => artistNorm.includes(t));
      const allInCombined = qTokens.every((t) => combined.includes(t));
      if (allInArtist) score += 60;
      else if (allInCombined) score += 45;

      for (const tok of qTokens) {
        if (artistNorm.includes(tok)) score += 12;
        if (titleNorm.includes(tok)) score += 12;
      }
    }
  }

  // 2. Penalize covers, slowed/reverb, nightcore, karaoke, remixes unless explicitly requested
  for (const term of HIGH_PENALTY_TERMS) {
    if (hasTerm(combined, term) && !hasTerm(qNorm, term)) {
      score -= 95;
    }
  }
  for (const term of MEDIUM_PENALTY_TERMS) {
    if (hasTerm(combined, term) && !hasTerm(qNorm, term)) {
      score -= 55;
    }
  }

  // 3. Authenticity & popularity signals
  if (track.isVerified) score += 40;
  if (track.playCount && track.playCount > 0) {
    score += Math.min(70, Math.log10(track.playCount + 1) * 11);
  }

  // 4. Demote 30-second previews / snippets
  if (track.duration > 0 && track.duration <= 35) {
    score -= 120;
  }

  return score;
}

export function rankSearchResults(tracks: Track[], query: string): Track[] {
  const scored = tracks.map((track, idx) => ({
    track,
    idx,
    score: scoreTrack(track, query),
  }));

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.idx - b.idx;
  });

  // Deduplicate by normalized (artist, title), keeping highest-scored item
  const seen = new Set<string>();
  const result: Track[] = [];
  for (const item of scored) {
    const key = `${normalizeText(item.track.artist)}::${normalizeText(item.track.title)}`;
    if (key !== '::' && seen.has(key)) continue;
    seen.add(key);
    result.push(item.track);
  }

  return result;
}
