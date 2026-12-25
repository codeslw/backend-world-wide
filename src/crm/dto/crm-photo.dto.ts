import { IsString, MaxLength } from 'class-validator';

export class CrmDiscardPhotoDto {
  @IsString()
  @MaxLength(500)
  url: string;
}
