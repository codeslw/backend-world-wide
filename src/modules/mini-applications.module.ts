import { Module } from '@nestjs/common';
import { MiniApplicationsController } from './mini-applications.controller';
import { MiniApplicationsService } from './mini-applications.service';

@Module({
  imports: [],
  controllers: [MiniApplicationsController],
  providers: [MiniApplicationsService],
})
export class MiniApplicationsModule {}
