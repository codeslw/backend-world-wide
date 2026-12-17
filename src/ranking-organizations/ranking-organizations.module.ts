import { Module } from '@nestjs/common';
import { DigitalOceanModule } from '../digital-ocean/digital-ocean.module';
import { RankingOrganizationsController } from './ranking-organizations.controller';
import { RankingOrganizationsService } from './ranking-organizations.service';

@Module({
  imports: [DigitalOceanModule],
  controllers: [RankingOrganizationsController],
  providers: [RankingOrganizationsService],
  exports: [RankingOrganizationsService],
})
export class RankingOrganizationsModule {}
