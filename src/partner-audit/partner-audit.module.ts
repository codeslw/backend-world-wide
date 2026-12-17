import { Module } from '@nestjs/common';
import { PartnerAuditService } from './partner-audit.service';
import { PartnerAuditController } from './partner-audit.controller';

@Module({
  controllers: [PartnerAuditController],
  providers: [PartnerAuditService],
  exports: [PartnerAuditService],
})
export class PartnerAuditModule {}
