import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ApplicationDocumentStatus } from '@prisma/client';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

/** IN_REVIEW: received and not yet checked. */
export const RECEIPT_STATUSES = [
  ApplicationDocumentStatus.IN_REVIEW,
  ApplicationDocumentStatus.APPROVED,
  ApplicationDocumentStatus.REJECTED,
];

export class SetReceiptDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  partnerApplicationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  applicationId?: string;

  @ApiProperty({
    description: "The requirement's documentTypeId from the checklist.",
  })
  @IsString()
  @IsNotEmpty()
  documentTypeId: string;

  @ApiProperty({ enum: RECEIPT_STATUSES })
  @IsIn(RECEIPT_STATUSES)
  status: ApplicationDocumentStatus;

  @ApiPropertyOptional({ description: 'Shown to the student.' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reviewNote?: string;
}
