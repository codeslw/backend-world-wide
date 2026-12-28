import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

export const LONGEST_QUESTION = 2000;

export class AskDto {
  @ApiPropertyOptional({ description: 'Left out in a new conversation' })
  @IsOptional()
  @IsUUID()
  conversationId?: string;

  @ApiProperty({ maxLength: LONGEST_QUESTION })
  @IsString()
  @Matches(/\S/)
  @IsNotEmpty()
  @MaxLength(LONGEST_QUESTION)
  message: string;

  @ApiPropertyOptional({
    description: 'The page the visitor is on, without the language',
    example: '/universities/0b1f…',
  })
  @IsOptional()
  @Matches(/^\/[\w\-/]*$/)
  @MaxLength(200)
  page?: string;

  @ApiPropertyOptional({
    type: Object,
    description: 'Answers of the quick form, if there are any',
  })
  @IsOptional()
  @IsObject()
  answers?: Record<string, unknown>;
}
