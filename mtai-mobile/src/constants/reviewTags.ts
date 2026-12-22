/** Feedback a customer taps when rating a product. Keys match the API (Review::FEEDBACK_TAGS). */
export type ReviewTag = { key: string; label: string; good: boolean };

export const REVIEW_TAGS: ReviewTag[] = [
  { key: 'good_quality', label: 'Good quality', good: true },
  { key: 'value_for_money', label: 'Value for money', good: true },
  { key: 'as_described', label: 'As described', good: true },
  { key: 'fresh', label: 'Fresh', good: true },
  { key: 'well_packed', label: 'Well packed', good: true },
  { key: 'good_service', label: 'Good service', good: true },
  { key: 'poor_quality', label: 'Poor quality', good: false },
  { key: 'overpriced', label: 'Overpriced', good: false },
  { key: 'not_as_described', label: 'Not as described', good: false },
  { key: 'expired', label: 'Expired / stale', good: false },
  { key: 'damaged', label: 'Damaged', good: false },
  { key: 'poor_service', label: 'Poor service', good: false },
];

export const tagLabel = (key: string) => REVIEW_TAGS.find((t) => t.key === key)?.label ?? key;

/** Praise for 4-5 stars, complaints for 1-2, both for 3. */
export function tagsForRating(rating: number): ReviewTag[] {
  if (rating >= 4) return REVIEW_TAGS.filter((t) => t.good);
  if (rating <= 2) return REVIEW_TAGS.filter((t) => !t.good);
  return REVIEW_TAGS;
}

export const RATING_WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

export const STAR_COLOR = '#F5B301';
