/** Lets a long name break between syllables instead of anywhere. */
export const withSoftBreaks = (name: string): string =>
  name.replaceAll(
    /(?<=[a-z]{2}[aeiou]|[A-Z][a-z]*[aeiou][^aeiou\W])(?=[^aeiou\W][aeiou][a-z])/gu,
    "\u00AD"
  );
