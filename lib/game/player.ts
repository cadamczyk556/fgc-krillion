// Anonymous player identity: a random UUID in an httpOnly cookie.
// Used only to count each player once toward an answer's rarity.
import "server-only";
import { cookies } from "next/headers";

const COOKIE = "fgc_pid";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reads the player id cookie, minting one if absent. Call from a Server Action or Route Handler. */
export async function getPlayerId(): Promise<string> {
  const store = await cookies();
  const existing = store.get(COOKIE)?.value;
  if (existing && UUID_RE.test(existing)) return existing;

  const id = crypto.randomUUID();
  store.set({
    name: COOKIE,
    value: id,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 400, // ~400 days, the browser maximum
  });
  return id;
}
