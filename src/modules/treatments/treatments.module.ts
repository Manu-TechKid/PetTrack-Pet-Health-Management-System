import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TreatmentsController } from './treatments.controller';
import { TreatmentsService } from './treatments.service';
import {
    TreatmentRecommendation,
    TreatmentRecommendationSchema,
} from './schemas/treatment-recommendation.schema';
import { TreatmentLog, TreatmentLogSchema } from './schemas/treatment-log.schema';
import { DiseasesModule } from '../diseases/diseases.module';
import { HealthCasesModule } from '../health-cases/health-cases.module';
import { PetsModule } from '../pets/pets.module';

@Module({
    imports: [
        MongooseModule.forFeature([
            { name: TreatmentRecommendation.name, schema: TreatmentRecommendationSchema },
            { name: TreatmentLog.name, schema: TreatmentLogSchema },
        ]),
        DiseasesModule,
        HealthCasesModule,
        PetsModule,
    ],
    controllers: [TreatmentsController],
    providers: [TreatmentsService],
    exports: [TreatmentsService],
})
export class TreatmentsModule { }