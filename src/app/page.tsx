import Link from "next/link";
import { LEAGUE_LIST } from "@/lib/domain/leagues";
import { paths } from "@/lib/domain/routes";
import type {
  Club,
  League,
  Match,
  MatchStatus,
  NewsItem,
  PlayerRecord,
  Standing,
} from "@/lib/domain/types";

// Placeholder that exercises every domain type until the real pages land.
const STATUS_LABELS: Record<MatchStatus, string> = {
  SCHEDULED: "Chưa đá",
  TIMED: "Có giờ đá",
  IN_PLAY: "Đang diễn ra",
  PAUSED: "Nghỉ giải lao",
  FINISHED: "Đã kết thúc",
  POSTPONED: "Hoãn",
  SUSPENDED: "Tạm dừng",
  CANCELLED: "Hủy",
  AWARDED: "Trắng lợi ích",
  TBD: "Chưa xác định",
  WINNER: "Có đội thắng",
  UNKNOWN: "Không rõ",
};

const sampleClub: Club = { id: 57, name: "Arsenal FC", shortName: "Arsenal", tla: "ARS", crestUrl: null };
const sampleMatch: Match = {
  id: 1,
  league: "PL",
  seasonStartYear: 2026,
  matchday: 1,
  utcDate: "2026-12-06T14:00:00Z",
  status: "IN_PLAY",
  home: sampleClub,
  away: sampleClub,
  score: { home: 1, away: 0 },
  halfTimeScore: { home: null, away: null },
  winner: null,
};
const sampleStanding: Standing = {
  position: 1,
  club: sampleClub,
  played: 1,
  won: 1,
  drawn: 0,
  lost: 0,
  goalsFor: 1,
  goalsAgainst: 0,
  goalDifference: 1,
  points: 3,
  form: ["W"],
  cleanSheets: 1,
};
const samplePlayer: PlayerRecord = {
  id: 1,
  name: "Cầu thủ mẫu",
  nationality: null,
  dateOfBirth: null,
  section: "Offence",
  club: sampleClub,
  goals: 1,
  assists: 0,
  penalties: 0,
  appearances: 1,
};
const sampleNews: NewsItem = {
  id: "sample",
  title: "Tin mẫu",
  link: "https://example.com",
  publishedAt: null,
  source: { id: "example", name: "Example" },
  summary: null,
  category: "news",
  clubIds: [sampleClub.id],
};
const sampleLeague: League = {
  code: "PL",
  slug: "premier-league",
  name: "Premier League",
  nameVi: "Ngoại hạng Anh",
  emblemUrl: null,
  seasonStartYear: 2026,
  currentMatchday: 14,
};

export default function Home() {
  void sampleStanding;
  void samplePlayer;
  void sampleNews;
  void sampleLeague;
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10">
      <h1 className="text-2xl font-semibold">Trận Cầu Tâm Điểm</h1>
      <p className="text-muted">Trang đang được xây dựng.</p>
      <ul className="flex flex-col gap-2">
        {LEAGUE_LIST.map((league) => (
          <li key={league.code}>
            <Link className="text-accent underline" href={paths.schedule(league.code)}>
              {league.nameVi}
            </Link>
          </li>
        ))}
      </ul>
      <p className="tnum">
        {sampleMatch.home.shortName} – {sampleMatch.away.shortName}: {STATUS_LABELS[sampleMatch.status]}
      </p>
    </main>
  );
}
