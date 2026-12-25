import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { FilesModule } from '../files/files.module';
import { VisitorsModule } from '../visitors/visitors.module';
import { AvatarsModule } from '../avatars/avatars.module';
import { CrmApplicantsService } from './crm-applicants.service';
import { CrmAuthService } from './crm-auth.service';
import { CrmController } from './crm.controller';

@Module({
  imports: [AuthModule, FilesModule, VisitorsModule, AvatarsModule],
  controllers: [CrmController],
  providers: [CrmAuthService, CrmApplicantsService],
})
export class CrmModule {}
