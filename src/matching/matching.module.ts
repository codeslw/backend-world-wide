import { Module } from '@nestjs/common';
import { UniversitiesModule } from '../universities/universities.module';
import { UniversityProgramsModule } from '../university-programs/university-programs.module';
import { MatchingCatalog } from './catalog.service';
import { MatchingController } from './matching.controller';
import { MatchingService } from './matching.service';

/** Universities that suit a person. See docs/visitors-and-matching.md. */
@Module({
  imports: [UniversitiesModule, UniversityProgramsModule],
  controllers: [MatchingController],
  providers: [MatchingCatalog, MatchingService],
  exports: [MatchingCatalog, MatchingService],
})
export class MatchingModule {}
