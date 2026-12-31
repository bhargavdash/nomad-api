import { prisma } from '../db/client.js';
import { Prisma } from '@prisma/client';
import { fromPaise, settleUp, toPaise, type Net } from './settle.js';

async function ownedTrip(userId: string, tripId: string) {
  return prisma.trip.findFirst({ where: { id: tripId, userId } });
}

export async function listMembers(userId: string, tripId: string) {
  if (!(await ownedTrip(userId, tripId))) return null;
  return prisma.tripMember.findMany({
    where: { tripId },
    orderBy: { createdAt: 'asc' },
  });
}

export async function addMember(userId: string, tripId: string, name: string) {
  if (!(await ownedTrip(userId, tripId))) return null;
  return prisma.tripMember.create({ data: { tripId, name } });
}

export async function deleteMember(userId: string, tripId: string, memberId: string) {
  if (!(await ownedTrip(userId, tripId))) return null;
  const member = await prisma.tripMember.findFirst({ where: { id: memberId, tripId } });
  if (!member) return null;

  const [paidCount, splitCount] = await Promise.all([
    prisma.expense.count({ where: { paidById: memberId } }),
    prisma.expenseSplit.count({ where: { memberId } }),
  ]);
  if (paidCount > 0 || splitCount > 0) {
    return { error: 'Cannot remove a member who is part of an expense' as const };
  }

  await prisma.tripMember.delete({ where: { id: memberId } });
  return { deleted: true as const };
}

export async function listExpenses(userId: string, tripId: string) {
  if (!(await ownedTrip(userId, tripId))) return null;
  return prisma.expense.findMany({
    where: { tripId },
    include: { paidBy: true, splits: { include: { member: true } } },
    orderBy: { spentAt: 'desc' },
  });
}

export async function addExpense(
  userId: string,
  tripId: string,
  data: {
    paidById: string;
    amount: string;
    description: string;
    currency?: string;
    category?: string;
    splitMemberIds: string[];
  },
) {
  if (!(await ownedTrip(userId, tripId))) return null;
  const members = await prisma.tripMember.findMany({ where: { tripId } });
  const ids = new Set(members.map((m) => m.id));
  if (!ids.has(data.paidById)) return { error: 'payer is not a member of this trip' as const };
  const uniqueSplitIds = Array.from(new Set(data.splitMemberIds));
  if (uniqueSplitIds.length === 0) return { error: 'split requires at least one member' as const };
  if (uniqueSplitIds.some((id) => !ids.has(id))) {
    return { error: 'split includes a member not on this trip' as const };
  }

  const totalPaise = toPaise(data.amount);
  if (totalPaise <= 0) return { error: 'amount must be positive' as const };
  const n = uniqueSplitIds.length;
  const base = Math.floor(totalPaise / n);
  const remainder = totalPaise - base * n;
  const shares = uniqueSplitIds.map((id, i) => ({
    memberId: id,
    share: fromPaise(base + (i < remainder ? 1 : 0)),
  }));

  return prisma.expense.create({
    data: {
      tripId,
      paidById: data.paidById,
      amount: new Prisma.Decimal(fromPaise(totalPaise)),
      currency: data.currency ?? 'INR',
      description: data.description,
      category: data.category,
      splits: { create: shares },
    },
    include: { paidBy: true, splits: { include: { member: true } } },
  });
}

export async function deleteExpense(userId: string, tripId: string, expenseId: string) {
  if (!(await ownedTrip(userId, tripId))) return null;
  const existing = await prisma.expense.findFirst({ where: { id: expenseId, tripId } });
  if (!existing) return null;
  await prisma.expense.delete({ where: { id: expenseId } });
  return true;
}

export async function getSettle(userId: string, tripId: string) {
  if (!(await ownedTrip(userId, tripId))) return null;
  const members = await prisma.tripMember.findMany({ where: { tripId } });
  const expenses = await prisma.expense.findMany({
    where: { tripId },
    include: { splits: true },
  });

  const netById = new Map<string, number>();
  for (const m of members) netById.set(m.id, 0);
  for (const e of expenses) {
    netById.set(e.paidById, (netById.get(e.paidById) ?? 0) + toPaise(e.amount.toString()));
    for (const s of e.splits) {
      netById.set(s.memberId, (netById.get(s.memberId) ?? 0) - toPaise(s.share.toString()));
    }
  }

  const nets: Net[] = members.map((m) => ({
    memberId: m.id,
    name: m.name,
    netPaise: netById.get(m.id) ?? 0,
  }));
  const transfers = settleUp(nets);
  return {
    currency: expenses[0]?.currency ?? 'INR',
    balances: nets.map((n) => ({
      memberId: n.memberId,
      name: n.name,
      net: fromPaise(n.netPaise),
    })),
    transfers: transfers.map((t) => ({
      fromId: t.fromId,
      fromName: t.fromName,
      toId: t.toId,
      toName: t.toName,
      amount: fromPaise(t.paise),
    })),
  };
}
