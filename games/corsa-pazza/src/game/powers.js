export const POWERS = {
  turbo: { label: 'TURBO', seconds: 3 },
  super: { label: 'SUPER TURBO', seconds: 5 },
  scudo: { label: 'SCUDO', seconds: 6 },
  banana: { label: 'BANANA', seconds: 0 },
};
export const ITEM_COOLDOWN = 8;
export const FAR_BEHIND = 16;
export const MAX_ASSIST = 0.14;

/** Scia di rimonta: chi è molto indietro corre un po' più veloce (fino al 14%). */
export const assist = (myZ, others) =>
  others.length ? Math.max(0, Math.min(MAX_ASSIST, (Math.max(...others) - myZ - 8) / 100)) : 0;

/**
 * Chi è indietro riceve poteri più forti.
 * others: posizioni z degli avversari (senza i compagni di squadra).
 */
export function choosePower(myZ, others, random = Math.random) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  if (!others.length) return pick(['turbo', 'scudo']);
  const lead = Math.max(...others) - myZ;
  if (lead > FAR_BEHIND) return pick(['super', 'super', 'super', 'scudo']);
  if (others.every((z) => z < myZ)) return pick(['banana', 'banana', 'scudo']);
  return pick(['turbo', 'scudo', 'banana']);
}
