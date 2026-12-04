import {
    Body,
    Controller,
    Get,
    Param,
    Patch,
    Post,
    Query,
    UseGuards,
} from '@nestjs/common';
import { HealthCasesService } from './health-cases.service';
import { CreateHealthCaseDto } from './dto/create-health-case.dto';
import { UpdateCaseStatusDto } from './dto/update-case-status.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '../../common/enums/role.enum';
import { CaseStatus } from '../../common/enums/case-status.enum';

@UseGuards(JwtAuthGuard)
@Controller('health-cases')
export class HealthCasesController {
    constructor(private readonly healthCasesService: HealthCasesService) { }

    @Post()
    create(
        @Body() dto: CreateHealthCaseDto,
        @CurrentUser('userId') userId: string,
        @CurrentUser('role') userRole: UserRole,
    ) {
        return this.healthCasesService.create(dto, userId, userRole);
    }

    @Get()
    findAll(
        @CurrentUser('userId') userId: string,
        @CurrentUser('role') userRole: UserRole,
        @Query('status') status?: CaseStatus,
    ) {
        return this.healthCasesService.findAll(userId, userRole, status);
    }

    @Get(':id')
    findOne(
        @Param('id') id: string,
        @CurrentUser('userId') userId: string,
        @CurrentUser('role') userRole: UserRole,
    ) {
        return this.healthCasesService.findOne(id, userId, userRole);
    }

    @Patch(':id/status')
    updateStatus(
        @Param('id') id: string,
        @Body() dto: UpdateCaseStatusDto,
        @CurrentUser('userId') userId: string,
        @CurrentUser('role') userRole: UserRole,
    ) {
        return this.healthCasesService.updateStatus(id, dto, userId, userRole);
    }
}