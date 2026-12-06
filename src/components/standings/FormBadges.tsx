import type { FormResult } from "@/lib/domain/types";

const RESULT_STYLE: Readonly<Record<FormResult, string>> = {
  W: "bg-accent text-accent-foreground",
  D: "bg-surface-muted text-foreground",
  L: "bg-live text-accent-foreground",
};

const RESULT_TEXT: Readonly<Record<FormResult, string>> = { W: "T", D: "H", L: "B" };

const RESULT_LABEL_VI: Readonly<Record<FormResult, string>> = { W: "thắng", D: "hòa", L: "thua" };

/** Colours of a result square: a win in the accent colour, a draw neutral, a loss in the live colour. */
export function resultStyle(result: FormResult): string {
  return RESULT_STYLE[result];
}

/** The outcome of a settled match for the club whose goals come first. */
export function outcomeOf(scored: number, conceded: number): FormResult {
  return scored > conceded ? "W" : scored < conceded ? "L" : "D";
}

/** One small square: T for a win, H for a draw, B for a loss. */
export function ResultBadge({ result }: { result: FormResult }) {
  return (
    <span
      aria-hidden="true"
      className={`tnum flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[11px] font-bold ${RESULT_STYLE[result]}`}
    >
      {RESULT_TEXT[result]}
    </span>
  );
}

/** The last few results as a row of squares. Speech reads them as "thắng, hòa, thua". */
export function FormBadges({ form, className = "" }: { form: readonly FormResult[]; className?: string }) {
  if (form.length === 0) {
    return <span className="text-muted">—</span>;
  }
  return (
    <span
      className={`inline-flex gap-1 ${className}`}
      role="img"
      aria-label={`Phong độ: ${form.map((result) => RESULT_LABEL_VI[result]).join(", ")}`}
    >
      {form.map((result, index) => (
        <ResultBadge key={`${result}${index}`} result={result} />
      ))}
    </span>
  );
}
