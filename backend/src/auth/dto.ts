import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { Role } from '../common/enums';

export class LoginDto {
  @ApiProperty({ example: 's.achebe' })
  @IsString()
  username!: string;

  @ApiProperty({ example: 'SentraDemo!2026' })
  @IsString()
  password!: string;
}

export class RegisterDto {
  @IsString()
  username!: string;

  @IsEmail()
  email!: string;

  @IsString()
  displayName!: string;

  @IsString()
  @MinLength(10)
  password!: string;

  @IsOptional()
  @IsEnum(Role)
  role?: Role;
}
