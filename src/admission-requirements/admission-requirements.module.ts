import { Module } from '@nestjs/common';
import { AdmissionRequirementsService } from './admission-requirements.service';
import { AdmissionRequirementsController } from './admission-requirements.controller';

@Module({
  controllers: [AdmissionRequirementsController],
  providers: [AdmissionRequirementsService],
  exports: [AdmissionRequirementsService],
})
export class AdmissionRequirementsModule {}
