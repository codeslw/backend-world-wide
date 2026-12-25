import { ArgumentsHost, NotFoundException } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { ChatService } from './chat.service';
import { ChatGateway } from './chat.gateway';
import { ChatSocketExceptionFilter } from './ws-exception.filter';

const APP = '11111111-1111-4111-8111-111111111111';

function setup({ ownApplications = 0, visibleApplications = 0 } = {}) {
  const prisma = {
    application: { count: jest.fn().mockResolvedValue(ownApplications) },
    partnerApplication: {
      count: jest.fn().mockResolvedValue(visibleApplications),
    },
    chat: {
      findFirst: jest.fn().mockResolvedValue({ id: 'existing' }),
      create: jest.fn(),
      findMany: jest.fn(),
    },
    message: { groupBy: jest.fn().mockResolvedValue([]) },
  };
  const orgs = {
    resolveVisiblePartnerIds: jest.fn().mockResolvedValue(['me', 'colleague']),
  };
  const service = new ChatService(prisma as any, {} as any, orgs as any);
  return { service, prisma };
}

describe('what a chat may be about', () => {
  it("refuses someone else's application, without creating a chat", async () => {
    const { service, prisma } = setup();
    for (const dto of [{ applicationId: APP }, { partnerApplicationId: APP }]) {
      await expect(service.createChat('me', dto)).rejects.toThrow(
        NotFoundException,
      );
    }
    // Not even a chat attached before the check existed is handed back.
    expect(prisma.chat.findFirst).not.toHaveBeenCalled();
    expect(prisma.chat.create).not.toHaveBeenCalled();
  });

  it('opens the chat of an application of your own or your agency', async () => {
    const { service, prisma } = setup({
      ownApplications: 1,
      visibleApplications: 1,
    });
    await service.createChat('me', { applicationId: APP });
    await service.createChat('me', { partnerApplicationId: APP });
    expect(prisma.application.count).toHaveBeenCalledWith({
      where: { id: APP, profile: { userId: 'me' } },
    });
    expect(prisma.partnerApplication.count).toHaveBeenCalledWith({
      where: { id: APP, partnerId: { in: ['me', 'colleague'] } },
    });
  });

  it.each([
    ['CLIENT', 'colleague', false],
    ['PARTNER', 'colleague', true],
    ['PARTNER', 'another-agency', false],
  ] as const)(
    'describes a linked application to a %s only when it is theirs (%s)',
    async (role, partnerId, shown) => {
      const { service, prisma } = setup();
      prisma.chat.findMany.mockResolvedValue([
        {
          id: 'c1',
          messages: [],
          partnerApplicationId: APP,
          partnerApplication: {
            id: APP,
            partnerStudent: { partnerId, firstName: 'A', lastName: 'B' },
          },
        },
      ]);
      const [chat] = (await service.getUserChats('me', role)) as any[];
      expect(!!chat.partnerApplication).toBe(shown);
      expect(chat.partnerApplicationId).toBe(shown ? APP : null);
    },
  );
});

describe('a failed socket event', () => {
  const run = (error: unknown) => {
    const emit = jest.fn();
    const host = {
      switchToWs: () => ({ getClient: () => ({ emit }) }),
    } as unknown as ArgumentsHost;
    new ChatSocketExceptionFilter().catch(error, host);
    return emit.mock.calls[0];
  };

  it('is answered to the sender, without the details of a fault', () => {
    expect(run(new Error('Chat not found'))).toEqual([
      'exception',
      { status: 'error', message: 'Internal server error' },
    ]);
    expect(run(new WsException('Access denied'))).toEqual([
      'exception',
      { status: 'error', message: 'Access denied' },
    ]);
  });

  it('is caught by the gateway itself, never by the built-in filter', () => {
    const filters = Reflect.getMetadata('__exceptionFilters__', ChatGateway);
    expect(filters).toContain(ChatSocketExceptionFilter);
  });
});
