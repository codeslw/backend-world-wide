import { Test, TestingModule } from '@nestjs/testing';
import { ApplicationsService } from './applications.service';
import { ApplicationsRepository } from './applications.repository';
import { ProfilesService } from '../profiles/profiles.service';
import { CreateApplicationDto } from './dto/create-application.dto';
import { ApplicationStatus } from '../common/enums/application.enum';
import { Role } from '../common/enum/roles.enum';
import {
  EntityNotFoundException,
  ForbiddenActionException,
} from '../common/exceptions/app.exceptions';

describe('ApplicationsService', () => {
  let service: ApplicationsService;
  let applicationsRepository: ApplicationsRepository;
  let profilesService: ProfilesService;

  // Mock data
  const mockUser = { id: 'user1' };
  const mockProfile = { id: 'profile1', userId: 'user1' };
  const mockApplication = {
    id: 'app1',
    profileId: 'profile1',
    profile: { userId: 'user1' },
    applicationStatus: ApplicationStatus.DRAFT,
  };

  // Mock repositories
  const mockApplicationsRepository = {
    create: jest.fn(),
    findAll: jest.fn(),
    findById: jest.fn(),
    findByProfileId: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    count: jest.fn(),
    serviceSource: jest.fn(),
  };

  const mockProfilesService = {
    findByUserId: jest.fn(),
    findOne: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ApplicationsService,
        {
          provide: ApplicationsRepository,
          useValue: mockApplicationsRepository,
        },
        {
          provide: ProfilesService,
          useValue: mockProfilesService,
        },
      ],
    }).compile();

    service = module.get<ApplicationsService>(ApplicationsService);
    applicationsRepository = module.get<ApplicationsRepository>(
      ApplicationsRepository,
    );
    profilesService = module.get<ProfilesService>(ProfilesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should throw EntityNotFoundException when profile not found', async () => {
      // Arrange
      mockProfilesService.findByUserId.mockResolvedValue(null);

      const createDto = new CreateApplicationDto();

      // Act & Assert
      await expect(service.create(mockUser.id, createDto)).rejects.toThrow(
        EntityNotFoundException,
      );
    });

    const createDto = Object.assign(new CreateApplicationDto(), {
      preferredUniversity: 'uni1',
    });
    const tariff = {
      id: 't1',
      titleEn: 'Standard',
      price: 499,
      currency: 'EUR',
    };

    beforeEach(() => {
      mockProfilesService.findByUserId.mockResolvedValue(mockProfile);
      mockApplicationsRepository.create.mockResolvedValue(mockApplication);
    });

    it('applies for free when no service was chosen', async () => {
      mockApplicationsRepository.serviceSource.mockResolvedValue({
        freeApply: true,
        agencyService: { id: 's1', tariffs: [tariff] },
      });

      const result = await service.create(mockUser.id, createDto);

      expect(result.id).toBe(mockApplication.id);
      expect(mockApplicationsRepository.create).toHaveBeenCalledWith(
        mockProfile.id,
        createDto,
        expect.objectContaining({ type: 'FREE_APPLY', price: 0 }),
      );
    });

    it('says to choose a service where Free Apply is off', async () => {
      mockApplicationsRepository.serviceSource.mockResolvedValue({
        freeApply: false,
        agencyService: { id: 's1', tariffs: [tariff] },
      });

      await expect(service.create(mockUser.id, createDto)).rejects.toThrow(
        'Choose a service',
      );
      expect(mockApplicationsRepository.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('should throw EntityNotFoundException when application not found', async () => {
      // Arrange
      mockApplicationsRepository.findById.mockResolvedValue(null);

      const updateDto = {};

      // Act & Assert
      await expect(
        service.update('nonexistent-id', mockUser.id, updateDto),
      ).rejects.toThrow(EntityNotFoundException);
    });

    it('should throw ForbiddenActionException when user does not own the application', async () => {
      // Arrange
      const differentUser = { id: 'user2' };
      const mockApplicationWithDifferentOwner = {
        ...mockApplication,
        profile: { userId: 'user1' },
      };

      mockApplicationsRepository.findById.mockResolvedValue(
        mockApplicationWithDifferentOwner,
      );
      mockProfilesService.findByUserId.mockResolvedValue({
        id: 'profile2',
        userId: 'user2',
      });

      const updateDto = {};

      // Act & Assert
      await expect(
        service.update('app1', differentUser.id, updateDto),
      ).rejects.toThrow(ForbiddenActionException);
    });

    it('drops the old choice when the university changes', async () => {
      mockApplicationsRepository.findById.mockResolvedValue({
        ...mockApplication,
        preferredUniversity: 'uni1',
      });
      mockApplicationsRepository.update.mockResolvedValue(mockApplication);
      mockApplicationsRepository.serviceSource.mockResolvedValue({
        freeApply: true,
        agencyService: null,
      });
      mockProfilesService.findByUserId.mockResolvedValue(mockProfile);

      await service.update('app1', mockUser.id, {
        preferredUniversity: 'uni2',
      });
      expect(mockApplicationsRepository.update).toHaveBeenLastCalledWith(
        'app1',
        { preferredUniversity: 'uni2' },
        expect.objectContaining({ type: 'FREE_APPLY' }),
      );

      // Nothing about the university or the service: the choice stays.
      await service.update('app1', mockUser.id, { intakeYear: 2027 });
      expect(mockApplicationsRepository.update).toHaveBeenLastCalledWith(
        'app1',
        { intakeYear: 2027 },
        undefined,
      );
    });
  });

  describe('remove', () => {
    it('should throw EntityNotFoundException when application not found', async () => {
      // Arrange
      mockApplicationsRepository.findById.mockResolvedValue(null);

      // Act & Assert
      await expect(
        service.remove('nonexistent-id', mockUser.id, Role.CLIENT),
      ).rejects.toThrow(EntityNotFoundException);
    });

    it('should throw ForbiddenActionException when application is not in DRAFT status', async () => {
      // Arrange
      const submittedApplication = {
        ...mockApplication,
        applicationStatus: ApplicationStatus.SUBMITTED,
      };

      mockApplicationsRepository.findById.mockResolvedValue(
        submittedApplication,
      );
      mockProfilesService.findByUserId.mockResolvedValue(mockProfile);

      // Act & Assert
      await expect(
        service.remove('app1', mockUser.id, Role.CLIENT),
      ).rejects.toThrow(ForbiddenActionException);
    });
  });

  describe('submit', () => {
    it('should throw EntityNotFoundException when application not found', async () => {
      // Arrange
      mockApplicationsRepository.findById.mockResolvedValue(null);

      // Act & Assert
      await expect(
        service.submit('nonexistent-id', mockUser.id),
      ).rejects.toThrow(EntityNotFoundException);
    });

    it('should throw ForbiddenActionException when application is not in DRAFT status', async () => {
      // Arrange
      const submittedApplication = {
        ...mockApplication,
        applicationStatus: ApplicationStatus.SUBMITTED,
      };

      mockApplicationsRepository.findById.mockResolvedValue(
        submittedApplication,
      );
      mockProfilesService.findByUserId.mockResolvedValue(mockProfile);

      // Act & Assert
      await expect(service.submit('app1', mockUser.id)).rejects.toThrow(
        ForbiddenActionException,
      );
    });

    it('should leave a draft for the edu-crm team to approve', async () => {
      mockApplicationsRepository.findById.mockResolvedValue(mockApplication);
      mockProfilesService.findByUserId.mockResolvedValue(mockProfile);

      await expect(service.submit('app1', mockUser.id)).rejects.toThrow(
        ForbiddenActionException,
      );
      expect(mockApplicationsRepository.update).not.toHaveBeenCalled();
    });
  });
});
