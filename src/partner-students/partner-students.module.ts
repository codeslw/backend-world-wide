import { Module } from '@nestjs/common';
import { PartnerStudentsService } from './partner-students.service';
import { PartnerStudentsController } from './partner-students.controller';
import { PartnerOrganizationsModule } from '../partner-organizations/partner-organizations.module';
import { PartnerAuditModule } from '../partner-audit/partner-audit.module';
import { AvatarsModule } from '../avatars/avatars.module';

@Module({
  imports: [PartnerOrganizationsModule, PartnerAuditModule, AvatarsModule],
  controllers: [PartnerStudentsController],
  providers: [PartnerStudentsService],
})
export class PartnerStudentsModule {}
