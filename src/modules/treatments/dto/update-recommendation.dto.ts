import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateRecommendationDto } from './create-recommendation.dto';

// All fields optional; the linked disease cannot be changed after creation
export class UpdateRecommendationDto extends PartialType(
    OmitType(CreateRecommendationDto, ['diseaseId'] as const),
) { }