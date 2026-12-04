import { IsEnum, IsMongoId, IsOptional, IsString } from 'class-validator';
import { CaseStatus } from '../../../common/enums/case-status.enum';

export class UpdateCaseStatusDto {
    @IsEnum(CaseStatus, {
        message:
            'Status must be REPORTED, UNDER_EXAMINATION, IN_TREATMENT, RECOVERED, CLOSED, or CANCELLED',
    })
    status: CaseStatus;

    @IsString()
    @IsOptional()
    clinicalNotes?: string;

    @IsMongoId({ message: 'assignedVetId must be a valid MongoDB ObjectId' })
    @IsOptional()
    assignedVetId?: string;

    @IsMongoId({ message: 'suspectedDiseaseId must be a valid MongoDB ObjectId' })
    @IsOptional()
    suspectedDiseaseId?: string;
}