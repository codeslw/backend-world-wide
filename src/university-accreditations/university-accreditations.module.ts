import { Module } from '@nestjs/common';
import { DigitalOceanModule } from '../digital-ocean/digital-ocean.module';
import { UniversityAccreditationsController } from './university-accreditations.controller';
import { UniversityAccreditationsService } from './university-accreditations.service';

@Module({
  imports: [DigitalOceanModule],
  controllers: [UniversityAccreditationsController],
  providers: [UniversityAccreditationsService],
  exports: [UniversityAccreditationsService],
})
export class UniversityAccreditationsModule {}
