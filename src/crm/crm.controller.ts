import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
  Delete,
  Put,
  UploadedFile,
  Request,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ServiceActorGuard } from '../auth/guards/service-actor.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../common/enum/roles.enum';
import { CrmVisitorsService } from '../visitors/crm-visitors.service';
import { CrmVisitorsDto } from '../visitors/dto';
import { CrmApplicantsService } from './crm-applicants.service';
import { CrmAuthService } from './crm-auth.service';
import { CrmChatService } from './crm-chat.service';
import { CrmSendChatMessageDto } from './dto/crm-chat.dto';
import { CrmServiceGuard } from './crm-service.guard';
import { AvatarsService, CRM_PHOTO_FOLDER } from '../avatars/avatars.service';
import { PhotoUpload } from '../avatars/avatar-upload';
import { CrmDiscardPhotoDto } from './dto/crm-photo.dto';
import {
  CrmChangePasswordDto,
  CrmForgotPasswordDto,
  CrmResetPasswordDto,
  CrmVerifyDto,
} from './dto/crm-auth.dto';
import { UpdateCrmApplicantDto } from './dto/crm-applicant.dto';

/** Which kind of applicant: a partner's student or a client account. */
export enum ApplicantKind {
  partner = 'partner',
  client = 'client',
}

/** What edu-crm's backend calls (docs/student-events.md). Not a public API. */
@ApiExcludeController()
@Controller('crm')
export class CrmController {
  constructor(
    private readonly auth: CrmAuthService,
    private readonly applicants: CrmApplicantsService,
    private readonly visitors: CrmVisitorsService,
    private readonly avatars: AvatarsService,
    private readonly chats: CrmChatService,
  ) {}

  // An admin's photo belongs to their account here, wherever it is changed.

  @Put('avatars/admins/:userId')
  @UseGuards(CrmServiceGuard)
  @PhotoUpload()
  async setAdminPhoto(
    @Param('userId', ParseUUIDPipe) userId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    await this.auth.requireAdmin(userId);
    return this.avatars.setForUser(userId, file);
  }

  @Delete('avatars/admins/:userId')
  @UseGuards(CrmServiceGuard)
  async removeAdminPhoto(@Param('userId', ParseUUIDPipe) userId: string) {
    await this.auth.requireAdmin(userId);
    return this.avatars.clearForUser(userId);
  }

  // edu-crm's own staff have no account here; it only stores their photo.

  @Post('avatars')
  @UseGuards(CrmServiceGuard)
  @PhotoUpload()
  async storeStaffPhoto(@UploadedFile() file: Express.Multer.File) {
    return { avatarUrl: await this.avatars.store(file, CRM_PHOTO_FOLDER) };
  }

  @Delete('avatars')
  @UseGuards(CrmServiceGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  discardStaffPhoto(@Body() dto: CrmDiscardPhotoDto) {
    return this.avatars.discard(dto.url, CRM_PHOTO_FOLDER);
  }

  @Post('auth/verify')
  @UseGuards(CrmServiceGuard)
  @HttpCode(HttpStatus.OK)
  verify(@Body() dto: CrmVerifyDto) {
    return this.auth.verify(dto);
  }

  @Post('auth/change-password')
  @UseGuards(CrmServiceGuard)
  @HttpCode(HttpStatus.OK)
  changePassword(@Body() dto: CrmChangePasswordDto) {
    return this.auth.changePassword(dto);
  }

  @Post('auth/forgot-password')
  @UseGuards(CrmServiceGuard)
  @HttpCode(HttpStatus.OK)
  forgotPassword(@Body() dto: CrmForgotPasswordDto) {
    return this.auth.forgotPassword(dto.email);
  }

  @Post('auth/reset-password')
  @UseGuards(CrmServiceGuard)
  @HttpCode(HttpStatus.OK)
  resetPassword(@Body() dto: CrmResetPasswordDto) {
    return this.auth.resetPassword(dto);
  }

  /** Visitors of the site and their answers, in the order they changed. */
  @Get('visitors')
  @UseGuards(CrmServiceGuard)
  visitorsPage(@Query() query: CrmVisitorsDto) {
    return this.visitors.page(query);
  }

  /** The whole profile, including what is not sent over events (passport number, address). */
  @Get('applicants/:kind/:id')
  @UseGuards(ServiceActorGuard, JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  applicant(
    @Param('kind', new ParseEnumPipe(ApplicantKind)) kind: ApplicantKind,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.applicants.get(kind, id);
  }

  @Patch('applicants/:kind/:id')
  @UseGuards(ServiceActorGuard, JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  updateApplicant(
    @Param('kind', new ParseEnumPipe(ApplicantKind)) kind: ApplicantKind,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCrmApplicantDto,
  ) {
    return this.applicants.update(kind, id, dto);
  }

  // The applicant's chats on the website, read and written by the CRM team.

  @Get('applicants/:kind/:id/chats')
  @UseGuards(ServiceActorGuard, JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  applicantChats(
    @Param('kind', new ParseEnumPipe(ApplicantKind)) kind: ApplicantKind,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.chats.threads(kind, id);
  }

  @Get('applicants/:kind/:id/chats/:chatId/messages')
  @UseGuards(ServiceActorGuard, JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  chatMessages(
    @Param('kind', new ParseEnumPipe(ApplicantKind)) kind: ApplicantKind,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('chatId', ParseUUIDPipe) chatId: string,
  ) {
    return this.chats.messages(kind, id, chatId);
  }

  @Post('applicants/:kind/:id/chats/messages')
  @UseGuards(ServiceActorGuard, JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  sendChatMessage(
    @Param('kind', new ParseEnumPipe(ApplicantKind)) kind: ApplicantKind,
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req,
    @Body() dto: CrmSendChatMessageDto,
  ) {
    return this.chats.send(kind, id, req.user.userId, dto);
  }
}
