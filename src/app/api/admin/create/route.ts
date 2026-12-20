import { isSameOrigin } from '@/lib/request-origin';
import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkRateLimit, getClientIp, RATE_LIMIT_PRESETS } from '@/lib/rate-limit';
import bcrypt from 'bcryptjs';
import { z } from 'zod';

const createAdminSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(72).refine(password => Buffer.byteLength(password, 'utf8') <= 72),
  name: z.string().min(1).default('Administrator'),
});

/**
 * @swagger
 * /api/admin/create:
 *   post:
 *     summary: Create an admin account
 *     description: Creates a new admin account. Protected by an API key.
 *     tags:
 *       - Admin
 *     security:
 *       - ApiKeyAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               password:
 *                 type: string
 *                 minLength: 6
 *               name:
 *                 type: string
 *                 default: Administrator
 *     responses:
 *       201:
 *         description: Admin account created successfully
 *       400:
 *         description: Invalid request payload
 *       401:
 *         description: Unauthorized (Invalid or missing API key)
 *       409:
 *         description: Email already in use
 *       500:
 *         description: Internal server error
 */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden origin' }, { status: 403 });
  try {
    const ip = getClientIp(req);
    if (!checkRateLimit(`admin-create:${ip}`, RATE_LIMIT_PRESETS.ADMIN_SETUP.limit, RATE_LIMIT_PRESETS.ADMIN_SETUP.windowMs)) {
      return NextResponse.json(
        { error: 'Too many admin creation attempts. Please try again later.' },
        { status: 429 }
      );
    }

    const apiKey = req.headers.get('x-api-key');
    const expectedKey = process.env.ADMIN_SETUP_KEY;

    if (!expectedKey) {
      return NextResponse.json(
        { error: 'Server configuration error: Setup key not configured.' },
        { status: 500 }
      );
    }

    const provided = Buffer.from(apiKey ?? '');
    const expected = Buffer.from(expectedKey);
    if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
      return NextResponse.json({ error: 'Unauthorized: Invalid API key.' }, { status: 401 });
    }

    if (await prisma.user.findFirst({ select: { id: true } })) {
      return NextResponse.json({ error: 'Admin setup is already complete.' }, { status: 403 });
    }

    const body = await req.json();
    const parsed = createAdminSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 });
    }

    const { email, password, name } = parsed.data;

    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return NextResponse.json({ error: 'Email already in use.' }, { status: 409 });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const newUser = await prisma.$transaction(async tx => {
      await tx.$executeRaw`LOCK TABLE "users" IN SHARE ROW EXCLUSIVE MODE`;
      if (await tx.user.findFirst({ select: { id: true } })) return null;
      return tx.user.create({
        data: {
          email,
          password: hashedPassword,
          name,
          role: 'ADMIN',
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          createdAt: true,
        },
      });
    });
    if (!newUser) return NextResponse.json({ error: 'Admin setup is already complete.' }, { status: 403 });

    return NextResponse.json({ message: 'Admin account created', user: newUser }, { status: 201 });
  } catch (error) {
    console.error('Failed to create admin:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
