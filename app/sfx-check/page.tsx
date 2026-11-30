import { notFound } from "next/navigation";
import { ClipRow } from "@/components/sfx/ClipRow";
import { ANNOUNCERS, EXTRA_LINES, IMPACT_LINES } from "@/lib/announcers";
import { CUES } from "@/lib/sfx";
import { getSfxManifest } from "@/lib/sfx-manifest";

// Dev-only helper: shows which clips in public/sfx/ were detected and lets you play them.
export default function SfxCheckPage() {
  if (process.env.NODE_ENV === "production") notFound();

  const manifest = getSfxManifest();
  const groups = [
    ...ANNOUNCERS.map((a) => ({
      title: `${a.tribute} announcer`,
      rows: a.cards.map((l) => ({ id: l.id, label: l.text })),
    })),
    {
      title: "Big-hit callouts",
      rows: Object.values(IMPACT_LINES).map((l) => ({ id: l.id, label: l.text })),
    },
    { title: "Easter eggs", rows: EXTRA_LINES.map((l) => ({ id: l.id, label: l.text })) },
    {
      title: "Sound cues (optional: synthesized if missing)",
      rows: CUES.map((c) => ({ id: c, label: c })),
    },
  ];
  const expected = new Set(groups.flatMap((g) => g.rows.map((r) => r.id)));
  const unknown = Object.keys(manifest).filter((id) => !expected.has(id));
  const found = [...expected].filter((id) => id in manifest).length;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-12">
      <header className="flex flex-col gap-2">
        <p className="font-mono text-xs font-bold uppercase tracking-[0.3em] text-accent">Dev only</p>
        <h1 className="font-display text-4xl font-bold uppercase italic">Sound check</h1>
        <p className="text-muted">
          Drop clips into <code className="font-mono text-fg">public/sfx/</code> named after the ids below (mp3, ogg, wav,
          m4a or webm), then reload. {found} / {expected.size} found.
        </p>
      </header>

      {groups.map((g) => (
        <section key={g.title} className="border border-line bg-ink-900/80">
          <h2 className="border-b border-line px-4 py-2.5 font-mono text-xs font-bold uppercase tracking-[0.3em] text-muted">
            {g.title}
          </h2>
          <ul className="divide-y divide-line">
            {g.rows.map((r) => (
              <ClipRow key={r.id} id={r.id} label={r.label} file={manifest[r.id]} />
            ))}
          </ul>
        </section>
      ))}

      {unknown.length > 0 && (
        <section className="border border-miss/60 bg-ink-900/80 p-4">
          <p className="font-mono text-xs font-bold uppercase tracking-[0.3em] text-miss">Unrecognized files</p>
          <p className="mt-1 text-sm text-muted">These don&apos;t match any id, so they never play (check the spelling):</p>
          <ul className="mt-2 font-mono text-sm text-fg">
            {unknown.map((id) => (
              <li key={id}>{manifest[id]}</li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
