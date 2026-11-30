import { Suspense } from "react";
import { connection } from "next/server";
import { Game, GameSkeleton } from "@/components/game/Game";
import { getDailyPrompt } from "@/lib/game/prompts";
import { utcDateKey } from "@/lib/game/rules";

async function DailyGame() {
  // Today's prompt depends on the request date, so opt out of prerendering.
  await connection();
  const dateKey = utcDateKey(new Date());
  return <Game dateKey={dateKey} prompt={getDailyPrompt(dateKey)} />;
}

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-12 sm:py-20">
      <Suspense fallback={<GameSkeleton />}>
        <DailyGame />
      </Suspense>
    </main>
  );
}
