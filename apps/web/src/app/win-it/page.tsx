import { Trophy } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { NoGames } from "@/components/practice/no-games";
import { WinItPractice } from "@/components/practice/win-it-practice";
import { loadWinItList } from "@/lib/practice-server";

export const dynamic = "force-dynamic";

export default async function WinItPage() {
  const positions = await loadWinItList();
  return (
    <>
      <PageHeader title="Win it from here" subtitle="You were winning these games. Play them to checkmate against Stockfish, set to about 1300 strength." />
      {positions.length > 0 ? (
        <WinItPractice positions={positions} />
      ) : (
        <NoGames
          icon={<Trophy className="h-10 w-10" />}
          title="No winning positions yet"
          description="Games where you were at least three pawns ahead for two moves show up here once they're analyzed."
        />
      )}
    </>
  );
}
