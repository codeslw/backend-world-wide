import { Module } from '@nestjs/common';
import { PartnerMembersController } from './partner-members.controller';
import { PartnerMembersService } from './partner-members.service';
import { PartnerAuditModule } from '../partner-audit/partner-audit.module';
import { AvatarsModule } from '../avatars/avatars.module';

@Module({
  imports: [PartnerAuditModule, AvatarsModule],
  controllers: [PartnerMembersController],
  providers: [PartnerMembersService],
})
export class PartnerMembersModule {}
