import { Module } from '@nestjs/common';
import { ApplicationDocumentsModule } from '../application-documents/application-documents.module';
import { FilesModule } from '../files/files.module';
import { PartnerOrganizationsModule } from '../partner-organizations/partner-organizations.module';
import { ApplicationRequirementsController } from './application-requirements.controller';
import { ApplicationRequirementsService } from './application-requirements.service';

@Module({
  imports: [
    ApplicationDocumentsModule,
    FilesModule,
    PartnerOrganizationsModule,
  ],
  controllers: [ApplicationRequirementsController],
  providers: [ApplicationRequirementsService],
})
export class ApplicationRequirementsModule {}
