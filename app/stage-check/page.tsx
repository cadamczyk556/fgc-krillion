import { notFound } from "next/navigation";
import { StageCheck } from "@/components/stage/StageCheck";

// Dev-only helper: trigger every fight scene for every matchup without playing the game.
export default function StageCheckPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <StageCheck />;
}
