import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * For endpoints that work for everybody and know more about somebody who is
 * signed in. Without an Authorization header the request goes on as a guest's.
 * A token that has run out is still refused: the site then renews it instead of
 * quietly treating its user as a stranger.
 */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  canActivate(context: ExecutionContext) {
    const { headers } = context.switchToHttp().getRequest();
    return headers.authorization ? super.canActivate(context) : true;
  }
}
