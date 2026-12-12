import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  TreatmentRecommendation,
  TreatmentRecommendationDocument,
} from './schemas/treatment-recommendation.schema';
import { TreatmentLog, TreatmentLogDocument } from './schemas/treatment-log.schema';
import { CreateRecommendationDto } from './dto/create-recommendation.dto';
import { UpdateRecommendationDto } from './dto/update-recommendation.dto';
import { CreateTreatmentLogDto } from './dto/create-treatment-log.dto';
import { CaseStatus } from '../../common/enums/case-status.enum';
import { UserRole } from '../../common/enums/role.enum';
import { TreatmentType } from '../../common/enums/treatment-type.enum';
import { DiseasesService } from '../diseases/diseases.service';
import { HealthCasesService } from '../health-cases/health-cases.service';
import { PetsService } from '../pets/pets.service';

// Treatments can only be recorded once a case has reached treatment
const LOGGABLE_STATUSES: CaseStatus[] = [CaseStatus.IN_TREATMENT, CaseStatus.RECOVERED];

@Injectable()
export class TreatmentsService {
  constructor(
    @InjectModel(TreatmentRecommendation.name)
    private readonly recommendationModel: Model<TreatmentRecommendationDocument>,
    @InjectModel(TreatmentLog.name)
    private readonly logModel: Model<TreatmentLogDocument>,
    private readonly diseasesService: DiseasesService,
    private readonly healthCasesService: HealthCasesService,
    private readonly petsService: PetsService,
  ) {}

  // ---------- Recommendations ----------

  async createRecommendation(
    dto: CreateRecommendationDto,
    userId: string,
  ): Promise<TreatmentRecommendation> {
    await this.diseasesService.findOne(dto.diseaseId); // 404 if disease missing

    try {
      const recommendation = new this.recommendationModel({
        disease: new Types.ObjectId(dto.diseaseId),
        title: dto.title,
        type: dto.type,
        dosage: dto.dosage ?? '',
        instructions: dto.instructions,
        createdBy: new Types.ObjectId(userId),
      });
      return await recommendation.save();
    } catch (error: any) {
      if (error.code === 11000) {
        throw new ConflictException(
          `A recommendation titled "${dto.title}" already exists for this disease`,
        );
      }
      throw error;
    }
  }

  async findByDisease(diseaseId: string): Promise<TreatmentRecommendation[]> {
    await this.diseasesService.findOne(diseaseId);

    const filter: any = { disease: new Types.ObjectId(diseaseId) };
    return this.recommendationModel.find(filter).sort({ title: 1 }).exec();
  }

  async updateRecommendation(
    id: string,
    dto: UpdateRecommendationDto,
  ): Promise<TreatmentRecommendation> {
    try {
      const updated = await this.recommendationModel
        .findByIdAndUpdate(id, dto, { new: true })
        .exec();
      if (!updated) {
        throw new NotFoundException(`Recommendation with ID "${id}" not found`);
      }
      return updated;
    } catch (error: any) {
      if (error.code === 11000) {
        throw new ConflictException('Another recommendation with that title already exists for this disease');
      }
      throw error;
    }
  }

  async removeRecommendation(id: string): Promise<{ message: string }> {
    const deleted = await this.recommendationModel.findByIdAndDelete(id).exec();
    if (!deleted) {
      throw new NotFoundException(`Recommendation with ID "${id}" not found`);
    }
    return { message: `Recommendation with ID "${id}" successfully removed` };
  }

  // ---------- Treatment & vaccination logs ----------

  async createLog(
    dto: CreateTreatmentLogDto,
    userId: string,
    userRole: UserRole,
  ): Promise<TreatmentLog> {
    // Reuses HealthCasesService: 404 if the case does not exist
    const healthCase = await this.healthCasesService.findOne(
      dto.healthCaseId,
      userId,
      userRole,
    );

    if (!LOGGABLE_STATUSES.includes(healthCase.status)) {
      throw new BadRequestException(
        `Treatments can only be logged when the case is IN_TREATMENT or RECOVERED (current status: ${healthCase.status})`,
      );
    }

    if (dto.recommendationId) {
      const recommendation = await this.recommendationModel
        .findById(dto.recommendationId)
        .exec();
      if (!recommendation) {
        throw new NotFoundException(
          `Recommendation with ID "${dto.recommendationId}" not found`,
        );
      }
    }

    const dateAdministered = dto.dateAdministered
      ? new Date(dto.dateAdministered)
      : new Date();
    const nextDueDate = dto.nextDueDate ? new Date(dto.nextDueDate) : null;

    if (nextDueDate && nextDueDate <= dateAdministered) {
      throw new BadRequestException('nextDueDate must be after dateAdministered');
    }

    // case.pet / case.owner are populated documents, so read ._id
    const petId = (healthCase.pet as any)._id ?? healthCase.pet;
    const ownerId = (healthCase.owner as any)._id ?? healthCase.owner;

    const log = new this.logModel({
      healthCase: new Types.ObjectId(dto.healthCaseId),
      pet: new Types.ObjectId(petId.toString()),
      owner: new Types.ObjectId(ownerId.toString()),
      administeredBy: new Types.ObjectId(userId),
      recommendation: dto.recommendationId
        ? new Types.ObjectId(dto.recommendationId)
        : null,
      type: dto.type,
      treatmentGiven: dto.treatmentGiven,
      dosage: dto.dosage ?? '',
      notes: dto.notes ?? '',
      dateAdministered,
      nextDueDate,
    });

    return await log.save();
  }

  async findLogsByCase(caseId: string, userId: string, userRole: UserRole) {
    // Ownership check is inherited: OWNER gets 403 for someone else's case
    await this.healthCasesService.findOne(caseId, userId, userRole);

    const filter: any = { healthCase: new Types.ObjectId(caseId) };
    return this.logModel
      .find(filter)
      .populate('administeredBy', 'name email')
      .populate('recommendation', 'title type')
      .sort({ dateAdministered: -1 })
      .exec();
  }

  async findLogsByPet(petId: string, userId: string, userRole: UserRole) {
    // PetsService.findOne enforces 404 and OWNER ownership (403)
    await this.petsService.findOne(petId, userId, userRole);

    const filter: any = { pet: new Types.ObjectId(petId) };
    return this.logModel
      .find(filter)
      .populate('administeredBy', 'name email')
      .populate('recommendation', 'title type')
      .sort({ dateAdministered: -1 })
      .exec();
  }

  async findUpcomingVaccinations(userId: string, userRole: UserRole, days?: number) {
    const now = new Date();
    const dueFilter: any = { $gte: now };

    if (days) {
      const limit = new Date(now);
      limit.setDate(limit.getDate() + days);
      dueFilter.$lte = limit;
    }

    const filter: any = {
      type: TreatmentType.VACCINATION,
      nextDueDate: dueFilter,
    };

    if (userRole === UserRole.OWNER) {
      filter.owner = new Types.ObjectId(userId);
    }

    return this.logModel
      .find(filter)
      .populate('pet', 'name species')
      .populate('owner', 'name email')
      .sort({ nextDueDate: 1 })
      .exec();
  }

  async removeLog(id: string): Promise<{ message: string }> {
    const deleted = await this.logModel.findByIdAndDelete(id).exec();
    if (!deleted) {
      throw new NotFoundException(`Treatment log with ID "${id}" not found`);
    }
    return { message: `Treatment log with ID "${id}" successfully removed` };
  }
}