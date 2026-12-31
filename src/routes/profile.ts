import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/client.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

const updateProfileSchema = z
  .object({
    display_name: z.string().trim().min(1).max(80).optional(),
    avatar_url: z
      .string()
      .trim()
      .url()
      .max(500)
      .refine((u) => u.startsWith('https://') || u.startsWith('http://'), {
        message: 'avatar_url must use http or https',
      })
      .nullable()
      .optional(),
  })
  .refine((d) => d.display_name !== undefined || d.avatar_url !== undefined, {
    message: 'At least one field must be provided',
  });

// GET /api/v1/profile — get own profile
router.get('/', authMiddleware, async (req, res) => {
  const userId = req.userId!;

  const profile = await prisma.profile.findUnique({
    where: { id: userId },
  });

  if (!profile) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }

  res.json({ profile });
});

// PATCH /api/v1/profile — update own profile
router.patch('/', authMiddleware, async (req, res) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const userId = req.userId!;
  const { display_name, avatar_url } = parsed.data;

  try {
    const updated = await prisma.profile.update({
      where: { id: userId },
      data: {
        ...(display_name !== undefined && { displayName: display_name }),
        ...(avatar_url !== undefined && { avatarUrl: avatar_url }),
      },
    });

    res.json({ profile: updated });
  } catch {
    res.status(404).json({ error: 'Profile not found' });
  }
});

export default router;
