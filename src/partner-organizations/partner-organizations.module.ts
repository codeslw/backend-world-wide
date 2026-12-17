import { Module } from '@nestjs/common';
import { PartnerOrganizationsService } from './partner-organizations.service';
import { PartnerOrganizationsController } from './partner-organizations.controller';
import { PartnerAuditModule } from '../partner-audit/partner-audit.module';

@Module({
  imports: [PartnerAuditModule],
  controllers: [PartnerOrganizationsController],
  providers: [PartnerOrganizationsService],
  exports: [PartnerOrganizationsService],
})
export class PartnerOrganizationsModule {}
