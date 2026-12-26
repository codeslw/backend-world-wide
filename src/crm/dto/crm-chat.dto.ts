import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';

export class CrmSendChatMessageDto {
  /** The conversation to write in. Without it, one is found or started. */
  @IsOptional()
  @IsUUID()
  chatId?: string;

  /** The application a new conversation is about. */
  @IsOptional()
  @IsUUID()
  applicationId?: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  text: string;
}
