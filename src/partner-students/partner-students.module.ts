import { Module } from '@nestjs/common';
import { PartnerStudentsService } from './partner-students.service';
import { PartnerStudentsController } from './partner-students.controller';
import { PartnerOrganizationsModule } from '../partner-organizations/partner-organizations.module';
import { PartnerAuditModule } from '../partner-audit/partner-audit.module';

@Module({
  imports: [PartnerOrganizationsModule, PartnerAuditModule],
  controllers: [PartnerStudentsController],
  providers: [PartnerStudentsService],
})
export class PartnerStudentsModule {}
