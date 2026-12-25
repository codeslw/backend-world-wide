import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  Logger,
} from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { Socket } from 'socket.io';

/**
 * Answers a failed socket event with an `exception` event, as Nest's own filter
 * means to. That filter must not be reached: `@nestjs/websockets` 11 on
 * `@nestjs/core` 10 tests errors against a class core 10 does not have, which
 * throws while handling the error and takes the whole API process down.
 */
@Catch()
export class ChatSocketExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ChatSocketExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const client = host.switchToWs().getClient<Socket>();

    if (exception instanceof WsException) {
      const error = exception.getError();
      client.emit(
        'exception',
        typeof error === 'string'
          ? { status: 'error', message: error }
          : error,
      );
      return;
    }

    this.logger.error(
      exception instanceof Error ? exception.message : String(exception),
      exception instanceof Error ? exception.stack : undefined,
    );
    client.emit('exception', {
      status: 'error',
      message: 'Internal server error',
    });
  }
}
