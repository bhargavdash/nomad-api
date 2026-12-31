import { Router } from 'express';
import { z } from 'zod';
import { authMiddleware } from '../middleware/auth.js';
import * as expenseService from '../services/expense.service.js';
import { isUuid } from '../utils/validate.js';

const router = Router();

function paramStr(val: string | string[]): string {
  return Array.isArray(val) ? val[0] : val;
}

const memberSchema = z.object({ name: z.string().trim().min(1).max(80) });
const expenseSchema = z.object({
  paid_by_id: z.string().uuid(),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/),
  description: z.string().trim().min(1).max(200),
  currency: z.string().min(3).max(8).optional(),
  category: z.string().max(40).optional(),
  split_member_ids: z.array(z.string().uuid()).min(1),
});

router.get('/:id/members', authMiddleware, async (req, res) => {
  const tripId = paramStr(req.params.id);
  if (!isUuid(tripId)) {
    res.status(400).json({ error: 'Invalid ID format' });
    return;
  }
  const members = await expenseService.listMembers(req.userId!, tripId);
  if (!members) {
    res.status(404).json({ error: 'Trip not found' });
    return;
  }
  res.json({ members });
});

router.post('/:id/members', authMiddleware, async (req, res) => {
  const tripId = paramStr(req.params.id);
  if (!isUuid(tripId)) {
    res.status(400).json({ error: 'Invalid ID format' });
    return;
  }
  const parsed = memberSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const member = await expenseService.addMember(req.userId!, tripId, parsed.data.name);
  if (!member) {
    res.status(404).json({ error: 'Trip not found' });
    return;
  }
  res.status(201).json({ member });
});

router.delete('/:id/members/:mid', authMiddleware, async (req, res) => {
  const tripId = paramStr(req.params.id);
  const memberId = paramStr(req.params.mid);
  if (!isUuid(tripId) || !isUuid(memberId)) {
    res.status(400).json({ error: 'Invalid ID format' });
    return;
  }
  const result = await expenseService.deleteMember(req.userId!, tripId, memberId);
  if (!result) {
    res.status(404).json({ error: 'Member not found' });
    return;
  }
  if ('error' in result) {
    res.status(409).json({ error: result.error });
    return;
  }
  res.json({ deleted: true });
});

router.get('/:id/expenses', authMiddleware, async (req, res) => {
  const tripId = paramStr(req.params.id);
  if (!isUuid(tripId)) {
    res.status(400).json({ error: 'Invalid ID format' });
    return;
  }
  const expenses = await expenseService.listExpenses(req.userId!, tripId);
  if (!expenses) {
    res.status(404).json({ error: 'Trip not found' });
    return;
  }
  res.json({ expenses });
});

router.post('/:id/expenses', authMiddleware, async (req, res) => {
  const tripId = paramStr(req.params.id);
  if (!isUuid(tripId)) {
    res.status(400).json({ error: 'Invalid ID format' });
    return;
  }
  const parsed = expenseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const created = await expenseService.addExpense(req.userId!, tripId, {
    paidById: parsed.data.paid_by_id,
    amount: parsed.data.amount,
    description: parsed.data.description,
    currency: parsed.data.currency,
    category: parsed.data.category,
    splitMemberIds: parsed.data.split_member_ids,
  });
  if (!created) {
    res.status(404).json({ error: 'Trip not found' });
    return;
  }
  if ('error' in created) {
    res.status(400).json({ error: created.error });
    return;
  }
  res.status(201).json({ expense: created });
});

router.delete('/:id/expenses/:eid', authMiddleware, async (req, res) => {
  const tripId = paramStr(req.params.id);
  const expenseId = paramStr(req.params.eid);
  if (!isUuid(tripId) || !isUuid(expenseId)) {
    res.status(400).json({ error: 'Invalid ID format' });
    return;
  }
  const ok = await expenseService.deleteExpense(req.userId!, tripId, expenseId);
  if (!ok) {
    res.status(404).json({ error: 'Expense not found' });
    return;
  }
  res.json({ deleted: true });
});

router.get('/:id/settle', authMiddleware, async (req, res) => {
  const tripId = paramStr(req.params.id);
  if (!isUuid(tripId)) {
    res.status(400).json({ error: 'Invalid ID format' });
    return;
  }
  const settle = await expenseService.getSettle(req.userId!, tripId);
  if (!settle) {
    res.status(404).json({ error: 'Trip not found' });
    return;
  }
  res.json(settle);
});

export default router;
