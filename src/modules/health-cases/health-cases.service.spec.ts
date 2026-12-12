import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { HealthCasesService } from './health-cases.service';
import { HealthCase } from './schemas/health-case.schema';
import { PetsService } from '../pets/pets.service';
import { DiseasesService } from '../diseases/diseases.service';
import { CaseStatus } from '../../common/enums/case-status.enum';
import { UserRole } from '../../common/enums/role.enum';

describe('HealthCasesService - State Machine & RBAC', () => {
  let service: HealthCasesService;

  const ownerId = '6afd432f26d6f66d1e73af69';
  const otherOwnerId = '6afd432f26d6f66d1e73af99';
  const vetId = '6afd432f26d6f66d1e73af77';
  const adminId = '6afd432f26d6f66d1e73ad00';
  const petId = '6b11111f26d6f66d1e73aa11';
  const caseId = '6b1178e2b399bd09145ba07d';

  const mockCaseModel: any = jest.fn().mockImplementation((dto) => ({
    ...dto,
    save: jest.fn().mockResolvedValue({ ...dto, _id: caseId }),
  }));
  mockCaseModel.find = jest.fn();
  mockCaseModel.findOne = jest.fn().mockReturnValue({
    exec: jest.fn().mockResolvedValue(null),
  });
  mockCaseModel.findById = jest.fn();

  const mockPetsService = {
    findOne: jest.fn().mockImplementation((_id: string, userId: string, role: UserRole) => {
      if (role === UserRole.OWNER && userId !== ownerId) {
        return Promise.reject(new ForbiddenException('Access denied. You do not own this pet.'));
      }
      return Promise.resolve({
        _id: petId,
        owner: { _id: ownerId },
      });
    }),
  };

  const mockDiseasesService = {
    findOne: jest.fn().mockResolvedValue({ _id: '6af0700b29fbd4751917935f' }),
  };

  const mockFindById = (doc: any) => {
    mockCaseModel.findById.mockReturnValue({
      populate: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue(doc),
    });
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HealthCasesService,
        { provide: getModelToken(HealthCase.name), useValue: mockCaseModel },
        { provide: PetsService, useValue: mockPetsService },
        { provide: DiseasesService, useValue: mockDiseasesService },
      ],
    }).compile();

    service = module.get<HealthCasesService>(HealthCasesService);
    jest.clearAllMocks();
    mockCaseModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue(null),
    });
  });

  it('should create a case in REPORTED status with normalized symptoms and initial statusHistory', async () => {
    const result = await service.create(
      { petId, reportedSymptoms: [' Vomiting ', 'LETHARGY'] },
      ownerId,
      UserRole.OWNER,
    );
    expect(result.status).toBe(CaseStatus.REPORTED);
    expect(result.reportedSymptoms).toEqual(['vomiting', 'lethargy']);
    expect(result.statusHistory).toHaveLength(1);
    expect(result.statusHistory[0].status).toBe(CaseStatus.REPORTED);
  });

  it('should throw ConflictException if pet already has an active health case', async () => {
    mockCaseModel.findOne.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue({
        _id: caseId,
        status: CaseStatus.REPORTED,
      }),
    });

    await expect(
      service.create(
        { petId, reportedSymptoms: ['vomiting'] },
        ownerId,
        UserRole.OWNER,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('should block OWNER from creating a case for another owner’s pet', async () => {
    await expect(
      service.create(
        { petId, reportedSymptoms: ['vomiting'] },
        otherOwnerId,
        UserRole.OWNER,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should throw BadRequestException if an invalid (e.g. truncated) ObjectId is passed', async () => {
    await expect(
      service.findOne('6b1178e2b399bd09145ba07', ownerId, UserRole.OWNER),
    ).rejects.toThrow(BadRequestException);
  });

  it('should allow OWNER to cancel only while REPORTED', async () => {
    const mockDoc: any = {
      _id: caseId,
      owner: { _id: ownerId },
      status: CaseStatus.REPORTED,
      statusHistory: [],
      save: jest.fn().mockImplementation(() => Promise.resolve(mockDoc)),
    };
    mockFindById(mockDoc);

    const updated = await service.updateStatus(
      caseId,
      { status: CaseStatus.CANCELLED },
      ownerId,
      UserRole.OWNER,
    );
    expect(updated.status).toBe(CaseStatus.CANCELLED);
    expect(updated.statusHistory).toHaveLength(1);
  });

  it('should block OWNER from advancing a case to UNDER_EXAMINATION', async () => {
    mockFindById({
      _id: caseId,
      owner: { _id: ownerId },
      status: CaseStatus.REPORTED,
      statusHistory: [],
    });

    await expect(
      service.updateStatus(
        caseId,
        { status: CaseStatus.UNDER_EXAMINATION },
        ownerId,
        UserRole.OWNER,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should block VET from skipping stages (REPORTED -> RECOVERED)', async () => {
    mockFindById({
      _id: caseId,
      owner: { _id: ownerId },
      status: CaseStatus.REPORTED,
      statusHistory: [],
    });

    await expect(
      service.updateStatus(
        caseId,
        { status: CaseStatus.RECOVERED },
        vetId,
        UserRole.VET,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('should require suspectedDiseaseId or clinicalNotes when transitioning UNDER_EXAMINATION -> IN_TREATMENT', async () => {
    mockFindById({
      _id: caseId,
      owner: { _id: ownerId },
      status: CaseStatus.UNDER_EXAMINATION,
      clinicalNotes: '',
      suspectedDisease: null,
      statusHistory: [],
    });

    await expect(
      service.updateStatus(
        caseId,
        { status: CaseStatus.IN_TREATMENT },
        vetId,
        UserRole.VET,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('should auto-assign VET when moving REPORTED -> UNDER_EXAMINATION', async () => {
    const mockDoc: any = {
      _id: caseId,
      owner: { _id: ownerId },
      assignedVet: null,
      status: CaseStatus.REPORTED,
      statusHistory: [],
      save: jest.fn().mockImplementation(() => Promise.resolve(mockDoc)),
    };
    mockFindById(mockDoc);

    const updated = await service.updateStatus(
      caseId,
      { status: CaseStatus.UNDER_EXAMINATION, clinicalNotes: 'Initial vitals checked' },
      vetId,
      UserRole.VET,
    );
    expect(updated.status).toBe(CaseStatus.UNDER_EXAMINATION);
    expect(updated.assignedVet?.toString()).toBe(vetId);
  });

  it('should allow ADMIN to override status transitions', async () => {
    const mockDoc: any = {
      _id: caseId,
      owner: { _id: ownerId },
      status: CaseStatus.REPORTED,
      statusHistory: [],
      save: jest.fn().mockImplementation(() => Promise.resolve(mockDoc)),
    };
    mockFindById(mockDoc);

    const updated = await service.updateStatus(
      caseId,
      { status: CaseStatus.CLOSED, clinicalNotes: 'Admin override' },
      adminId,
      UserRole.ADMIN,
    );
    expect(updated.status).toBe(CaseStatus.CLOSED);
    expect(updated.statusHistory).toHaveLength(1);
  });
});
