import { connection } from "next/server";
import { availableLeagueCodes } from "@/lib/server/football-data";
import { LeagueSwitch } from "./LeagueSwitchView";

/**
 * The competition switch, fed with the leagues the data plan can read. The
 * provider is only asked once a visitor is waiting, so this streams in behind
 * the static shell's full-list fallback.
 */
export async function LeagueSwitchBar() {
  await connection();
  const available = await availableLeagueCodes();
  return <LeagueSwitch available={available} />;
}
