import { Suspense } from "react";
import { connection } from "next/server";
import { Game, GameSkeleton } from "@/components/game/Game";
import { getDailyPrompts } from "@/lib/game/prompts";
import { utcDateKey } from "@/lib/game/rules";

async function DailyGame() {
  // Today's question set depends on the request date, so opt out of prerendering.
  await connection();
  const dateKey = utcDateKey(new Date());
  return <Game dateKey={dateKey} prompts={await getDailyPrompts(dateKey)} />;
}

export default function PlayPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 pb-16">
      <Suspense fallback={<GameSkeleton />}>
        <DailyGame />
      </Suspense>
    </main>
  );
}
