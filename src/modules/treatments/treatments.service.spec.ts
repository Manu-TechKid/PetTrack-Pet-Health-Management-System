import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { TreatmentsService } from './treatments.service';
import { TreatmentRecommendation } from './schemas/treatment-recommendation.schema';
import { TreatmentLog } from './schemas/treatment-log.schema';
import { DiseasesService } from '../diseases/diseases.service';
import { HealthCasesService } from '../health-cases/health-cases.service';
import { PetsService } from '../pets/pets.service';
import { CaseStatus } from '../../common/enums/case-status.enum';
import { UserRole } from '../../common/enums/role.enum';
import { TreatmentType } from '../../common/enums/treatment-type.enum';

describe('TreatmentsService - Business Rules', () => {
  let service: TreatmentsService;

  const vetId = '6afd432f26d6f66d1e73af77';
  const ownerId = '6afd432f26d6f66d1e73af69';
  const diseaseId = '6b0000000000000000000d01';
  const caseId = '6b0000000000000000000c01';
  const petId = '6b11111f26d6f66d1e73aa11';

  const mockRecModel: any = jest.fn().mockImplementation((dto) => ({
    ...dto,
    save: jest.fn().mockResolvedValue({ ...dto, _id: 'rec1' }),
  }));
  mockRecModel.findById = jest.fn();
  mockRecModel.findByIdAndDelete = jest.fn();

  const mockLogModel: any = jest.fn().mockImplementation((dto) => ({
    ...dto,
    save: jest.fn().mockResolvedValue({ ...dto, _id: 'log1' }),
  }));
  mockLogModel.find = jest.fn();
  mockLogModel.findByIdAndDelete = jest.fn();

  const mockDiseasesService = {
    findOne: jest.fn().mockResolvedValue({ _id: diseaseId }),
  };
  const mockHealthCasesService = { findOne: jest.fn() };
  const mockPetsService = { findOne: jest.fn().mockResolvedValue({ _id: petId }) };

  const caseWithStatus = (status: CaseStatus) => ({
    _id: caseId,
    status,
    pet: { _id: petId },
    owner: { _id: ownerId },
  });

  const chain = (result: any[] = []) => ({
    populate: jest.fn().mockReturnThis(),
    sort: jest.fn().mockReturnThis(),
    exec: jest.fn().mockResolvedValue(result),
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TreatmentsService,
        { provide: getModelToken(TreatmentRecommendation.name), useValue: mockRecModel },
        { provide: getModelToken(TreatmentLog.name), useValue: mockLogModel },
        { provide: DiseasesService, useValue: mockDiseasesService },
        { provide: HealthCasesService, useValue: mockHealthCasesService },
        { provide: PetsService, useValue: mockPetsService },
      ],
    }).compile();

    service = module.get<TreatmentsService>(TreatmentsService);
    jest.clearAllMocks();
  });

  it('should create a recommendation after validating the disease exists', async () => {
    const result = await service.createRecommendation(
      {
        diseaseId,
        title: 'Fluid therapy',
        type: TreatmentType.MEDICATION,
        instructions: 'IV fluids for 48 hours',
      },
      vetId,
    );
    expect(mockDiseasesService.findOne).toHaveBeenCalledWith(diseaseId);
    expect(result.title).toBe('Fluid therapy');
  });

  it('should throw ConflictException for a duplicate recommendation title', async () => {
    mockRecModel.mockImplementationOnce(() => ({
      save: jest.fn().mockRejectedValue({ code: 11000 }),
    }));
    await expect(
      service.createRecommendation(
        { diseaseId, title: 'Fluid therapy', type: TreatmentType.MEDICATION, instructions: 'x' },
        vetId,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('should block logging a treatment while the case is REPORTED', async () => {
    mockHealthCasesService.findOne.mockResolvedValue(caseWithStatus(CaseStatus.REPORTED));
    await expect(
      service.createLog(
        { healthCaseId: caseId, type: TreatmentType.MEDICATION, treatmentGiven: 'Amoxicillin' },
        vetId,
        UserRole.VET,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('should log a treatment for an IN_TREATMENT case and derive pet and owner from the case', async () => {
    mockHealthCasesService.findOne.mockResolvedValue(caseWithStatus(CaseStatus.IN_TREATMENT));
    const result: any = await service.createLog(
      { healthCaseId: caseId, type: TreatmentType.MEDICATION, treatmentGiven: 'Amoxicillin' },
      vetId,
      UserRole.VET,
    );
    expect(result.pet.toString()).toBe(petId);
    expect(result.owner.toString()).toBe(ownerId);
    expect(result.administeredBy.toString()).toBe(vetId);
  });

  it('should reject nextDueDate that is not after dateAdministered', async () => {
    mockHealthCasesService.findOne.mockResolvedValue(caseWithStatus(CaseStatus.IN_TREATMENT));
    await expect(
      service.createLog(
        {
          healthCaseId: caseId,
          type: TreatmentType.VACCINATION,
          treatmentGiven: 'Rabies booster',
          dateAdministered: '2026-12-10',
          nextDueDate: '2026-12-01',
        },
        vetId,
        UserRole.VET,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('should scope upcoming vaccinations to the OWNER', async () => {
    mockLogModel.find.mockReturnValue(chain());
    await service.findUpcomingVaccinations(ownerId, UserRole.OWNER, 30);
    const filter = mockLogModel.find.mock.calls[0][0];
    expect(filter.type).toBe(TreatmentType.VACCINATION);
    expect(filter.owner).toBeDefined();
  });

  it('should NOT restrict upcoming vaccinations by owner for a VET', async () => {
    mockLogModel.find.mockReturnValue(chain());
    await service.findUpcomingVaccinations(vetId, UserRole.VET);
    const filter = mockLogModel.find.mock.calls[0][0];
    expect(filter.owner).toBeUndefined();
  });

  it('should throw NotFoundException when deleting a non-existent log', async () => {
    mockLogModel.findByIdAndDelete.mockReturnValue({
      exec: jest.fn().mockResolvedValue(null),
    });
    await expect(service.removeLog('missing')).rejects.toThrow(NotFoundException);
  });
});
