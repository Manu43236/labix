import { IsEmail, IsString, Length, Matches, MinLength } from 'class-validator';

export class AdminLoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(6)
  password!: string;
}

export class LabLoginDto {
  @IsString()
  @Length(2, 20)
  tenantCode!: string;

  @IsString()
  @Matches(/^[0-9]{10}$/, { message: 'mobile must be 10 digits' })
  mobile!: string;

  @IsString()
  @Matches(/^[0-9]{4,6}$/, { message: 'PIN must be 4-6 digits' })
  pin!: string;
}
