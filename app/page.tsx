import { Suspense } from "react";
import { connection } from "next/server";
import { HomeScreen } from "@/components/home/HomeScreen";
import { TodayChip, TodayChipSkeleton } from "@/components/home/TodayChip";
import { getDailyPrompts } from "@/lib/game/prompts";
import { utcDateKey } from "@/lib/game/rules";

async function Today() {
  // Today's category depends on the request date; the rest of the page prerenders.
  await connection();
  const dateKey = utcDateKey(new Date());
  return <TodayChip dateKey={dateKey} prompts={await getDailyPrompts(dateKey)} />;
}

export default function Home() {
  return (
    <HomeScreen
      today={
        <Suspense fallback={<TodayChipSkeleton />}>
          <Today />
        </Suspense>
      }
    />
  );
}
