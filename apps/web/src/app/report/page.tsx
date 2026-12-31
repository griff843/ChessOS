import Link from "next/link";
import { ClipboardList } from "lucide-react";
import type { FocusKey, WeekStats } from "@chess-os/training";
import { PageHeader } from "@/components/layout/page-header";
import { NoGames } from "@/components/practice/no-games";
import { MetricCard } from "@/components/ui/metric-card";
import { SectionCard } from "@/components/ui/section-card";
import { loadReportCard } from "@/lib/practice-server";

export const dynamic = "force-dynamic";

const WEEKS_SHOWN = 8;

const FOCUS_LINK: Record<FocusKey, { href: string; label: string }> = {
  safety: { href: "/safety", label: "Start a safety check" },
  slow_down: { href: "/safety", label: "Start a safety check" },
  win_it: { href: "/win-it", label: "Play a winning position" },
  keep_going: { href: "/safety", label: "Start a safety check" },
};

const formatWeek = (weekStart: string) =>
  new Date(`${weekStart}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const perGame = (value: number | null) => (value === null ? "--" : value.toFixed(1));
const time = (seconds: number | null) => (seconds === null ? "--" : `${Math.round(seconds)}s`);
const outOf = (part: number, whole: number) => (whole === 0 ? "--" : `${part} of ${whole}`);

function record(week: WeekStats): string {
  const parts = [`${week.won} won`, `${week.lost} lost`];
  if (week.drawn) parts.push(`${week.drawn} drawn`);
  return parts.join(", ");
}

export default async function ReportPage() {
  const { week, previous, weeks, isCurrentWeek, smallSample, focus } = await loadReportCard();

  if (!week || !focus) {
    return (
      <>
        <PageHeader title="Report card" subtitle="How your real games are going, week by week" />
        <NoGames
          icon={<ClipboardList className="h-10 w-10" />}
          title="No games to report on yet"
          description="Your report card fills in once your games are analyzed."
        />
      </>
    );
  }

  const before = (value: string) => (previous && value !== "--" ? `${value} the week of ${formatWeek(previous.weekStart)}` : undefined);
  const link = FOCUS_LINK[focus.key];

  return (
    <>
      <PageHeader
        title="Report card"
        subtitle={`${isCurrentWeek ? "This week so far" : `Week of ${formatWeek(week.weekStart)}`}: ${week.games} game${week.games === 1 ? "" : "s"}, ${record(week)}`}
      />

      <section className="mb-6 rounded-xl border border-accent/30 bg-surface p-6" aria-labelledby="focus-heading">
        <p className="text-sm text-text-secondary">Focus for the next week</p>
        <h2 id="focus-heading" className="mt-1 text-xl font-semibold text-text-primary">{focus.title}</h2>
        <div className="mt-3 max-w-2xl space-y-2 text-sm text-text-secondary">
          <p>{focus.why}</p>
          <p>{focus.plan}</p>
          <p className="font-medium text-text-primary">Goal: {focus.goal}</p>
        </div>
        <Link
          href={link.href}
          className="mt-5 inline-flex rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent/90"
        >
          {link.label}
        </Link>
      </section>

      {smallSample && (
        <p className="mb-4 text-sm text-warning">
          Only {week.games} game{week.games === 1 ? "" : "s"} this week, so these numbers can swing a lot. The focus uses your last 20 games instead.
        </p>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <MetricCard label="Pieces left hanging per game" value={perGame(week.hungPerGame)} subtitle={before(perGame(previous?.hungPerGame ?? null))} />
        <MetricCard label="Time on moves that went wrong" value={time(week.costlySeconds)} subtitle={before(time(previous?.costlySeconds ?? null))} />
        <MetricCard
          label="Winning games won"
          value={outOf(week.winningGamesWon, week.winningGames)}
          subtitle={before(outOf(previous?.winningGamesWon ?? 0, previous?.winningGames ?? 0))}
        />
      </div>

      <SectionCard title="Week by week" noPadding>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-xs text-text-muted">
              <tr>
                {["Week of", "Games", "Hanging per game", "Time on mistakes", "Winning games won", "Safety checks passed", "Win it from here"].map((label) => (
                  <th key={label} scope="col" className="px-5 py-3 font-medium">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums text-text-secondary">
              {weeks.slice(0, WEEKS_SHOWN).map((entry) => (
                <tr key={entry.weekStart} className="border-t border-border-subtle">
                  <th scope="row" className="px-5 py-3 font-medium text-text-primary">{formatWeek(entry.weekStart)}</th>
                  <td className="px-5 py-3">{entry.games}</td>
                  <td className="px-5 py-3">{perGame(entry.hungPerGame)}</td>
                  <td className="px-5 py-3">{time(entry.costlySeconds)}</td>
                  <td className="px-5 py-3">{outOf(entry.winningGamesWon, entry.winningGames)}</td>
                  <td className="px-5 py-3">{outOf(entry.safetyPassed, entry.safetyPositions)}</td>
                  <td className="px-5 py-3">{outOf(entry.winItWon, entry.winItTried)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
      <p className="mt-3 max-w-2xl text-xs text-text-secondary">
        A hanging piece is one you left where it could be won, in a move that clearly hurt your chances. Losing only a pawn isn&apos;t counted.
        A winning game is one where you were at least three pawns ahead for two moves in a row.
      </p>
    </>
  );
}
