import { Module } from '@nestjs/common';
import { ApplicationProcessController } from './application-process.controller';
import { ApplicationProcessService } from './application-process.service';

@Module({
  controllers: [ApplicationProcessController],
  providers: [ApplicationProcessService],
  exports: [ApplicationProcessService],
})
export class ApplicationProcessModule {}
