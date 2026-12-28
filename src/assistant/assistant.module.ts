import { Module } from '@nestjs/common';
import { MatchingModule } from '../matching/matching.module';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';
import { AssistantKnowledge } from './knowledge.service';
import { AssistantReportController } from './report.controller';
import { AssistantReport } from './report.service';

/** The AI assistant of the website. See docs/assistant.md. */
@Module({
  imports: [MatchingModule],
  controllers: [AssistantController, AssistantReportController],
  providers: [AssistantKnowledge, AssistantService, AssistantReport],
})
export class AssistantModule {}
