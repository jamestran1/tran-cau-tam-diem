"use client";

import { useEffect } from "react";

/** Last line of defence against a blank screen: catches unexpected rendering errors. */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section role="alert" className="mx-auto flex w-full max-w-lg flex-col items-center gap-4 py-16 text-center">
      <h1 className="text-xl font-semibold">Đã có lỗi xảy ra</h1>
      <p className="text-muted">Trang không hiển thị được. Bạn có thể thử tải lại.</p>
      <button
        type="button"
        onClick={reset}
        className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground"
      >
        Thử lại
      </button>
    </section>
  );
}
