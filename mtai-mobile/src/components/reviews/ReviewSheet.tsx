import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import BottomSheet from '../BottomSheet';
import Button from '../Button';
import api from '../../api/client';
import { COLORS, FONTS, RADIUS, SPACING } from '../../constants/theme';
import { RATING_WORDS, tagsForRating } from '../../constants/reviewTags';
import { StarInput } from './Stars';

interface Props {
  visible: boolean;
  onClose: () => void;
  productId: number;
  productName: string;
  /** The customer's earlier rating, to change it. */
  initial?: { rating: number; tags?: string[] | null } | null;
  onSaved: () => void;
}

/** Rate a product: stars (required) and tap-only feedback (optional). */
export default function ReviewSheet({ visible, onClose, productId, productName, initial, onSaved }: Props) {
  const [rating, setRating] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setRating(initial?.rating ?? 0);
    setTags(initial?.tags ?? []);
    setError(null);
  }, [visible, initial]);

  const options = rating ? tagsForRating(rating) : [];

  const pickRating = (n: number) => {
    setRating(n);
    // Drop feedback that no longer fits the new star level.
    const allowed = new Set(tagsForRating(n).map((t) => t.key));
    setTags((prev) => prev.filter((k) => allowed.has(k)));
  };

  const toggle = (key: string) =>
    setTags((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : prev.length >= 6 ? prev : [...prev, key]));

  const save = async () => {
    if (!rating || saving) return;
    setSaving(true);
    setError(null);
    try {
      await api.post(`/products/${productId}/reviews`, { rating, tags });
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not save your rating. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={initial ? 'Change your rating' : 'Rate this product'}
      subtitle={productName}
      testID="review-sheet"
      footer={
        <Button
          title={rating ? 'Submit rating' : 'Tap a star to rate'}
          size="md"
          disabled={!rating}
          loading={saving}
          onPress={save}
          style={{ flex: 1 }}
          testID="review-submit"
        />
      }
    >
      <View style={styles.body}>
      <View style={styles.starsBlock}>
        <StarInput value={rating} onChange={pickRating} testID="review-star" />
        <Text style={[styles.word, !rating && styles.wordMuted]}>{rating ? RATING_WORDS[rating] : 'How was it?'}</Text>
      </View>

      {rating ? (
        <View>
          <Text style={styles.label}>
            What stood out? <Text style={styles.optional}>(optional)</Text>
          </Text>
          <View style={styles.chips}>
            {options.map((t) => {
              const on = tags.includes(t.key);
              return (
                <TouchableOpacity
                  key={t.key}
                  onPress={() => toggle(t.key)}
                  activeOpacity={0.8}
                  style={[styles.chip, on && (t.good ? styles.chipGood : styles.chipBad)]}
                  testID={`review-tag-${t.key}`}
                >
                  {on ? (
                    <MaterialIcons name="check" size={14} color={t.good ? COLORS.primaryDark : COLORS.red[700]} />
                  ) : null}
                  <Text style={[styles.chipText, on && { color: t.good ? COLORS.primaryDark : COLORS.red[700] }]}>{t.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.lg },
  starsBlock: { alignItems: 'center', paddingVertical: SPACING.md, gap: SPACING.sm },
  word: { fontFamily: FONTS.semibold, fontSize: FONTS.size.lg, color: COLORS.text },
  wordMuted: { color: COLORS.textMuted, fontFamily: FONTS.medium },
  label: { fontFamily: FONTS.semibold, fontSize: FONTS.size.md, color: COLORS.text, marginBottom: SPACING.sm },
  optional: { fontFamily: FONTS.regular, color: COLORS.textMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },
  chipGood: { borderColor: COLORS.teal[300], backgroundColor: COLORS.teal[50] },
  chipBad: { borderColor: COLORS.red[300], backgroundColor: COLORS.red[50] },
  chipText: { fontFamily: FONTS.medium, fontSize: FONTS.size.sm, color: COLORS.gray[700] },
  error: { fontFamily: FONTS.regular, fontSize: FONTS.size.sm, color: COLORS.error, marginTop: SPACING.md },
});
