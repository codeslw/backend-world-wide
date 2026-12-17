import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../db/prisma.service';
import { forgetVisitors } from './forget';
import { VISITOR_DAYS } from './visitor-token';

const DAY = 24 * 60 * 60 * 1000;
/** Long enough for edu-crm to have heard, even after a long break. */
const SHELL_DAYS = 30;

/**
 * Every night: a browser that has not come back for as long as its cookie lasts
 * never will, so its record goes. Those that belong to an account stay with it.
 */
@Injectable()
export class VisitorsCleanup {
  private readonly logger = new Logger(VisitorsCleanup.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron('30 22 * * *') // 03:30 in Tashkent
  async run(now = new Date()) {
    const before = (days: number) => new Date(now.getTime() - days * DAY);
    try {
      const forgotten = await this.prisma.$transaction((tx) =>
        forgetVisitors(tx, {
          userId: null,
          lastSeenAt: { lt: before(VISITOR_DAYS) },
        }),
      );
      const { count } = await this.prisma.visitor.deleteMany({
        where: { deletedAt: { lt: before(SHELL_DAYS) } },
      });
      if (forgotten || count) {
        this.logger.log(`Forgot ${forgotten} old visitors, removed ${count}`);
      }
    } catch (error) {
      this.logger.error(`Could not clean up visitors: ${error}`);
    }
  }
}
