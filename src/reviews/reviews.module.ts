import { Module } from '@nestjs/common';
import { ReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';
import { DigitalOceanModule } from '../digital-ocean/digital-ocean.module';

@Module({
  imports: [DigitalOceanModule],
  controllers: [ReviewsController],
  providers: [ReviewsService],
})
export class ReviewsModule {}
