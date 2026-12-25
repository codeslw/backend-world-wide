import { Module } from '@nestjs/common';
import { DigitalOceanModule } from '../digital-ocean/digital-ocean.module';
import { AvatarsService } from './avatars.service';

@Module({
  imports: [DigitalOceanModule],
  providers: [AvatarsService],
  exports: [AvatarsService],
})
export class AvatarsModule {}
