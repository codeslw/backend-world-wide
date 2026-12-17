import { Module } from '@nestjs/common';
import { DigitalOceanModule } from '../../digital-ocean/digital-ocean.module';
import { AboutPageController } from './about-page.controller';
import { AboutPageService } from './about-page.service';
import { RevalidationModule } from '../revalidation.module';

@Module({
  imports: [DigitalOceanModule, RevalidationModule],
  controllers: [AboutPageController],
  providers: [AboutPageService],
  exports: [AboutPageService],
})
export class AboutPageModule {}
