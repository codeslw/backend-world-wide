import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import {
  headerOf,
  isServiceToken,
  SERVICE_TOKEN_HEADER,
} from '../utils/service-token.util';

/**
 * The global rate limit, except for two servers. Each sends the requests of all
 * its users from one address, so a per-address limit would make them share one
 * budget:
 *
 * - edu-crm's backend, with CRM_SERVICE_TOKEN. The CRM limits its own users.
 * - the public website's server, with WEBSITE_READ_TOKEN and for GET only. That
 *   token opens nothing: the guards of the CRM's endpoints refuse it.
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected async shouldSkip(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return super.shouldSkip(context);
    const req = context.switchToHttp().getRequest();
    const token = headerOf(req, SERVICE_TOKEN_HEADER);
    if (isServiceToken(token, process.env.CRM_SERVICE_TOKEN)) return true;
    if (
      req.method === 'GET' &&
      isServiceToken(token, process.env.WEBSITE_READ_TOKEN)
    ) {
      return true;
    }
    return super.shouldSkip(context);
  }
}
