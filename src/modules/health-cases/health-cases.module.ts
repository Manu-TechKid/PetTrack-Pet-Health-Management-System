import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HealthCasesController } from './health-cases.controller';
import { HealthCasesService } from './health-cases.service';
import { HealthCase, HealthCaseSchema } from './schemas/health-case.schema';
import { PetsModule } from '../pets/pets.module';
import { DiseasesModule } from '../diseases/diseases.module';

@Module({
    imports: [
        MongooseModule.forFeature([
            { name: HealthCase.name, schema: HealthCaseSchema },
        ]),
        PetsModule,
        DiseasesModule,
    ],
    controllers: [HealthCasesController],
    providers: [HealthCasesService],
    exports: [HealthCasesService],
})
export class HealthCasesModule { }