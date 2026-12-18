// Compare excerpts locally. Public responses contain only fixed topic codes.
const topics = {
  income: /income|earnings|आय|उत्पन्न/iu,
  age: /\bage\b|years old|आयु|वय/iu,
  documents: /certificate|documents?|proof|प्रमाण|दस्तावेज|कागदपत्र/iu,
  deadline: /deadline|last date|closing date|अंतिम तिथि|अंतिम तारीख/iu,
  payment: /instalment|installment|amount|₹|राशि|रक्कम/iu,
};
export function changedTopics(before, after) {
  if (!before || !after) return [];
  const sentences = (text) =>
    text
      .toLowerCase()
      .replace(/\s+/g, " ")
      .split(/[।!?]|\.\s/);
  const a = sentences(before),
    b = sentences(after);
  const signature = (lines, pattern) =>
    lines
      .filter((x) => pattern.test(x))
      .sort()
      .join("\n");
  return Object.entries(topics)
    .filter(([, p]) => signature(a, p) !== signature(b, p))
    .map(([k]) => k);
}
