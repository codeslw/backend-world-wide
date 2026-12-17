import { Module } from '@nestjs/common';
import { DigitalOceanModule } from '../../digital-ocean/digital-ocean.module';
import { FoundersController } from './founders.controller';
import { FoundersService } from './founders.service';
import { RevalidationModule } from '../revalidation.module';

@Module({
  imports: [DigitalOceanModule, RevalidationModule],
  controllers: [FoundersController],
  providers: [FoundersService],
  exports: [FoundersService],
})
export class FoundersModule {}
