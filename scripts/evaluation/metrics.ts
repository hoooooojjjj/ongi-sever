/** Unicode-code-point edit distance. No spelling correction or semantic matching. */
export type Edits = {
  distance: number;
  substitutions: number;
  insertions: number;
  deletions: number;
  referenceLength: number;
  rate: number | null;
};
export function normalize(text: string, compact = false): string {
  const nfc = text.normalize("NFC");
  return compact ? nfc.replace(/\s/gu, "") : nfc.replace(/\s+/gu, " ").trim();
}
export function align(reference: string[], prediction: string[]) {
  const n = reference.length,
    m = prediction.length;
  if ((n + 1) * (m + 1) > 30_000_000)
    throw new Error("EVAL_ALIGNMENT_TOO_LARGE");
  const directions = new Uint8Array((n + 1) * (m + 1));
  let prev = Uint32Array.from({ length: m + 1 }, (_, i) => i),
    next = new Uint32Array(m + 1);
  for (let j = 1; j <= m; j++) directions[j] = 2;
  for (let i = 1; i <= n; i++) {
    next[0] = i;
    directions[i * (m + 1)] = 1;
    for (let j = 1; j <= m; j++) {
      const sub =
          prev[j - 1] + (reference[i - 1] === prediction[j - 1] ? 0 : 1),
        del = prev[j] + 1,
        ins = next[j - 1] + 1;
      const best = Math.min(sub, del, ins);
      next[j] = best;
      directions[i * (m + 1) + j] = best === sub ? 0 : best === del ? 1 : 2;
    }
    [prev, next] = [next, prev];
  }
  let i = n,
    j = m,
    substitutions = 0,
    insertions = 0,
    deletions = 0;
  const matched = new Uint8Array(n);
  while (i || j) {
    const d = directions[i * (m + 1) + j];
    if (d === 0) {
      i--;
      j--;
      if (reference[i] === prediction[j]) matched[i] = 1;
      else substitutions++;
    } else if (d === 1) {
      deletions++;
      i--;
    } else {
      insertions++;
      j--;
    }
  }
  const distance = prev[m];
  return {
    edits: {
      distance,
      substitutions,
      insertions,
      deletions,
      referenceLength: n,
      rate: n ? distance / n : null,
    } as Edits,
    matched,
  };
}
export function measure(reference: string, prediction: string) {
  const a = normalize(reference),
    b = normalize(prediction);
  const compact = align(
    Array.from(normalize(reference, true)),
    Array.from(normalize(prediction, true)),
  );
  return {
    cer: align(Array.from(a), Array.from(b)).edits,
    cerNoWhitespace: compact.edits,
    wer: align(a ? a.split(" ") : [], b ? b.split(" ") : []).edits,
    exactMatch: a === b,
    emptyOutput: !b,
  };
}
export function correctionEffects(
  reference: string,
  raw: string,
  corrected: string,
) {
  const truth = Array.from(normalize(reference, true));
  const before = align(truth, Array.from(normalize(raw, true))),
    after = align(truth, Array.from(normalize(corrected, true)));
  let repairedReferenceCharacters = 0,
    regressedReferenceCharacters = 0;
  for (let i = 0; i < truth.length; i++) {
    if (!before.matched[i] && after.matched[i]) repairedReferenceCharacters++;
    if (before.matched[i] && !after.matched[i]) regressedReferenceCharacters++;
  }
  return {
    repairedReferenceCharacters,
    regressedReferenceCharacters,
    insertionChange: after.edits.insertions - before.edits.insertions,
    note: "Deterministic minimum-edit alignment; repeated characters can have ambiguous alignment. Review important changes manually.",
  };
}
export const mean = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
export function summary(rows: ReturnType<typeof measure>[]) {
  const keys = ["cer", "cerNoWhitespace", "wer"] as const;
  return Object.fromEntries(
    keys.map((k) => {
      const distances = rows.reduce((n, r) => n + r[k].distance, 0),
        lengths = rows.reduce((n, r) => n + r[k].referenceLength, 0);
      return [
        k,
        {
          macro: mean(
            rows.flatMap((r) => (r[k].rate === null ? [] : [r[k].rate!])),
          ),
          micro: lengths ? distances / lengths : null,
          totalEditDistance: distances,
          totalReferenceLength: lengths,
        },
      ];
    }),
  );
}
