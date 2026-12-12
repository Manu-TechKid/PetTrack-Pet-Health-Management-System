import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DiseasesModule } from './modules/diseases/diseases.module';
import { UsersModule } from './modules/users/users.module';
import { AuthModule } from './modules/auth/auth.module';
import { PetsModule } from './modules/pets/pets.module';
import { HealthCasesModule } from './modules/health-cases/health-cases.module';
import { TreatmentsModule } from './modules/treatments/treatments.module';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'PetTrack – Pet Health Management System',
    }),
    // LOAD .ENV FILE GLOBALLY ACROSS ALL FUTURE MODULES
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    // CONNECT TO MongoDB asynchronously using MONGO_URI FROM CONFIGSERVICE
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.get<string>('MONGO_URI'),
      }),
    }),
    DiseasesModule, // Import DiseasesModule for disease management
    UsersModule, // Import UsersModule so AuthModule can use UsersService
    AuthModule, // Import AuthModule for authentication and authorization
    PetsModule, // Import PetsModule for pet management 
    HealthCasesModule, // Import HealthCasesModule for health case management
    TreatmentsModule, // Import TreatmentsModule for treatment management
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule { }
