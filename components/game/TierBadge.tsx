import { rarityTier } from "./rarity";

export function TierBadge({ depth }: { depth: number }) {
  const tier = rarityTier(depth);
  return (
    <span
      className="inline-flex items-center gap-2 border px-2 py-0.5 font-mono text-xs font-bold uppercase tracking-wider"
      style={{ borderColor: tier.color, color: tier.color }}
    >
      {tier.short} <span className="tabular-nums">{depth}</span>
    </span>
  );
}
