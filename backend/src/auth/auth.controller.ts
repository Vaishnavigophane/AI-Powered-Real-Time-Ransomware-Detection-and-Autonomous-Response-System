import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { LoginDto, RefreshTokenDto, RegisterDto, UpdateUserRoleDto } from './dto';
import { Public } from '../common/public.decorator';
import { JwtUser } from './jwt.strategy';
import { Roles } from '../common/roles.decorator';
import { Role } from '../common/enums';

@ApiTags('authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @Public()
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Post('register')
  @Public()
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Post('refresh')
  @Public()
  refresh(@Body() dto: RefreshTokenDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @Post('logout')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  logout(@Req() req: { user: JwtUser }) {
    return this.auth.logout(req.user.sub);
  }

  @Get('me')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  me(@Req() req: { user: JwtUser }) {
    return this.auth.me(req.user.sub);
  }

  @Get('users')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Roles(Role.Admin)
  users() {
    return this.auth.listUsers();
  }

  @Patch('users/:id/role')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Roles(Role.Admin)
  updateRole(@Param('id') id: string, @Body() dto: UpdateUserRoleDto) {
    return this.auth.updateUserRole(id, dto);
  }
}
