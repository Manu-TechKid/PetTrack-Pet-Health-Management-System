import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { TreatmentsService } from './treatments.service';
import { CreateRecommendationDto } from './dto/create-recommendation.dto';
import { UpdateRecommendationDto } from './dto/update-recommendation.dto';
import { CreateTreatmentLogDto } from './dto/create-treatment-log.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '../../common/enums/role.enum';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('treatments')
export class TreatmentsController {
  constructor(private readonly treatmentsService: TreatmentsService) {}

  /** POST /treatments/recommendations - Access: VET, ADMIN */
  @Roles(UserRole.VET, UserRole.ADMIN)
  @Post('recommendations')
  createRecommendation(
    @Body() dto: CreateRecommendationDto,
    @CurrentUser('userId') userId: string,
  ) {
    return this.treatmentsService.createRecommendation(dto, userId);
  }

  /** GET /treatments/disease/:diseaseId - Access: all authenticated users */
  @Get('disease/:diseaseId')
  findByDisease(@Param('diseaseId') diseaseId: string) {
    return this.treatmentsService.findByDisease(diseaseId);
  }

  /** PATCH /treatments/recommendations/:id - Access: ADMIN */
  @Roles(UserRole.ADMIN)
  @Patch('recommendations/:id')
  updateRecommendation(
    @Param('id') id: string,
    @Body() dto: UpdateRecommendationDto,
  ) {
    return this.treatmentsService.updateRecommendation(id, dto);
  }

  /** DELETE /treatments/recommendations/:id - Access: ADMIN */
  @Roles(UserRole.ADMIN)
  @Delete('recommendations/:id')
  removeRecommendation(@Param('id') id: string) {
    return this.treatmentsService.removeRecommendation(id);
  }

  /** POST /treatments/logs - Access: VET, ADMIN */
  @Roles(UserRole.VET, UserRole.ADMIN)
  @Post('logs')
  createLog(
    @Body() dto: CreateTreatmentLogDto,
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') userRole: UserRole,
  ) {
    return this.treatmentsService.createLog(dto, userId, userRole);
  }

  /** GET /treatments/logs/upcoming-vaccinations?days=30 - OWNER sees own only */
  @Get('logs/upcoming-vaccinations')
  upcomingVaccinations(
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') userRole: UserRole,
    @Query('days', new ParseIntPipe({ optional: true })) days?: number,
  ) {
    return this.treatmentsService.findUpcomingVaccinations(userId, userRole, days);
  }

  /** GET /treatments/logs/case/:caseId - OWNER: own cases only */
  @Get('logs/case/:caseId')
  logsByCase(
    @Param('caseId') caseId: string,
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') userRole: UserRole,
  ) {
    return this.treatmentsService.findLogsByCase(caseId, userId, userRole);
  }

  /** GET /treatments/logs/pet/:petId - OWNER: own pets only */
  @Get('logs/pet/:petId')
  logsByPet(
    @Param('petId') petId: string,
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') userRole: UserRole,
  ) {
    return this.treatmentsService.findLogsByPet(petId, userId, userRole);
  }

  /** DELETE /treatments/logs/:id - Access: ADMIN */
  @Roles(UserRole.ADMIN)
  @Delete('logs/:id')
  removeLog(@Param('id') id: string) {
    return this.treatmentsService.removeLog(id);
  }
}