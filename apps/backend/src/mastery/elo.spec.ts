import {
  INITIAL_RATING,
  expectedScore,
  questionRating,
  ratingToLevel,
  recommendedDifficultyRange,
  updateRating,
} from './elo';

describe('Elo mastery baseline', () => {
  it('rewards correct answers and lowers the score for wrong answers', () => {
    expect(updateRating(1200, 0.5, true)).toBeGreaterThan(1200);
    expect(updateRating(1200, 0.5, false)).toBeLessThan(1200);
  });

  it('rewards harder correct answers more and predicts success from mastery', () => {
    expect(updateRating(1200, 0.9, true)).toBeGreaterThan(updateRating(1200, 0.1, true));
    expect(expectedScore(1600, 0.5)).toBeGreaterThan(expectedScore(1000, 0.5));
  });

  it('retains the established level boundaries', () => {
    expect([999, 1000, 1300, 1600].map(ratingToLevel)).toEqual(['Yếu', 'Trung bình', 'Khá', 'Tốt']);
  });

  it('updates consistently across repeated correct, wrong and mixed attempts', () => {
    let rating = INITIAL_RATING;
    const gains: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      const next = updateRating(rating, 0.5, true);
      gains.push(next - rating);
      expect(next).toBeGreaterThan(rating);
      rating = next;
    }
    // Marginal gain shrinks as student rating rises above question rating.
    expect(gains[4]).toBeLessThan(gains[0]);

    const beforeWrongStreak = rating;
    for (let i = 0; i < 3; i += 1) {
      const next = updateRating(rating, 0.25, false);
      expect(next).toBeLessThan(rating);
      rating = next;
    }
    expect(rating).toBeLessThan(beforeWrongStreak);
  });

  it('clamps out-of-range and non-finite difficulty inputs safely', () => {
    expect(questionRating(-0.5)).toBe(800);
    expect(questionRating(1.5)).toBe(2000);
    expect(questionRating(Number.NaN)).toBe(1400);
    expect(questionRating(Number.POSITIVE_INFINITY)).toBe(1400);
    expect(Number.isFinite(updateRating(1200, Number.NaN, true))).toBe(true);
  });

  it('maps mastery score to an adaptive difficulty range', () => {
    expect(recommendedDifficultyRange(950)).toEqual({ difficultyMin: 0, difficultyMax: 0.5 });
    expect(recommendedDifficultyRange(1200)).toEqual({ difficultyMin: 0.25, difficultyMax: 0.75 });
    expect(recommendedDifficultyRange(1450)).toEqual({ difficultyMin: 0.5, difficultyMax: 1 });
    expect(recommendedDifficultyRange(1750)).toEqual({ difficultyMin: 0.75, difficultyMax: 1 });
    expect(recommendedDifficultyRange(Number.NaN)).toEqual({ difficultyMin: 0, difficultyMax: 0.5 });
  });
});
