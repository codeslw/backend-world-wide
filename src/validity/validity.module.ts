import { Module } from '@nestjs/common';
import { ValidityService } from './validity.service';
import { ValidityController } from './validity.controller';
import { ProfilesModule } from '../profiles/profiles.module';
import { UniversitiesModule } from '../universities/universities.module';

@Module({
  imports: [ProfilesModule, UniversitiesModule],
  controllers: [ValidityController],
  providers: [ValidityService],
})
export class ValidityModule {}
