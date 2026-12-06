"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

interface RetryButtonProps {
  label?: string;
}

/**
 * Asks the server to render the current route again. The provider cache
 * retries an expired entry on the next request, so this picks up recovered
 * data.
 */
export function RetryButton({ label = "Thử lại" }: RetryButtonProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      onClick={() => {
        startTransition(() => {
          router.refresh();
        });
      }}
      disabled={pending}
      className="inline-flex items-center gap-2 rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-accent-foreground transition-opacity disabled:opacity-60"
    >
      {pending ? "Đang tải…" : label}
    </button>
  );
}
