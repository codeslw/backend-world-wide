import { Module } from '@nestjs/common';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { UsersRepository } from './users.repository';
import { ProfilesModule } from '../profiles/profiles.module';
import { AvatarsModule } from '../avatars/avatars.module';

@Module({
  imports: [ProfilesModule, AvatarsModule],
  controllers: [UsersController],
  providers: [UsersService, UsersRepository],
  exports: [UsersService],
})
export class UsersModule {}
