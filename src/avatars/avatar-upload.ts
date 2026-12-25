import { applyDecorators, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes } from '@nestjs/swagger';
import { MAX_PHOTO_BYTES } from './avatars.service';

/** A multipart upload of one photo in the `file` field. */
export function PhotoUpload() {
  return applyDecorators(
    ApiConsumes('multipart/form-data'),
    ApiBody({
      schema: {
        type: 'object',
        properties: { file: { type: 'string', format: 'binary' } },
        required: ['file'],
      },
    }),
    // Stops reading past the limit instead of buffering it all first.
    UseInterceptors(
      FileInterceptor('file', {
        limits: { fileSize: MAX_PHOTO_BYTES, files: 1 },
      }),
    ),
  );
}
