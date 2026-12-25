import { UsersService } from './users.service';
import { FilterService } from '../common/filters/filter.service';
import { Role } from '../common/enum/roles.enum';

const HASH = '$2a$10$stored-password-hash';

const row = {
  id: 'user-1',
  email: 'student@example.com',
  password: HASH,
  role: Role.CLIENT,
  isEmailVerified: true,
  passwordChangedAt: new Date('2026-01-02'),
  avatarUrl: null,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-02'),
};

/** Returns columns as Prisma does: all of them unless `select` names some. */
const read = (args?: { select?: Record<string, boolean> }) => {
  const select = args?.select;
  return select
    ? Object.fromEntries(Object.entries(row).filter(([key]) => select[key]))
    : { ...row };
};

describe('UsersService responses never carry the password hash', () => {
  let prisma: any;
  let service: UsersService;

  beforeEach(() => {
    prisma = {
      user: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn(async (args) => [read(args)]),
        findUnique: jest.fn(async (args) => read(args)),
        create: jest.fn(async (args) => read(args)),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn(async (args) => read(args)),
        delete: jest.fn(async (args) => read(args)),
      },
      partnerStudent: { findMany: jest.fn().mockResolvedValue([]) },
      partnerOrganization: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      chat: { deleteMany: jest.fn() },
      message: { deleteMany: jest.fn() },
      application: { deleteMany: jest.fn() },
      visitor: {
        findMany: jest.fn().mockResolvedValue([]),
        deleteMany: jest.fn(),
      },
      quizResponse: { deleteMany: jest.fn() },
      studyPreference: { deleteMany: jest.fn() },
      visitorEvent: { deleteMany: jest.fn() },
      $transaction: jest.fn((run) => run(prisma)),
    };
    service = new UsersService(
      prisma,
      new FilterService(),
      { create: jest.fn() } as any,
      { discard: jest.fn() } as any,
    );
  });

  it('lists only the safe columns', async () => {
    const result = await service.findAll({ page: 1, limit: 10 });

    expect(result.data).toEqual([
      {
        id: row.id,
        email: row.email,
        role: row.role,
        avatarUrl: row.avatarUrl,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      },
    ]);
    expect(result.meta).toEqual({
      total: 1,
      page: 1,
      limit: 10,
      totalPages: 1,
    });
  });

  it('keeps the search and paging on the list query', async () => {
    await service.findAll({ page: 3, limit: 5, search: 'student' });

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [{ email: { contains: 'student', mode: 'insensitive' } }],
        },
        skip: 10,
        take: 5,
        orderBy: { createdAt: 'desc' },
      }),
    );
  });

  const account = { email: row.email, password: 'plain-password' };

  // Creating refuses an email that is taken, so those cases start with none.
  const freeEmail = () => {
    prisma.user.findUnique.mockResolvedValueOnce(null);
    prisma.user.findMany.mockResolvedValueOnce([]);
  };

  it.each([
    ['findOne', () => service.findOne(row.id)],
    ['update', () => service.update(row.id, { email: row.email })],
    ['remove', () => service.remove(row.id)],
    [
      'create',
      () => {
        prisma.user.findUnique.mockResolvedValueOnce(null);
        return service.create(account as any);
      },
    ],
    [
      'createAsAdmin',
      () => {
        prisma.user.findUnique.mockResolvedValueOnce(null);
        return service.createAsAdmin(account as any);
      },
    ],
    [
      'createMany',
      () => {
        freeEmail();
        return service.createMany([account as any]);
      },
    ],
    [
      'createManyAsAdmin',
      () => {
        freeEmail();
        return service.createManyAsAdmin([account as any]);
      },
    ],
  ])('%s', async (_name, call) => {
    const body = JSON.stringify(await call());

    expect(body).toContain(row.email);
    expect(body).not.toContain('password');
    expect(body).not.toContain(HASH);
  });
});
