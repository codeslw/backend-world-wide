import {
  Controller,
  ExecutionContext,
  Get,
  INestApplication,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import * as request from 'supertest';
import { ServiceActorGuard } from '../../auth/guards/service-actor.guard';
import { CrmServiceGuard } from '../../crm/crm-service.guard';
import { MIN_SERVICE_TOKEN_LENGTH } from '../utils/service-token.util';
import { AppThrottlerGuard } from './app-throttler.guard';

const CRM_TOKEN = 'c'.repeat(40);
const WEBSITE_TOKEN = 'w'.repeat(40);
const LIMIT = 2;

@Controller('things')
class ThingsController {
  @Get()
  read() {
    return 'read';
  }

  @Post()
  write() {
    return 'written';
  }
}

describe('AppThrottlerGuard', () => {
  const env = process.env;
  let app: INestApplication;

  beforeEach(async () => {
    process.env = {
      ...env,
      CRM_SERVICE_TOKEN: CRM_TOKEN,
      WEBSITE_READ_TOKEN: WEBSITE_TOKEN,
    };
    const module = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: LIMIT }])],
      controllers: [ThingsController],
      providers: [{ provide: APP_GUARD, useClass: AppThrottlerGuard }],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    process.env = env;
    await app.close();
  });

  /** The answers to one request more than the limit allows. */
  async function answers(method: 'get' | 'post', token?: string) {
    const statuses: number[] = [];
    for (let sent = 0; sent <= LIMIT; sent += 1) {
      const call = request(app.getHttpServer())[method]('/things');
      if (token !== undefined) call.set('X-Service-Token', token);
      statuses.push((await call).status);
    }
    return statuses;
  }

  it('limits a request without a token', async () => {
    await expect(answers('get')).resolves.toEqual([200, 200, 429]);
  });

  describe('the website', () => {
    it('reads without a limit', async () => {
      await expect(answers('get', WEBSITE_TOKEN)).resolves.toEqual([
        200, 200, 200,
      ]);
    });

    it('still reads when its address has used up the limit', async () => {
      await answers('get');
      await expect(answers('get', WEBSITE_TOKEN)).resolves.toEqual([
        200, 200, 200,
      ]);
    });

    it('is limited when it sends anything but a GET', async () => {
      await expect(answers('post', WEBSITE_TOKEN)).resolves.toEqual([
        201, 201, 429,
      ]);
    });

    it('is limited with a wrong token', async () => {
      await expect(answers('get', 'x'.repeat(40))).resolves.toEqual([
        200, 200, 429,
      ]);
    });

    it('is limited when the configured token is too short', async () => {
      const short = 'w'.repeat(MIN_SERVICE_TOKEN_LENGTH - 1);
      process.env.WEBSITE_READ_TOKEN = short;
      await expect(answers('get', short)).resolves.toEqual([200, 200, 429]);
    });

    it.each([undefined, ''])(
      'is limited when the configured token is %p',
      async (configured) => {
        if (configured === undefined) delete process.env.WEBSITE_READ_TOKEN;
        else process.env.WEBSITE_READ_TOKEN = configured;
        await expect(answers('get', WEBSITE_TOKEN)).resolves.toEqual([
          200, 200, 429,
        ]);
      },
    );

    it("gets nothing else: the guards of the CRM's endpoints refuse its token", async () => {
      const config = {
        get: (name: string) => process.env[name],
      } as ConfigService;
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            method: 'GET',
            headers: { 'x-service-token': WEBSITE_TOKEN },
          }),
        }),
      } as ExecutionContext;
      expect(() => new CrmServiceGuard(config).canActivate(context)).toThrow(
        UnauthorizedException,
      );
      await expect(
        new ServiceActorGuard(config, {} as any).canActivate(context),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  it.each([
    ['get', [200, 200, 200]],
    ['post', [201, 201, 201]],
  ] as const)('never limits edu-crm (%s)', async (method, expected) => {
    await expect(answers(method, CRM_TOKEN)).resolves.toEqual(expected);
  });

  it('never limits edu-crm when the website has no token', async () => {
    delete process.env.WEBSITE_READ_TOKEN;
    await expect(answers('post', CRM_TOKEN)).resolves.toEqual([201, 201, 201]);
  });
});
