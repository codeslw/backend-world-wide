import { Module } from '@nestjs/common';
import { AgencyServicesService } from './agency-services.service';
import { AgencyServicesController } from './agency-services.controller';

@Module({
  controllers: [AgencyServicesController],
  providers: [AgencyServicesService],
  exports: [AgencyServicesService],
})
export class AgencyServicesModule {}
