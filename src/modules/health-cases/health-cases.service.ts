import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { HealthCase, HealthCaseDocument } from './schemas/health-case.schema';
import { CreateHealthCaseDto } from './dto/create-health-case.dto';
import { UpdateCaseStatusDto } from './dto/update-case-status.dto';
import { CaseStatus } from '../../common/enums/case-status.enum';
import { UserRole } from '../../common/enums/role.enum';
import { PetsService } from '../pets/pets.service';
import { DiseasesService } from '../diseases/diseases.service';

// Finite State Machine transition map (matches Spec Section 8)
const ALLOWED_TRANSITIONS: Record<CaseStatus, CaseStatus[]> = {
    [CaseStatus.REPORTED]: [CaseStatus.UNDER_EXAMINATION, CaseStatus.CANCELLED],
    [CaseStatus.UNDER_EXAMINATION]: [CaseStatus.IN_TREATMENT],
    [CaseStatus.IN_TREATMENT]: [CaseStatus.RECOVERED, CaseStatus.CLOSED],
    [CaseStatus.RECOVERED]: [CaseStatus.CLOSED],
    [CaseStatus.CLOSED]: [],
    [CaseStatus.CANCELLED]: [],
};

@Injectable()
export class HealthCasesService {
    constructor(
        @InjectModel(HealthCase.name)
        private readonly healthCaseModel: Model<HealthCaseDocument>,
        private readonly petsService: PetsService,
        private readonly diseasesService: DiseasesService,
    ) { }

    // 1. Create a new Health Case
    async create(
        dto: CreateHealthCaseDto,
        userId: string,
        userRole: UserRole,
    ): Promise<HealthCase> {
        // Reuses PetsService.findOne: checks pet exists (404) & OWNER ownership (403)
        const pet = await this.petsService.findOne(dto.petId, userId, userRole);

        // Prevent duplicate active cases for the same pet
        const activeFilter: any = {
            pet: new Types.ObjectId(dto.petId),
            status: {
                $in: [
                    CaseStatus.REPORTED,
                    CaseStatus.UNDER_EXAMINATION,
                    CaseStatus.IN_TREATMENT,
                ],
            },
        };
        const activeCase = await this.healthCaseModel.findOne(activeFilter).exec();
        if (activeCase) {
            throw new ConflictException(
                `This pet already has an active health case (ID: "${activeCase._id}", status: ${activeCase.status}). Resolve or cancel it before opening a new one.`,
            );
        }

        if (dto.suspectedDiseaseId) {
            await this.diseasesService.findOne(dto.suspectedDiseaseId);
        }

        const petOwnerId = (pet.owner as any)._id
            ? (pet.owner as any)._id.toString()
            : pet.owner.toString();

        const newCase = new this.healthCaseModel({
            pet: new Types.ObjectId(dto.petId),
            owner: new Types.ObjectId(petOwnerId),
            assignedVet:
                userRole === UserRole.VET ? new Types.ObjectId(userId) : null,
            suspectedDisease: dto.suspectedDiseaseId
                ? new Types.ObjectId(dto.suspectedDiseaseId)
                : null,
            reportedSymptoms: dto.reportedSymptoms.map((s: string) =>
                s.trim().toLowerCase(),
            ),
            clinicalNotes: dto.clinicalNotes || '',
            status: CaseStatus.REPORTED,
            statusHistory: [
                {
                    status: CaseStatus.REPORTED,
                    changedBy: new Types.ObjectId(userId),
                    note: 'Case reported',
                    changedAt: new Date(),
                },
            ],
        });

        return await newCase.save();
    }

    // 2. List Health Cases (Scoped by role)
    async findAll(
        userId: string,
        userRole: UserRole,
        status?: CaseStatus,
    ): Promise<HealthCase[]> {
        const query: any = {};

        if (userRole === UserRole.OWNER) {
            query.owner = new Types.ObjectId(userId);
        }

        if (status) {
            query.status = status;
        }

        return this.healthCaseModel
            .find(query)
            .populate('pet', 'name species breed')
            .populate('owner', 'name email')
            .populate('assignedVet', 'name email')
            .populate('suspectedDisease', 'name riskLevel')
            .sort({ createdAt: -1 })
            .exec();
    }

    // 3. Get Single Health Case (with ownership check)
    async findOne(
        id: string,
        userId: string,
        userRole: UserRole,
    ): Promise<HealthCaseDocument> {
        if (!Types.ObjectId.isValid(id)) {
            throw new BadRequestException(`Invalid health case ID "${id}"`);
        }

        const healthCase = await this.healthCaseModel
            .findById(id)
            .populate('pet', 'name species breed allergies')
            .populate('owner', 'name email phone')
            .populate('assignedVet', 'name email')
            .populate('suspectedDisease', 'name riskLevel symptoms')
            .exec();

        if (!healthCase) {
            throw new NotFoundException(`Health case with ID "${id}" not found`);
        }

        if (
            userRole === UserRole.OWNER &&
            (healthCase.owner as any)._id.toString() !== userId
        ) {
            throw new ForbiddenException(
                'Access denied. You do not own this health case.',
            );
        }

        return healthCase;
    }

    // 4. Advance or Override Case Status (State Machine + Spec Section 8 Guards)
    async updateStatus(
        id: string,
        dto: UpdateCaseStatusDto,
        userId: string,
        userRole: UserRole,
    ): Promise<HealthCase> {
        const healthCase = await this.findOne(id, userId, userRole);
        const currentStatus = healthCase.status;
        const targetStatus = dto.status;

        // Guard 1: OWNER can only cancel while REPORTED (before a vet accepts)
        if (userRole === UserRole.OWNER) {
            if (
                targetStatus !== CaseStatus.CANCELLED ||
                currentStatus !== CaseStatus.REPORTED
            ) {
                throw new ForbiddenException(
                    'Owners can only cancel a case while it is REPORTED and before a vet accepts it.',
                );
            }
        }

        // Guard 2: Enforce valid state transitions for non-ADMIN roles
        if (userRole !== UserRole.ADMIN) {
            const allowedNext = ALLOWED_TRANSITIONS[currentStatus] || [];
            if (!allowedNext.includes(targetStatus)) {
                throw new BadRequestException(
                    `Invalid status transition from ${currentStatus} to ${targetStatus}. Allowed: ${allowedNext.join(', ') || 'None (terminal state)'}`,
                );
            }
        }

        // Guard 3 (Spec Section 8): UNDER_EXAMINATION -> IN_TREATMENT requires
        // at least one provisional disease ID or a clinical note
        if (targetStatus === CaseStatus.IN_TREATMENT) {
            const hasDisease = Boolean(
                dto.suspectedDiseaseId || healthCase.suspectedDisease,
            );
            const hasNote = Boolean(
                (dto.clinicalNotes ?? healthCase.clinicalNotes)?.trim(),
            );
            if (!hasDisease && !hasNote) {
                throw new BadRequestException(
                    'Transitioning to IN_TREATMENT requires a suspectedDiseaseId or clinicalNotes.',
                );
            }
        }

        if (dto.suspectedDiseaseId) {
            await this.diseasesService.findOne(dto.suspectedDiseaseId);
            healthCase.suspectedDisease = new Types.ObjectId(
                dto.suspectedDiseaseId,
            ) as any;
        }

        // Auto-assign VET when accepting a REPORTED case into UNDER_EXAMINATION
        if (
            userRole === UserRole.VET &&
            targetStatus === CaseStatus.UNDER_EXAMINATION &&
            !healthCase.assignedVet
        ) {
            healthCase.assignedVet = new Types.ObjectId(userId) as any;
        }

        if (userRole === UserRole.ADMIN && dto.assignedVetId) {
            healthCase.assignedVet = new Types.ObjectId(dto.assignedVetId) as any;
        }

        if (dto.clinicalNotes !== undefined) {
            healthCase.clinicalNotes = dto.clinicalNotes;
        }

        healthCase.status = targetStatus;
        healthCase.statusHistory.push({
            status: targetStatus,
            changedBy: new Types.ObjectId(userId) as any,
            note: dto.clinicalNotes || `Status changed to ${targetStatus}`,
            changedAt: new Date(),
        });

        return await healthCase.save();
    }
}