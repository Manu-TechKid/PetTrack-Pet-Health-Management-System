import {
    IsDateString,
    IsEnum,
    IsMongoId,
    IsNotEmpty,
    IsOptional,
    IsString,
} from 'class-validator';
import { TreatmentType } from '../../../common/enums/treatment-type.enum';

export class CreateTreatmentLogDto {
    @IsMongoId({ message: 'healthCaseId must be a valid MongoDB ObjectId' })
    healthCaseId: string;

    @IsMongoId({ message: 'recommendationId must be a valid MongoDB ObjectId' })
    @IsOptional()
    recommendationId?: string;

    @IsEnum(TreatmentType, {
        message: 'type must be MEDICATION, VACCINATION, PROCEDURE, or CARE_PLAN',
    })
    type: TreatmentType;

    @IsString()
    @IsNotEmpty()
    treatmentGiven: string;

    @IsString()
    @IsOptional()
    dosage?: string;

    @IsString()
    @IsOptional()
    notes?: string;

    @IsDateString({}, { message: 'dateAdministered must be an ISO date (YYYY-MM-DD)' })
    @IsOptional()
    dateAdministered?: string;

    @IsDateString({}, { message: 'nextDueDate must be an ISO date (YYYY-MM-DD)' })
    @IsOptional()
    nextDueDate?: string;
}