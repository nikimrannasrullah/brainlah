// Admin API. Every route except /login requires a valid admin session (server-side check).
import { Router, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { CATEGORY_GROUPS, DIFFICULTIES, QUESTION_TYPES, VERIFICATION_STATUSES } from '../../../shared/constants';
import { hashPassword, passwordProblem, verifyPassword } from '../auth/passwords';
import { ADMIN_COOKIE, createSessionToken } from '../auth/session';
import { config } from '../config';
import { prisma } from '../database/prisma';
import { asyncHandler, HttpError } from '../middleware/errors';
import { requireAdmin, requireJson, type AdminRequest } from '../middleware/requireAdmin';
import { exportAll, importAll, inputToData, prepareQuestion, rowToDto, rowToInput } from '../questions/adminService';
import { validateQuestion } from '../questions/validation';
import type { Prisma } from '@prisma/client';

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { error: 'Too many login attempts. Try again in 15 minutes.' },
});

function setSessionCookie(res: Response, token: string | null) {
  const secure = config.publicUrl.startsWith('https://');
  if (token === null) {
    res.clearCookie(ADMIN_COOKIE, { path: '/api/admin', httpOnly: true, sameSite: 'strict', secure });
    return;
  }
  res.cookie(ADMIN_COOKIE, token, {
    path: '/api/admin',
    httpOnly: true,
    sameSite: 'strict',
    secure,
    maxAge: config.adminSessionHours * 3600 * 1000,
  });
}

const listQuerySchema = z.object({
  q: z.string().max(100).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  type: z.enum(QUESTION_TYPES).optional(),
  difficulty: z.enum(DIFFICULTIES).optional(),
  status: z.enum(VERIFICATION_STATUSES).optional(),
  active: z.enum(['true', 'false']).optional(),
  translation: z.enum(['missing', 'complete']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(5).max(200).default(25),
  sort: z.enum(['id', 'updatedAt', 'timesAsked', 'accuracy']).default('id'),
  dir: z.enum(['asc', 'desc']).default('desc'),
});

const categorySchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9-]+$/, 'Use lowercase letters, numbers and dashes'),
  nameEn: z.string().trim().min(1).max(80),
  nameMs: z.string().trim().min(1).max(80),
  group: z.enum(CATEGORY_GROUPS),
  icon: z.string().trim().max(40).nullable().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(10000).default(0),
});

const bulkSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(2000),
  action: z.enum(['activate', 'deactivate', 'approve', 'needs_review', 'reject', 'pending', 'delete']),
});

export function adminRouter() {
  const r = Router();
  r.use(requireJson);

  r.post(
    '/login',
    loginLimiter,
    asyncHandler(async (req, res) => {
      const { username, password } = z
        .object({ username: z.string().trim().min(1).max(60), password: z.string().min(1).max(200) })
        .parse(req.body);
      const admin = await prisma.admin.findUnique({ where: { username } });
      // Always run a bcrypt comparison to keep timing similar for unknown users.
      const ok = await verifyPassword(password, admin?.passwordHash ?? '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv');
      if (!admin || !ok) throw new HttpError(401, 'Wrong username or password.');
      await prisma.admin.update({ where: { id: admin.id }, data: { lastLoginAt: new Date() } });
      setSessionCookie(res, createSessionToken(admin.id, admin.username, admin.passwordHash));
      res.json({ username: admin.username });
    }),
  );

  r.post('/logout', (_req, res) => {
    setSessionCookie(res, null);
    res.json({ ok: true });
  });

  r.use(asyncHandler(async (req, res, next) => requireAdmin(req as AdminRequest, res, next)));

  r.get('/me', (req: AdminRequest, res) => res.json({ username: req.admin!.username }));

  r.post(
    '/password',
    asyncHandler(async (req: AdminRequest, res) => {
      const { currentPassword, newPassword } = z
        .object({ currentPassword: z.string().min(1).max(200), newPassword: z.string().min(1).max(200) })
        .parse(req.body);
      const admin = await prisma.admin.findUniqueOrThrow({ where: { id: req.admin!.id } });
      if (!(await verifyPassword(currentPassword, admin.passwordHash))) throw new HttpError(400, 'Current password is wrong.');
      const problem = passwordProblem(newPassword);
      if (problem) throw new HttpError(400, problem);
      const passwordHash = await hashPassword(newPassword);
      await prisma.admin.update({ where: { id: admin.id }, data: { passwordHash } });
      setSessionCookie(res, createSessionToken(admin.id, admin.username, passwordHash));
      res.json({ ok: true });
    }),
  );

  // ───────────── statistics ─────────────

  r.get(
    '/stats',
    asyncHandler(async (_req, res) => {
      const [byStatus, byType, byDifficulty, byCategory, categories, games, recentGames, all] = await Promise.all([
        prisma.question.groupBy({ by: ['verificationStatus', 'isActive'], _count: { _all: true } }),
        prisma.question.groupBy({ by: ['questionType'], _count: { _all: true } }),
        prisma.question.groupBy({ by: ['difficulty'], _count: { _all: true } }),
        prisma.question.groupBy({ by: ['categoryId'], _count: { _all: true } }),
        prisma.category.findMany({ orderBy: { sortOrder: 'asc' } }),
        prisma.gameSession.count(),
        prisma.gameSession.findMany({ orderBy: { startedAt: 'desc' }, take: 10, include: { results: { orderBy: { rank: 'asc' }, take: 3 } } }),
        prisma.question.findMany(),
      ]);
      let msMissing = 0;
      let invalid = 0;
      for (const q of all) {
        const v = validateQuestion({ ...rowToInput(q), isActive: false });
        if (!v.msComplete) msMissing++;
        if (v.errors.length) invalid++;
      }
      const playable = all.filter((q) => q.isActive && q.verificationStatus === 'APPROVED').length;
      const hardest = all
        .filter((q) => q.timesAsked >= 5)
        .map((q) => ({ id: q.id, text: q.questionTextEn, asked: q.timesAsked, accuracy: q.timesCorrect / q.timesAsked }))
        .sort((a, b) => a.accuracy - b.accuracy)
        .slice(0, 10);
      res.json({
        total: all.length,
        playable,
        msMissing,
        invalid,
        byStatus,
        byType,
        byDifficulty,
        byCategory: categories.map((c) => ({
          id: c.id,
          nameEn: c.nameEn,
          count: byCategory.find((b) => b.categoryId === c.id)?._count._all ?? 0,
          playable: all.filter((q) => q.categoryId === c.id && q.isActive && q.verificationStatus === 'APPROVED').length,
        })),
        games,
        recentGames,
        hardest,
      });
    }),
  );

  // ───────────── questions ─────────────

  r.get(
    '/questions',
    asyncHandler(async (req, res) => {
      const f = listQuerySchema.parse(req.query);
      const where: Prisma.QuestionWhereInput = {};
      if (f.q) where.OR = [{ questionTextEn: { contains: f.q } }, { questionTextMs: { contains: f.q } }, { correctAnswer: { contains: f.q } }];
      if (f.categoryId) where.categoryId = f.categoryId;
      if (f.type) where.questionType = f.type;
      if (f.difficulty) where.difficulty = f.difficulty;
      if (f.status) where.verificationStatus = f.status;
      if (f.active) where.isActive = f.active === 'true';
      if (f.translation === 'missing') {
        where.AND = [{ OR: [{ questionTextMs: null }, { explanationMs: null }, { questionTextMs: '' }] }];
      }
      const orderBy: Prisma.QuestionOrderByWithRelationInput =
        f.sort === 'accuracy' ? { timesCorrect: f.dir } : { [f.sort]: f.dir };
      const [total, rows] = await Promise.all([
        prisma.question.count({ where }),
        prisma.question.findMany({ where, orderBy, skip: (f.page - 1) * f.pageSize, take: f.pageSize }),
      ]);
      let items = rows.map(rowToDto);
      if (f.translation === 'complete') items = items.filter((i) => i.validation.msComplete);
      res.json({ total, page: f.page, pageSize: f.pageSize, items });
    }),
  );

  r.get(
    '/questions/:id',
    asyncHandler(async (req, res) => {
      const q = await prisma.question.findUnique({ where: { id: Number(req.params.id) } });
      if (!q) throw new HttpError(404, 'Question not found.');
      res.json(rowToDto(q));
    }),
  );

  /** Validate without saving (used by the editor for live feedback). */
  r.post(
    '/questions/validate',
    asyncHandler(async (req, res) => {
      try {
        const { input, report } = await prepareQuestion({ ...req.body, isActive: false, verificationStatus: 'PENDING' });
        res.json({ ...report, canonical: input });
      } catch (err) {
        if (err instanceof z.ZodError)
          return res.json({ errors: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`), warnings: [], msComplete: false });
        throw err;
      }
    }),
  );

  r.post(
    '/questions',
    asyncHandler(async (req, res) => {
      const { input } = await prepareQuestion(req.body);
      const q = await prisma.question.create({ data: inputToData(input) });
      res.status(201).json(rowToDto(q));
    }),
  );

  r.put(
    '/questions/:id',
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!(await prisma.question.findUnique({ where: { id } }))) throw new HttpError(404, 'Question not found.');
      const { input } = await prepareQuestion(req.body);
      const q = await prisma.question.update({ where: { id }, data: inputToData(input) });
      res.json(rowToDto(q));
    }),
  );

  r.delete(
    '/questions/:id',
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      await prisma.question.delete({ where: { id } }).catch(() => {
        throw new HttpError(404, 'Question not found.');
      });
      res.json({ ok: true });
    }),
  );

  r.post(
    '/questions/bulk',
    asyncHandler(async (req, res) => {
      const { ids, action } = bulkSchema.parse(req.body);
      if (action === 'delete') {
        const { count } = await prisma.question.deleteMany({ where: { id: { in: ids } } });
        return res.json({ updated: count, skipped: [] });
      }
      const rows = await prisma.question.findMany({ where: { id: { in: ids } } });
      const skipped: Array<{ id: number; reason: string }> = [];
      let updated = 0;
      for (const q of rows) {
        const v = validateQuestion({ ...rowToInput(q), isActive: false });
        const data: Prisma.QuestionUpdateInput = {};
        if (action === 'activate' || action === 'approve') {
          if (v.errors.length) {
            skipped.push({ id: q.id, reason: v.errors.join(' ') });
            continue;
          }
        }
        if (action === 'activate') data.isActive = true;
        if (action === 'deactivate') data.isActive = false;
        if (action === 'approve') data.verificationStatus = 'APPROVED';
        if (action === 'needs_review') data.verificationStatus = 'NEEDS_REVIEW';
        if (action === 'pending') data.verificationStatus = 'PENDING';
        if (action === 'reject') {
          data.verificationStatus = 'REJECTED';
          data.isActive = false;
        }
        await prisma.question.update({ where: { id: q.id }, data });
        updated++;
      }
      res.json({ updated, skipped });
    }),
  );

  // ───────────── categories ─────────────

  r.get(
    '/categories',
    asyncHandler(async (_req, res) => {
      const cats = await prisma.category.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], include: { _count: { select: { questions: true } } } });
      res.json(cats.map(({ _count, ...c }) => ({ ...c, questionCount: _count.questions })));
    }),
  );

  r.post(
    '/categories',
    asyncHandler(async (req, res) => {
      const data = categorySchema.parse(req.body);
      if (await prisma.category.findUnique({ where: { slug: data.slug } })) throw new HttpError(409, 'A category with that slug exists.');
      res.status(201).json(await prisma.category.create({ data }));
    }),
  );

  r.put(
    '/categories/:id',
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const data = categorySchema.parse(req.body);
      const clash = await prisma.category.findUnique({ where: { slug: data.slug } });
      if (clash && clash.id !== id) throw new HttpError(409, 'A category with that slug exists.');
      res.json(await prisma.category.update({ where: { id }, data }));
    }),
  );

  r.delete(
    '/categories/:id',
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const count = await prisma.question.count({ where: { categoryId: id } });
      if (count > 0) throw new HttpError(409, `This category still has ${count} questions. Move or delete them first, or deactivate the category.`);
      await prisma.category.delete({ where: { id } });
      res.json({ ok: true });
    }),
  );

  // ───────────── import / export / history ─────────────

  r.get(
    '/export',
    asyncHandler(async (_req, res) => {
      const data = await exportAll();
      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Disposition', `attachment; filename="brainlah-questions-${stamp}.json"`);
      res.json(data);
    }),
  );

  r.post(
    '/import',
    asyncHandler(async (req, res) => {
      res.json(await importAll(req.body));
    }),
  );

  r.get(
    '/games',
    asyncHandler(async (_req, res) => {
      res.json(
        await prisma.gameSession.findMany({
          orderBy: { startedAt: 'desc' },
          take: 50,
          include: { results: { orderBy: { rank: 'asc' } } },
        }),
      );
    }),
  );

  return r;
}
