/** Settle-up in integer minor units (paise). Never use floats. */

export type Net = { memberId: string; name: string; netPaise: number };

export type Transfer = {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  paise: number;
};

export function toPaise(amount: string | number): number {
  const n = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function fromPaise(paise: number): string {
  return (paise / 100).toFixed(2);
}

export function settleUp(nets: Net[]): Transfer[] {
  const debtors = nets
    .filter((n) => n.netPaise < 0)
    .map((n) => ({ ...n, netPaise: -n.netPaise }))
    .sort((a, b) => b.netPaise - a.netPaise);
  const creditors = nets
    .filter((n) => n.netPaise > 0)
    .map((n) => ({ ...n }))
    .sort((a, b) => b.netPaise - a.netPaise);

  const transfers: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].netPaise, creditors[j].netPaise);
    if (pay > 0) {
      transfers.push({
        fromId: debtors[i].memberId,
        fromName: debtors[i].name,
        toId: creditors[j].memberId,
        toName: creditors[j].name,
        paise: pay,
      });
    }
    debtors[i].netPaise -= pay;
    creditors[j].netPaise -= pay;
    if (debtors[i].netPaise === 0) i += 1;
    if (creditors[j].netPaise === 0) j += 1;
  }
  return transfers;
}
