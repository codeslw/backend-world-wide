import { Module } from '@nestjs/common';
import { MiniApplicationsController } from './mini-applications.controller';
import { MiniApplicationsService } from './mini-applications.service';
import { VisitorsModule } from '../visitors/visitors.module';

@Module({
  imports: [VisitorsModule],
  controllers: [MiniApplicationsController],
  providers: [MiniApplicationsService],
})
export class MiniApplicationsModule {}
