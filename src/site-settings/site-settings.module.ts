import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { DigitalOceanModule } from '../digital-ocean/digital-ocean.module';
import { RevalidationModule } from '../about/revalidation.module';
import { SiteSettingsController } from './site-settings.controller';
import { SiteSettingsService } from './site-settings.service';

@Module({
  imports: [FilesModule, DigitalOceanModule, RevalidationModule],
  controllers: [SiteSettingsController],
  providers: [SiteSettingsService],
  exports: [SiteSettingsService],
})
export class SiteSettingsModule {}
