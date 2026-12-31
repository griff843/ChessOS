import { ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { NoGames } from "@/components/practice/no-games";
import { SafetyTrainer } from "@/components/practice/safety-trainer";
import { loadSafetyRound } from "@/lib/practice-server";

export const dynamic = "force-dynamic";

export default async function SafetyPage() {
  const round = await loadSafetyRound();
  return (
    <>
      <PageHeader title="Safety check" subtitle="Spot the danger first, then move. These positions come from your own games." />
      {round.length > 0 ? (
        <SafetyTrainer initial={round} />
      ) : (
        <NoGames
          icon={<ShieldCheck className="h-10 w-10" />}
          title="No positions yet"
          description="This trainer uses positions from your analyzed games. Get your games first."
        />
      )}
    </>
  );
}
