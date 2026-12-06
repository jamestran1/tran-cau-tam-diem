import Link from "next/link";
import { paths } from "@/lib/domain/routes";

export default function NotFound() {
  return (
    <section className="mx-auto flex w-full max-w-lg flex-col items-center gap-4 py-16 text-center">
      <p className="tnum text-5xl font-bold text-accent">404</p>
      <h1 className="text-xl font-semibold">Không tìm thấy trang này</h1>
      <p className="text-muted">Trang hoặc địa chỉ bạn mở không tồn tại, hoặc đã bị di chuyển.</p>
      <Link href={paths.schedule("PL")} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground">
        Về trang lịch trận
      </Link>
    </section>
  );
}
