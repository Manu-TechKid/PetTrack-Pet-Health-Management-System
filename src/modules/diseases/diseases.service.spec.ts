import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { DiseasesService } from './diseases.service';
import { Disease } from './schemas/disease.schema';
import { PetSpecies } from '../../common/enums/species.enum';
import { RiskLevel } from '../../common/enums/risk-level.enum';

describe('DiseasesService - Symptom Checker Business Rules', () => {
  let service: DiseasesService;

  const mockDiseases = [
    {
      name: 'Canine Parvovirus',
      affectedSpecies: [PetSpecies.DOG],
      symptoms: ['vomiting', 'severe diarrhea', 'lethargy', 'loss of appetite', 'fever'],
      riskLevel: RiskLevel.HIGH,
    },
    {
      name: 'Kennel Cough',
      affectedSpecies: [PetSpecies.DOG],
      symptoms: ['coughing', 'sneezing', 'runny nose', 'loss of appetite', 'lethargy'],
      riskLevel: RiskLevel.MEDIUM,
    },
  ];

  const mockDiseaseModel = {
    find: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(mockDiseases),
    }),
    findByIdAndUpdate: jest.fn(),
    findByIdAndDelete: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DiseasesService,
        {
          provide: getModelToken(Disease.name),
          useValue: mockDiseaseModel,
        },
      ],
    }).compile();

    service = module.get<DiseasesService>(DiseasesService);
  });

  it('should calculate match confidence percentage correctly: (matched / total) * 100', async () => {
    const result = await service.checkSymptoms({
      species: PetSpecies.DOG,
      symptoms: ['vomiting', 'lethargy', 'loss of appetite'],
    });

    const parvo = result.matches.find((m) => m.disease === 'Canine Parvovirus');
    expect(parvo).toBeDefined();
    expect(parvo?.matchConfidence).toBe(60);

    const cough = result.matches.find((m) => m.disease === 'Kennel Cough');
    expect(cough).toBeDefined();
    expect(cough?.matchConfidence).toBe(40);
  });

  it('should sort results in descending order of match confidence', async () => {
    const result = await service.checkSymptoms({
      species: PetSpecies.DOG,
      symptoms: ['vomiting', 'lethargy', 'loss of appetite'],
    });

    expect(result.matches[0].disease).toBe('Canine Parvovirus');
    expect(result.matches[1].disease).toBe('Kennel Cough');
  });

  it('should provide prompt veterinary triage guidance for HIGH risk conditions', async () => {
    const result = await service.checkSymptoms({
      species: PetSpecies.DOG,
      symptoms: ['vomiting'],
    });

    const highRiskMatch = result.matches.find((m) => m.riskLevel === RiskLevel.HIGH);
    expect(highRiskMatch?.triageGuidance).toBe('Arrange a veterinary examination promptly.');
  });

  it('should update a disease description and normalize updated symptoms', async () => {
    const updatedDoc = {
      ...mockDiseases[0],
      description: 'Updated viral description',
      symptoms: ['vomiting', 'fever'],
    };
    mockDiseaseModel.findByIdAndUpdate.mockReturnValue({
      exec: jest.fn().mockResolvedValue(updatedDoc),
    });

    const result = await service.update('disease123', {
      description: 'Updated viral description',
      symptoms: [' Vomiting ', 'FEVER'],
    });

    expect(mockDiseaseModel.findByIdAndUpdate).toHaveBeenCalledWith(
      'disease123',
      {
        description: 'Updated viral description',
        symptoms: ['vomiting', 'fever'],
      },
      { new: true },
    );
    expect(result.description).toBe('Updated viral description');
  });

  it('should throw NotFoundException when updating a non-existent disease', async () => {
    mockDiseaseModel.findByIdAndUpdate.mockReturnValue({
      exec: jest.fn().mockResolvedValue(null),
    });

    await expect(
      service.update('missingId', { description: 'Updated' }),
    ).rejects.toThrow(NotFoundException);
  });

  it('should throw ConflictException when updating to a duplicate disease name', async () => {
    mockDiseaseModel.findByIdAndUpdate.mockReturnValue({
      exec: jest.fn().mockRejectedValue({ code: 11000 }),
    });

    await expect(
      service.update('disease123', { name: 'Kennel Cough' }),
    ).rejects.toThrow(ConflictException);
  });

  it('should delete a disease record by ID', async () => {
    mockDiseaseModel.findByIdAndDelete.mockReturnValue({
      exec: jest.fn().mockResolvedValue(mockDiseases[0]),
    });

    const result = await service.remove('disease123');
    expect(result.message).toContain('successfully removed');
  });

  it('should throw NotFoundException when deleting a non-existent disease', async () => {
    mockDiseaseModel.findByIdAndDelete.mockReturnValue({
      exec: jest.fn().mockResolvedValue(null),
    });

    await expect(service.remove('missingId')).rejects.toThrow(NotFoundException);
  });
});
