import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Role } from '../common/enum/roles.enum';
import {
  ConversationListDto,
  QuestionListDto,
  ReportRangeDto,
} from './report.dto';
import { AssistantReport } from './report.service';

/** The assistant's page in the admin panel. */
@ApiTags('Assistant')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('assistant/admin')
export class AssistantReportController {
  constructor(private readonly report: AssistantReport) {}

  @Get('status')
  @ApiOperation({ summary: 'Whether it is on, and how much of today is used' })
  status() {
    return this.report.status();
  }

  @Get('statistics')
  @ApiOperation({ summary: 'Numbers for the charts (Admin only)' })
  statistics(@Query() query: ReportRangeDto) {
    return this.report.statistics(query);
  }

  @Get('conversations')
  @ApiOperation({ summary: 'Conversations, the latest first (Admin only)' })
  conversations(@Query() query: ConversationListDto) {
    return this.report.conversations(query);
  }

  @Get('conversations/:id')
  @ApiOperation({ summary: 'One conversation with its log (Admin only)' })
  conversation(@Param('id', ParseUUIDPipe) id: string) {
    return this.report.conversation(id);
  }

  @Get('questions')
  @ApiOperation({ summary: 'The log: every question (Admin only)' })
  questions(@Query() query: QuestionListDto) {
    return this.report.questions(query);
  }
}
