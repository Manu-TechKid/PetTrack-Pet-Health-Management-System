import {
    ArrayMinSize,
    IsArray,
    IsMongoId,
    IsOptional,
    IsString,
} from 'class-validator';

export class CreateHealthCaseDto {
    @IsMongoId({ message: 'petId must be a valid MongoDB ObjectId' })
    petId: string;

    @IsArray()
    @ArrayMinSize(1, { message: 'Provide at least one reported symptom' })
    @IsString({ each: true })
    reportedSymptoms: string[];

    @IsMongoId({ message: 'suspectedDiseaseId must be a valid MongoDB ObjectId' })
    @IsOptional()
    suspectedDiseaseId?: string;

    @IsString()
    @IsOptional()
    clinicalNotes?: string;
}