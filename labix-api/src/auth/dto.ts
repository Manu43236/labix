import { IsEmail, IsString, Matches, MinLength } from 'class-validator';

export class AdminLoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(6)
  password!: string;
}

export class LabLoginDto {
  @IsString()
  @Matches(/^[A-Za-z0-9]{6}$/, { message: 'lab code must be 6 characters' })
  tenantCode!: string;

  @IsString()
  @Matches(/^[0-9]{10}$/, { message: 'mobile must be 10 digits' })
  mobile!: string;

  @IsString()
  @Matches(/^[0-9]{4}$/, { message: 'PIN must be exactly 4 digits' })
  pin!: string;
}
