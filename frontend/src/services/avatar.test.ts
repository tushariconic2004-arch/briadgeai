import { describe, expect, it } from 'vitest';
import { IDLE_POSE, sampleGlossTimeline, summarizeAslPlan } from './avatar';
import type { AslGlossToken } from '../types/signai';

describe('sampleGlossTimeline', () => {
  const glosses: AslGlossToken[] = [
    { id: 'HELLO', label: 'HELLO', kind: 'sign', durationMs: 900 },
    { id: 'FS:ALEX', label: 'FS:ALEX', kind: 'fingerspell', durationMs: 1200 },
    { id: 'THANK_YOU', label: 'THANK-YOU', kind: 'sign', durationMs: 1000 },
  ];

  it('returns idle and finished when glosses are empty', () => {
    const sample = sampleGlossTimeline([], 0);
    expect(sample.finished).toBe(true);
    expect(sample.pose).toEqual(IDLE_POSE);
  });

  it('tracks active token index and fingerspelling letter sublabel across timeline', () => {
    const first = sampleGlossTimeline(glosses, 350);
    expect(first.activeIndex).toBe(0);
    expect(first.activeToken?.id).toBe('HELLO');
    expect(first.finished).toBe(false);

    const fsSample = sampleGlossTimeline(glosses, 1300);
    expect(fsSample.activeIndex).toBe(1);
    expect(fsSample.activeToken?.kind).toBe('fingerspell');
    expect(fsSample.activeSubLabel).toMatch(/^FS:ALEX \([ALEX]\)$/);

    const third = sampleGlossTimeline(glosses, 2400);
    expect(third.activeIndex).toBe(2);
    expect(third.activeToken?.id).toBe('THANK_YOU');

    const done = sampleGlossTimeline(glosses, 3300);
    expect(done.finished).toBe(true);
    expect(done.pose).toEqual(IDLE_POSE);
  });
});

describe('summarizeAslPlan', () => {
  it('explains unavailable sign output honestly', () => {
    expect(
      summarizeAslPlan({ coverage: 'none', note: 'Text only fallback', glosses: [] }),
    ).toBe('Text only fallback');
  });
});
