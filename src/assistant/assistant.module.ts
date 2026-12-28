import { Module } from '@nestjs/common';
import { MatchingModule } from '../matching/matching.module';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';
import { AssistantKnowledge } from './knowledge.service';

/** The AI assistant of the website. See docs/assistant.md. */
@Module({
  imports: [MatchingModule],
  controllers: [AssistantController],
  providers: [AssistantKnowledge, AssistantService],
})
export class AssistantModule {}
