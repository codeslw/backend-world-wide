import { Module } from '@nestjs/common';
import { ApplicationsService } from './applications.service';
import { ApplicationsController } from './applications.controller';
import { ApplicationsRepository } from './applications.repository';
import { ProfilesModule } from '../profiles/profiles.module';
import { VisitorsModule } from '../visitors/visitors.module';

@Module({
  imports: [ProfilesModule, VisitorsModule],
  controllers: [ApplicationsController],
  providers: [ApplicationsService, ApplicationsRepository],
  exports: [ApplicationsService],
})
export class ApplicationsModule {}
