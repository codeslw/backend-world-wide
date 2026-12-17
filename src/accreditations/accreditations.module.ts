import { Module } from '@nestjs/common';
import { DigitalOceanModule } from '../digital-ocean/digital-ocean.module';
import { AccreditationsController } from './accreditations.controller';
import { AccreditationsService } from './accreditations.service';

@Module({
  imports: [DigitalOceanModule],
  controllers: [AccreditationsController],
  providers: [AccreditationsService],
  exports: [AccreditationsService],
})
export class AccreditationsModule {}
