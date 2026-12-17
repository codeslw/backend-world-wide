import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { FilesController } from './files.controller';
import { FilesService } from './files.service';
import { DigitalOceanModule } from '../digital-ocean/digital-ocean.module';

@Module({
  imports: [DigitalOceanModule, HttpModule],
  controllers: [FilesController],
  providers: [FilesService],
  exports: [FilesService],
})
export class FilesModule {}
