import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import {
  ApplicationDocumentsService,
  Requester,
} from '../application-documents/application-documents.service';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ServiceActorGuard } from '../auth/guards/service-actor.guard';
import { RequirePartnerPermission } from '../common/decorators/require-partner-permission.decorator';
import { Role } from '../common/enum/roles.enum';
import { PartnerPermissionsGuard } from '../common/guards/partner-permissions.guard';
import { ApplicationRequirementsService } from './application-requirements.service';
import { DOCUMENT_TYPE_GROUPS } from './document-types';
import {
  CreateRequirementDto,
  ReviewRequirementDto,
  SubmitRequirementDto,
  UpdateRequirementDto,
} from './dto/requirement.dto';

@ApiTags('application-requirements')
@Controller('application-requirements')
// ServiceActorGuard: edu-crm's staff write and review them from there.
@UseGuards(ServiceActorGuard, JwtAuthGuard, RolesGuard, PartnerPermissionsGuard)
@ApiBearerAuth('access-token')
export class ApplicationRequirementsController {
  constructor(
    private readonly service: ApplicationRequirementsService,
    private readonly applications: ApplicationDocumentsService,
  ) {}

  private requester(req: any): Requester {
    return {
      userId: req.user.userId,
      role: req.user.role,
      student: req.studentActor,
    };
  }

  @Get()
  @Roles(Role.CLIENT, Role.PARTNER, Role.ADMIN)
  @ApiOperation({ summary: 'What the team asks of an application’s applicant' })
  @ApiQuery({ name: 'partnerApplicationId', required: false })
  @ApiQuery({ name: 'applicationId', required: false })
  list(
    @Req() req: any,
    @Query('partnerApplicationId') partnerApplicationId?: string,
    @Query('applicationId') applicationId?: string,
  ) {
    const ref = this.applications.refFromDto({
      partnerApplicationId,
      applicationId,
    });
    return this.service.list(this.requester(req), ref);
  }

  @Get('outstanding')
  @Roles(Role.CLIENT, Role.PARTNER)
  @ApiOperation({ summary: 'What still waits for me, over my applications' })
  outstanding(@Req() req: any) {
    return this.service.outstanding(this.requester(req));
  }

  @Get('document-types')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'The files that can be asked for by name' })
  documentTypes() {
    return DOCUMENT_TYPE_GROUPS;
  }

  @Post()
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Ask something of an applicant (Admin only)' })
  create(@Req() req: any, @Body() dto: CreateRequirementDto) {
    return this.service.create(this.requester(req), dto);
  }

  @Put(':id')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Change what is asked (Admin only)' })
  update(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRequirementDto,
  ) {
    return this.service.update(this.requester(req), id, dto);
  }

  @Patch(':id/review')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Approve, return or reopen (Admin only)' })
  review(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewRequirementDto,
  ) {
    return this.service.review(this.requester(req), id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a requirement and its files (Admin only)' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.remove(id);
  }

  @Post(':id/submit')
  @Roles(Role.CLIENT, Role.PARTNER)
  // Files and answers go in under the right the agency gives for documents.
  @RequirePartnerPermission('UPLOAD_DOCUMENTS')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send the answers for review' })
  submit(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitRequirementDto,
  ) {
    return this.service.submit(this.requester(req), id, dto);
  }
}
