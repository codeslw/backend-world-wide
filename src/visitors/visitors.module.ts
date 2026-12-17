import { Module } from '@nestjs/common';
import { MatchingModule } from '../matching/matching.module';
import { CrmVisitorsService } from './crm-visitors.service';
import { VisitorsCleanup } from './visitors.cleanup';
import { VisitorsController } from './visitors.controller';
import { VisitorsService } from './visitors.service';

/** Visitors of the public site and their answers. See docs/visitors-and-matching.md. */
@Module({
  imports: [MatchingModule],
  controllers: [VisitorsController],
  providers: [VisitorsService, CrmVisitorsService, VisitorsCleanup],
  exports: [VisitorsService, CrmVisitorsService],
})
export class VisitorsModule {}
