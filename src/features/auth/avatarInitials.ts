const graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function avatarInitials(nickname?: string | null): string {
  const name = nickname?.trim() || '成员';
  const words = name.split(/[\s-]+/u).filter(Boolean);
  if (words.length > 1 && words.every((word) => /^[A-Za-z]+$/u.test(word))) {
    return words
      .slice(0, 2)
      .map((word) => word.charAt(0).toUpperCase())
      .join('');
  }

  const characters = name.replace(/\s+/gu, '').toUpperCase();
  return Array.from(graphemeSegmenter.segment(characters), ({ segment }) => segment)
    .slice(0, 2)
    .join('');
}
