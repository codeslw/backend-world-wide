import { Injectable } from '@nestjs/common';
import {
  University,
  Country,
  City,
  UniversityProgram,
  Intake,
  Scholarship,
  AdmissionRequirement,
  Campus,
  AgencyService,
} from '@prisma/client';
import { UniversityResponseDto } from './dto/university-response.dto';
import { UniversityListItemDto } from './dto/university-list-item.dto';
import { MainUniversityResponseDto } from './dto/main-university-response.dto';
import { UniversityByProgramResponseDto } from './dto/university-by-program-response.dto';
import { ProgramDetailsDto } from './dto/university-by-program-response.dto';
import { Currency } from 'src/common/enum/currency.enum';
import { StudyLevel } from 'src/common/enum/study-level.enum';
import { UniversityType } from 'src/common/enum/university-type.enum';
import { LanguageRequirementsDto } from 'src/admission-requirements/dto/language-requirements.dto';

type UniversityWithRelations = University & {
  country?: Country;
  city?: City;
  universityPrograms?: (UniversityProgram & {
    faculty?: any;
    department?: any;
    intakes?: { intake: Intake }[];
    scholarships?: Scholarship[];
    campuses?: Campus[];
    studyLanguage?: any;
  })[];
  admissionRequirements?: AdmissionRequirement[];
  scholarships?: Scholarship[];
  campuses?: Campus[];
  agencyService?: AgencyService;
  _count?: {
    universityPrograms: number;
  };
};

type UniversityProgramWithRelations = UniversityProgram & {
  university: University & {
    country: Country;
    city: City;
  };
  faculty?: any;
  department?: any;
  intakes?: { intake: Intake }[];
  scholarships?: Scholarship[];
  campuses?: Campus[];
  studyLanguage?: any;
};

@Injectable()
export class UniversitiesMapper {
  toResponseDto(
    university: UniversityWithRelations,
    lang: string = 'uz',
  ): UniversityResponseDto {
    const langSuffix = this.getLangSuffix(lang);

    return {
      id: university.id,
      name: university.name,
      established: university.established,
      type: university.type as unknown as UniversityType,
      avgApplicationFee: university.avgApplicationFee,
      applicationFeeCurrency: university.applicationFeeCurrency as Currency,
      countryCode: university.countryCode,
      cityId: university.cityId,
      descriptionUz: university.descriptionUz,
      descriptionRu: university.descriptionRu,
      descriptionEn: university.descriptionEn,
      winterIntakeDeadline: this.formatDate(university.winterIntakeDeadline),
      autumnIntakeDeadline: this.formatDate(university.autumnIntakeDeadline),
      ranking: university.ranking,
      studentsCount: university.studentsCount,
      acceptanceRate: university.acceptanceRate,
      website: university.website,
      email: university.email,
      phone: university.phone,
      address: university.address,
      photoUrl: university.photoUrl,
      logoUrl: university.logoUrl,
      additionalPhotoUrls: university.additionalPhotoUrls,
      youtubeVideoUrl: university.youtubeVideoUrl,
      isMain: university.isMain,
      isTop: (university as any).isTop ?? false,
      freeApply: university.freeApply ?? true,
      createdAt: university.createdAt.toISOString(),
      updatedAt: university.updatedAt.toISOString(),
      universityPrograms:
        university.universityPrograms?.map((up) => ({
          id: up.id,
          // Kept for backwards compatibility with clients that still read
          // `programId`; a program is now identified by its own id.
          programId: up.id,
          slug: up.slug,
          title: up.title,
          facultyId: up.facultyId,
          faculty: this.localizeTaxonomy((up as any).faculty, langSuffix) ?? undefined,
          departmentId: up.departmentId,
          department:
            this.localizeTaxonomy((up as any).department, langSuffix) ??
            undefined,
          description: this.getLocalizedField(up, 'description', langSuffix),
          descriptionEn: up.descriptionEn,
          descriptionRu: up.descriptionRu,
          descriptionUz: up.descriptionUz,
          credits: up.credits,
          studyMode: up.studyMode,
          applicationFee: up.applicationFee,
          applicationFeeCurrency: up.applicationFeeCurrency,
          isApplicationFeeRefundable: up.isApplicationFeeRefundable,
          additionalExpenses: (up.additionalExpenses as any) || [],
          isActive: up.isActive,
          isFeatured: up.isFeatured,
          hasRollingIntakes: (up as any).hasRollingIntakes ?? false,
          tuitionFee: up.tuitionFee,
          tuitionFeeType: up.tuitionFeeType,
          tuitionFeeCurrency: up.tuitionFeeCurrency as Currency,
          studyLevel: up.studyLevel as StudyLevel,
          duration: up.duration,
          scholarshipAppliedTutionFee: up.scholarshipAppliedTutionFee,
          studyLanguage: this.getLocalizedField(
            up.studyLanguage,
            'name',
            langSuffix,
          ),
          studyLanguageId: up.studyLanguageId,
          intakes:
            up.intakes?.map((api) => ({
              id: api.intake.id,
              season: api.intake.season,
              startMonth: api.intake.startMonth,
              month: api.intake.month,
              year: api.intake.year,
              deadline: api.intake.deadline.toISOString(),
            })) || [],
          hasScholarship: up.scholarships && up.scholarships.length > 0,
          campuses: (up.campuses as any) || [],
        })) || [],
      country: this.localizeCountry(university.country, langSuffix),
      city: this.localizeCity(university.city, langSuffix),
      scholarships:
        university.scholarships?.map((s) => ({
          id: s.id,
          title: s.title,
          amount: s.amount,
          isAutoApplied: s.isAutoApplied,
          isVisible: s.isVisible,
          nationalities: s.nationalities,
          programLevels: s.programLevels,
          overview: s.overview,
          howItWorks: s.howItWorks,
          scholarshipValue: s.scholarshipValue,
          importantNotes: s.importantNotes,
          eligibilityCriteria: s.eligibilityCriteria,
          sourceUrl: s.sourceUrl,
          universityId: s.universityId,
          createdAt: s.createdAt,
          lastUpdated: s.lastUpdated,
        })) || [],
      hasScholarship: university.hasScholarship ?? false,
      hasFullScholarship: (university as any).hasFullScholarship ?? false,
      canApplyWithoutLanguageCert: (university as any).canApplyWithoutLanguageCert ?? false,
      additionalExpenses: ((university as any).additionalExpenses as any) || [],
      admissionRequirements: university.admissionRequirements?.map((req) => ({
        ...req,
        languageRequirements:
          req.languageRequirements as unknown as LanguageRequirementsDto,
      })),
      scholarshipRequirements: [],
      campuses: (university.campuses as any) || [],
      isAdmissionFeeRefundable: university.isAdmissionFeeRefundable ?? false,
      agencyService: university.agencyService
        ? {
            id: university.agencyService.id,
            nameEn: university.agencyService.nameEn,
            nameRu: university.agencyService.nameRu,
            nameUz: university.agencyService.nameUz,
            tariffs: university.agencyService.tariffs as any,
          }
        : undefined,
    };
  }

  toListItemDto(
    university: UniversityWithRelations,
    lang: string = 'uz',
  ): UniversityListItemDto {
    const langSuffix = this.getLangSuffix(lang);
    const countryName = this.getLocalizedField(
      university.country,
      'name',
      langSuffix,
    );
    const cityName = this.getLocalizedField(
      university.city,
      'name',
      langSuffix,
    );

    const programs = university.universityPrograms || [];

    let minTuitionFee = 0;
    let maxTuitionFee = 0;
    let tuitionFeeCurrency = Currency.USD;

    if (programs.length > 0) {
      const fees = programs.map((p) => Number(p.tuitionFee));
      if (fees.length > 0) {
        minTuitionFee = Math.min(...fees);
        maxTuitionFee = Math.max(...fees);
      }
      if (programs[0]?.tuitionFeeCurrency) {
        tuitionFeeCurrency = programs[0].tuitionFeeCurrency as Currency;
      }
    }

    const bachelorCount = programs.filter(
      (p) => p.studyLevel === StudyLevel.BACHELOR,
    ).length;
    const masterCount = programs.filter(
      (p) => p.studyLevel === StudyLevel.MASTER,
    ).length;
    const phdCount = programs.filter(
      (p) => p.studyLevel === StudyLevel.PHD,
    ).length;

    return {
      id: university.id,
      name: university.name,
      established: university.established,
      type: university.type as unknown as UniversityType,
      avgApplicationFee: university.avgApplicationFee,
      applicationFeeCurrency: university.applicationFeeCurrency as Currency,
      ranking: university.ranking,
      photoUrl: university.photoUrl,
      logoUrl: university.logoUrl,
      isMain: university.isMain,
      isRecommended: (university as any).isRecommended ?? false,
      isTop: (university as any).isTop ?? false,
      freeApply: university.freeApply ?? true,
      countryName: countryName || '',
      cityName: cityName || '',
      minTuitionFee,
      maxTuitionFee,
      tuitionFeeCurrency,
      bachelorCount,
      masterCount,
      phdCount,
      hasScholarship: university.hasScholarship ?? false,
      hasFullScholarship: (university as any).hasFullScholarship ?? false,
      canApplyWithoutLanguageCert: (university as any).canApplyWithoutLanguageCert ?? false,
      isAdmissionFeeRefundable: university.isAdmissionFeeRefundable ?? false,
      countryPhotoUrl: (university.country as any)?.photoUrl || undefined,
    };
  }

  toMainUniversityDto(
    university: UniversityWithRelations,
    lang: string = 'uz',
  ): MainUniversityResponseDto {
    const langSuffix = this.getLangSuffix(lang);
    const programs = university.universityPrograms || [];

    const tuitionFees = programs
      .map((p) => p.tuitionFee)
      .filter((f): f is number => typeof f === 'number' && f > 0);
    const minTuitionFee = tuitionFees.length ? Math.min(...tuitionFees) : 0;
    const maxTuitionFee = tuitionFees.length ? Math.max(...tuitionFees) : 0;
    const tuitionFeeCurrency =
      programs.find((p) => p.tuitionFeeCurrency)?.tuitionFeeCurrency ?? null;

    const bachelorCount = programs.filter(
      (p) => p.studyLevel === StudyLevel.BACHELOR,
    ).length;
    const masterCount = programs.filter(
      (p) => p.studyLevel === StudyLevel.MASTER,
    ).length;
    const phdCount = programs.filter(
      (p) => p.studyLevel === StudyLevel.PHD,
    ).length;

    return {
      id: university.id,
      name: university.name,
      country: this.localizeCountry(university.country, langSuffix),
      city: this.localizeCity(university.city, langSuffix),
      programs: programs.slice(0, 5).map((up) => ({
        programId: up.id,
        slug: up.slug,
        title: up.title || '',
        facultyId: up.facultyId,
        departmentId: up.departmentId,
        tuitionFee: up.tuitionFee,
        tuitionFeeType: up.tuitionFeeType,
        tuitionFeeCurrency: up.tuitionFeeCurrency as Currency,
        studyLevel: up.studyLevel as StudyLevel,
        intakes:
          up.intakes?.map((api) => ({
            id: api.intake.id,
            season: api.intake.season,
            startMonth: api.intake.startMonth,
            month: api.intake.month,
            year: api.intake.year,
            deadline: api.intake.deadline.toISOString(),
          })) || [],
      })),
      ranking: university.ranking,
      established: university.established,
      photoUrl: university.photoUrl,
      logoUrl: university.logoUrl,
      type: university.type,
      avgApplicationFee: university.avgApplicationFee,
      applicationFeeCurrency: university.applicationFeeCurrency,
      isAdmissionFeeRefundable: university.isAdmissionFeeRefundable,
      hasScholarship: university.hasScholarship,
      canApplyWithoutLanguageCert: (university as any).canApplyWithoutLanguageCert ?? false,
      bachelorCount,
      masterCount,
      phdCount,
      minTuitionFee,
      maxTuitionFee,
      tuitionFeeCurrency: tuitionFeeCurrency as string,
    };
  }

  toUniversityByProgramDto(
    up: UniversityProgramWithRelations,
    lang: string = 'uz',
  ): UniversityByProgramResponseDto {
    const langSuffix = this.getLangSuffix(lang);
    const university = up.university;
    return {
      universityId: university.id,
      universityName: university.name,
      established: university.established,
      type: university.type as any,
      descriptionUz: university.descriptionUz,
      descriptionRu: university.descriptionRu,
      descriptionEn: university.descriptionEn,
      ranking: university.ranking,
      studentsCount: university.studentsCount,
      acceptanceRate: university.acceptanceRate,
      website: university.website,
      email: university.email,
      phone: university.phone,
      address: university.address,
      avgApplicationFee: university.avgApplicationFee,
      applicationFeeCurrency: university.applicationFeeCurrency as Currency,
      photoUrl: university.photoUrl,
      logoUrl: university.logoUrl,
      winterIntakeDeadline: this.formatDate(university.winterIntakeDeadline),
      autumnIntakeDeadline: this.formatDate(university.autumnIntakeDeadline),
      country: this.localizeCountry(university.country, langSuffix),
      city: this.localizeCity(university.city, langSuffix),
      program: {
        id: up.id,
        programId: up.id,
        slug: up.slug,
        title: up.title || '',
        description: this.getLocalizedField(up, 'description', langSuffix),
        facultyId: up.facultyId,
        faculty: this.localizeTaxonomy(up.faculty, langSuffix) ?? undefined,
        departmentId: up.departmentId,
        department:
          this.localizeTaxonomy(up.department, langSuffix) ?? undefined,
        tuitionFee: up.tuitionFee,
        tuitionFeeType: up.tuitionFeeType,
        tuitionFeeCurrency: up.tuitionFeeCurrency as Currency,
        studyLevel: up.studyLevel as StudyLevel,
        duration: up.duration,
        scholarshipAppliedTutionFee: up.scholarshipAppliedTutionFee,
        studyLanguage: this.getLocalizedField(
          up.studyLanguage,
          'name',
          langSuffix,
        ),
        studyLanguageId: up.studyLanguageId,
        intakes:
          up.intakes?.map((api) => ({
            id: api.intake.id,
            season: api.intake.season,
            startMonth: api.intake.startMonth,
            month: api.intake.month,
            year: api.intake.year,
            deadline: api.intake.deadline.toISOString(),
          })) || [],
        hasScholarship: up.scholarships && up.scholarships.length > 0,
        scholarships:
          up.scholarships?.map((s) => ({
            id: s.id,
            title: s.title,
            amount: s.amount,
            isAutoApplied: s.isAutoApplied,
            isVisible: s.isVisible,
            nationalities: s.nationalities,
            programLevels: s.programLevels,
            overview: s.overview,
            howItWorks: s.howItWorks,
            scholarshipValue: s.scholarshipValue,
            importantNotes: s.importantNotes,
            eligibilityCriteria: s.eligibilityCriteria,
            sourceUrl: s.sourceUrl,
            universityId: s.universityId,
            createdAt: s.createdAt,
            lastUpdated: s.lastUpdated,
          })) || [],
        campuses: (up.campuses as any) || [],
      },
      hasFullScholarship: (university as any).hasFullScholarship ?? false,
      canApplyWithoutLanguageCert: (university as any).canApplyWithoutLanguageCert ?? false,
      createdAt: university.createdAt.toISOString(),
      updatedAt: university.updatedAt.toISOString(),
    };
  }

  toProgramDetailsDto(
    up: UniversityProgram & {
      faculty?: any;
      department?: any;
      scholarships?: Scholarship[];
      studyLanguage?: any;
    },
    lang: string = 'uz',
  ): ProgramDetailsDto {
    const langSuffix = this.getLangSuffix(lang);
    return {
      id: up.id,
      programId: up.id,
      slug: up.slug,
      title: up.title || '',
      description: this.getLocalizedField(up, 'description', langSuffix),
      facultyId: up.facultyId,
      faculty: this.localizeTaxonomy(up.faculty, langSuffix) ?? undefined,
      departmentId: up.departmentId,
      department: this.localizeTaxonomy(up.department, langSuffix) ?? undefined,
      tuitionFee: up.tuitionFee,
      tuitionFeeType: up.tuitionFeeType,
      tuitionFeeCurrency: up.tuitionFeeCurrency as Currency,
      studyLevel: up.studyLevel as StudyLevel,
      duration: up.duration,
      scholarshipAppliedTutionFee: up.scholarshipAppliedTutionFee,
      studyLanguage: this.getLocalizedField(
        up.studyLanguage,
        'name',
        langSuffix,
      ),
      studyLanguageId: up.studyLanguageId,
      scholarships:
        up.scholarships?.map((s) => ({
          id: s.id,
          title: s.title,
          amount: s.amount,
          isAutoApplied: s.isAutoApplied,
          isVisible: s.isVisible,
          nationalities: s.nationalities,
          programLevels: s.programLevels,
          overview: s.overview,
          howItWorks: s.howItWorks,
          scholarshipValue: s.scholarshipValue,
          importantNotes: s.importantNotes,
          eligibilityCriteria: s.eligibilityCriteria,
          sourceUrl: s.sourceUrl,
          universityId: s.universityId,
          createdAt: s.createdAt,
          lastUpdated: s.lastUpdated,
        })) || [],
      hasScholarship: up.scholarships && up.scholarships.length > 0,
    };
  }

  private getLangSuffix(lang: string): string {
    return lang.charAt(0).toUpperCase() + lang.slice(1);
  }

  private getLocalizedField(
    entity: any,
    fieldPrefix: string,
    langSuffix: string,
  ): string {
    if (!entity) return '';
    return (
      entity[`${fieldPrefix}${langSuffix}`] || entity[`${fieldPrefix}Uz`] || ''
    );
  }

  /**
   * Shapes a Faculty or Department into the response form used everywhere:
   * the localized `name`/`description` plus the raw per-locale fields the
   * admin panel edits.
   */
  private localizeTaxonomy(node: any, langSuffix: string): any {
    if (!node) return null;
    return {
      id: node.id,
      slug: node.slug,
      name: this.getLocalizedField(node, 'name', langSuffix),
      nameEn: node.nameEn,
      nameRu: node.nameRu,
      nameUz: node.nameUz,
      description: this.getLocalizedField(node, 'description', langSuffix),
      iconKey: node.iconKey ?? undefined,
      facultyId: node.facultyId ?? undefined,
      sortOrder: node.sortOrder,
    };
  }

  private localizeCountry(country: any, langSuffix: string): any {
    if (!country) return null;
    return {
      code: country.code,
      nameUz: country.nameUz,
      nameRu: country.nameRu,
      nameEn: country.nameEn,
      photoUrl: country.photoUrl,
      isMain: country.isMain ?? false,
      name: this.getLocalizedField(country, 'name', langSuffix),
      createdAt: country.createdAt || new Date(),
      updatedAt: country.updatedAt || new Date(),
    };
  }

  private localizeCity(city: any, langSuffix: string): any {
    if (!city) return null;
    return {
      id: city.id,
      nameUz: city.nameUz,
      nameRu: city.nameRu,
      nameEn: city.nameEn,
      countryCode: city.countryCode,
      name: this.getLocalizedField(city, 'name', langSuffix),
      description: this.getLocalizedField(city, 'description', langSuffix),
      createdAt: city.createdAt || new Date(),
      updatedAt: city.updatedAt || new Date(),
      country: city.country
        ? this.localizeCountry(city.country, langSuffix)
        : undefined,
    };
  }

  private formatDate(date: Date | null): string | null {
    return date ? date.toISOString().split('T')[0] : null;
  }
}
