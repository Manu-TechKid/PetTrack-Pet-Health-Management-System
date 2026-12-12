import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { TreatmentType } from '../../../common/enums/treatment-type.enum';
import { HealthCase } from '../../health-cases/schemas/health-case.schema';
import { Pet } from '../../pets/schemas/pet.schema';
import { User } from '../../users/schemas/user.schema';
import { TreatmentRecommendation } from './treatment-recommendation.schema';

export type TreatmentLogDocument = TreatmentLog & Document;

@Schema({ timestamps: true })
export class TreatmentLog {
    @Prop({ type: MongooseSchema.Types.ObjectId, ref: HealthCase.name, required: true })
    healthCase: MongooseSchema.Types.ObjectId;

    @Prop({ type: MongooseSchema.Types.ObjectId, ref: Pet.name, required: true })
    pet: MongooseSchema.Types.ObjectId;

    // Denormalized from the case so owner-scoped queries need no extra lookup
    @Prop({ type: MongooseSchema.Types.ObjectId, ref: User.name, required: true })
    owner: MongooseSchema.Types.ObjectId;

    @Prop({ type: MongooseSchema.Types.ObjectId, ref: User.name, required: true })
    administeredBy: MongooseSchema.Types.ObjectId;

    @Prop({ type: MongooseSchema.Types.ObjectId, ref: TreatmentRecommendation.name, default: null })
    recommendation?: MongooseSchema.Types.ObjectId | null;

    @Prop({ type: String, enum: Object.values(TreatmentType), required: true })
    type: TreatmentType;

    @Prop({ required: true, trim: true })
    treatmentGiven: string;

    @Prop({ trim: true, default: '' })
    dosage: string;

    @Prop({ trim: true, default: '' })
    notes: string;

    @Prop({ type: Date, default: Date.now })
    dateAdministered: Date;

    @Prop({ type: Date, default: null })
    nextDueDate?: Date | null;
}

export const TreatmentLogSchema = SchemaFactory.createForClass(TreatmentLog);
TreatmentLogSchema.index({ healthCase: 1 });
TreatmentLogSchema.index({ pet: 1 });
// Powers the "upcoming vaccinations" query
TreatmentLogSchema.index({ owner: 1, type: 1, nextDueDate: 1 });