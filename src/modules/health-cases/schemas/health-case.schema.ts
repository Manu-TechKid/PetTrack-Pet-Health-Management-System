import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { CaseStatus } from '../../../common/enums/case-status.enum';
import { Pet } from '../../pets/schemas/pet.schema';
import { User } from '../../users/schemas/user.schema';
import { Disease } from '../../diseases/schemas/disease.schema';

export type HealthCaseDocument = HealthCase & Document;

@Schema({ _id: false })
export class StatusHistoryEntry {
  @Prop({ type: String, enum: Object.values(CaseStatus), required: true })
  status: CaseStatus;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: User.name, required: true })
  changedBy: MongooseSchema.Types.ObjectId;

  @Prop({ trim: true, default: '' })
  note?: string;

  @Prop({ type: Date, default: Date.now })
  changedAt: Date;
}

@Schema({ timestamps: true })
export class HealthCase {
  // Links to Pet, Owner, Assigned Vet, and optional Suspected Disease
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: Pet.name, required: true })
  pet: MongooseSchema.Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: User.name, required: true })
  owner: MongooseSchema.Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: User.name, default: null })
  assignedVet?: MongooseSchema.Types.ObjectId | null;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: Disease.name, default: null })
  suspectedDisease?: MongooseSchema.Types.ObjectId | null;

  @Prop({ type: [String], required: true })
  reportedSymptoms: string[];

  @Prop({ trim: true, default: '' })
  clinicalNotes: string;

  @Prop({
    type: String,
    enum: Object.values(CaseStatus),
    default: CaseStatus.REPORTED,
  })
  status: CaseStatus;

  // Embedded Audit Trail: tracks every status change, who made it, and when
  @Prop({ type: [StatusHistoryEntry], default: [] })
  statusHistory: StatusHistoryEntry[];
}

export const HealthCaseSchema = SchemaFactory.createForClass(HealthCase);
HealthCaseSchema.index({ owner: 1, status: 1 });
HealthCaseSchema.index({ pet: 1 });