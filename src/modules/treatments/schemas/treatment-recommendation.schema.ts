import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { TreatmentType } from '../../../common/enums/treatment-type.enum';
import { Disease } from '../../diseases/schemas/disease.schema';
import { User } from '../../users/schemas/user.schema';

export type TreatmentRecommendationDocument = TreatmentRecommendation & Document;

@Schema({ timestamps: true })
export class TreatmentRecommendation {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: Disease.name, required: true })
  disease: MongooseSchema.Types.ObjectId;

  @Prop({ required: true, trim: true })
  title: string;

  @Prop({ type: String, enum: Object.values(TreatmentType), required: true })
  type: TreatmentType;

  @Prop({ trim: true, default: '' })
  dosage: string;

  @Prop({ required: true, trim: true })
  instructions: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: User.name, required: true })
  createdBy: MongooseSchema.Types.ObjectId;
}

export const TreatmentRecommendationSchema =
  SchemaFactory.createForClass(TreatmentRecommendation);

// One recommendation title per disease (defined ONCE here, not also in @Prop)
TreatmentRecommendationSchema.index({ disease: 1, title: 1 }, { unique: true });