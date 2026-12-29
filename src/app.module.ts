import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { AppThrottlerGuard } from './common/guards/app-throttler.guard';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { PrismaService } from './db/prisma.service';
import { DbModule } from './db/db.module';
import { CountriesModule } from './countries/countries.module';
import { CitiesModule } from './cities/cities.module';
import { CommonModule } from './common/common.module';
import { UniversitiesModule } from './universities/universities.module';
import { DigitalOceanService } from './digital-ocean/digital-ocean.service';
import { DigitalOceanModule } from './digital-ocean/digital-ocean.module';
import { IntakesModule } from './intakes/intakes.module';
import { FilesModule } from './files/files.module';
import { ChatModule } from './chat/chat.module';
import { CatalogModule } from './catalog/catalog.module';
import { FacultiesModule } from './faculties/faculties.module';
import { DepartmentsModule } from './departments/departments.module';
import { UniversityProgramsModule } from './university-programs/university-programs.module';
import { ProfilesModule } from './profiles/profiles.module';
import { ApplicationsModule } from './applications/applications.module';
import { MiniApplicationsModule } from './modules/mini-applications.module';
import { ValidityModule } from './validity/validity.module';
import { StatisticsModule } from './statistics/statistics.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ScholarshipsModule } from './scholarships/scholarships.module';
import { AdmissionRequirementsModule } from './admission-requirements/admission-requirements.module';
import { CampusesModule } from './campuses/campuses.module';
import { CacheModule } from '@nestjs/cache-manager';

import { AgencyServicesModule } from './agency-services/agency-services.module';
import { PartnerStudentsModule } from './partner-students/partner-students.module';
import { PartnerApplicationsModule } from './partner-applications/partner-applications.module';
import { StudentDocumentsModule } from './student-documents/student-documents.module';
import { ApplicationProcessModule } from './application-process/application-process.module';
import { ApplicationDocumentsModule } from './application-documents/application-documents.module';
import { StudyLanguagesModule } from './study-languages/study-languages.module';
import { ReviewsModule } from './reviews/reviews.module';
import { PartnerOrganizationsModule } from './partner-organizations/partner-organizations.module';
import { PartnerMembersModule } from './partner-members/partner-members.module';
import { PartnerCompanyModule } from './partner-company/partner-company.module';
import { PartnerAuditModule } from './partner-audit/partner-audit.module';
import { SiteSettingsModule } from './site-settings/site-settings.module';
import { AboutModule } from './about/about.module';
import { CurrenciesModule } from './currencies/currencies.module';
import { AccreditationsModule } from './accreditations/accreditations.module';
import { RankingOrganizationsModule } from './ranking-organizations/ranking-organizations.module';
import { UniversityAccreditationsModule } from './university-accreditations/university-accreditations.module';
import { MailModule } from './mail/mail.module';
import { OurServicesModule } from './our-services/our-services.module';
import { CatalogEventsModule } from './catalog-events/catalog-events.module';
import { CrmEventsModule } from './crm-events/crm-events.module';
import { CrmModule } from './crm/crm.module';
import { MatchingModule } from './matching/matching.module';
import { VisitorsModule } from './visitors/visitors.module';
import { AssistantModule } from './assistant/assistant.module';
import { ApplicationRequirementsModule } from './application-requirements/application-requirements.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    CacheModule.register({ isGlobal: true, ttl: 600000 }), // 10 minutes default TTL
    ThrottlerModule.forRoot([{
      ttl: 60000,   // 1 minute window
      limit: 100,   // 100 requests per minute
    }]),
    CommonModule,
    MailModule,
    AuthModule,
    UsersModule,
    ProfilesModule,
    CountriesModule,
    CitiesModule,
    UniversitiesModule,
    FacultiesModule,
    DepartmentsModule,
    UniversityProgramsModule,
    AgencyServicesModule,
    DigitalOceanModule,
    FilesModule,
    ChatModule,
    CatalogModule,
    ApplicationsModule,
    MiniApplicationsModule,
    ValidityModule,
    StatisticsModule,
    NotificationsModule,
    IntakesModule,
    ScholarshipsModule,
    AdmissionRequirementsModule,
    CampusesModule,
    PartnerStudentsModule,
    PartnerApplicationsModule,
    StudentDocumentsModule,
    ApplicationProcessModule,
    ApplicationDocumentsModule,
    ApplicationRequirementsModule,
    StudyLanguagesModule,
    ReviewsModule,
    PartnerOrganizationsModule,
    PartnerMembersModule,
    PartnerCompanyModule,
    PartnerAuditModule,
    SiteSettingsModule,
    AboutModule,
    CurrenciesModule,
    AccreditationsModule,
    RankingOrganizationsModule,
    UniversityAccreditationsModule,
    OurServicesModule,
    CatalogEventsModule,
    CrmEventsModule,
    CrmModule,
    MatchingModule,
    VisitorsModule,
    AssistantModule,
    DbModule,
  ],

  providers: [
    DigitalOceanService,
    // ThrottlerModule was configured but never enforced — without a global
    // guard the per-route @Throttle decorators on the auth OTP endpoints are
    // inert. Registering it activates the module's existing 100/min default
    // alongside the tighter per-route limits.
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
  ],
  controllers: [],
})
export class AppModule {}
