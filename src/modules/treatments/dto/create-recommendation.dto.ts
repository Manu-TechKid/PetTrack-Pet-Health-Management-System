import { IsEnum, IsMongoId, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { TreatmentType } from '../../../common/enums/treatment-type.enum';

export class CreateRecommendationDto {
    @IsMongoId({ message: 'diseaseId must be a valid MongoDB ObjectId' })
    diseaseId: string;

    @IsString()
    @IsNotEmpty()
    title: string;

    @IsEnum(TreatmentType, {
        message: 'type must be MEDICATION, VACCINATION, PROCEDURE, or CARE_PLAN',
    })
    type: TreatmentType;

    @IsString()
    @IsOptional()
    dosage?: string;

    @IsString()
    @IsNotEmpty()
    instructions: string;
}