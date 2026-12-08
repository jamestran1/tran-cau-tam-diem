import { EmptyState } from "./DataNotice";
import { LEAGUES } from "@/lib/domain/leagues";
import type { LeagueCode } from "@/lib/domain/types";

/** Shown for a configured competition the provider's API plan does not include. */
export function CompetitionNotAvailable({ league }: { league: LeagueCode }) {
  return (
    <EmptyState title={`Chưa có dữ liệu ${LEAGUES[league].nameVi}`}>
      Gói dữ liệu hiện tại của nhà cung cấp không bao gồm giải đấu này, nên mục này tạm thời bị ẩn. Các giải đấu khác
      vẫn xem được bình thường.
    </EmptyState>
  );
}
