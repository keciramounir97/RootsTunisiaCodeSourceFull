import { Controller, Get, Post, Patch, Put, Delete, Body, Param, Query, UseGuards, Request, ParseIntPipe, Inject } from '@nestjs/common';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CreateUserDto, UpdateUserDto } from './dto/user.dto';

@Controller('admin/users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin', 'super_admin')
export class UsersController {
    constructor(private readonly usersService: UsersService) { }

    @Get()
    async findAll() {
        return this.usersService.findAll();
    }

    @Get('pending')
    async findPendingUsers() {
        return this.usersService.findValidationUsers('pending');
    }

    @Get('roles')
    async listRoles() {
        return this.usersService.listRoles();
    }

    @Post('validate-all')
    async validateAll(@Request() req) {
        return this.usersService.validateAllPendingUsers(req.user.id);
    }

    @Get('validation')
    async findValidationUsers(@Query('status') status?: string) {
        return this.usersService.findValidationUsers(status);
    }

    @Get(':id')
    async findOne(@Param('id', ParseIntPipe) id: number) {
        return this.usersService.findOne(id);
    }

    @Post()
    async create(@Body() body: CreateUserDto, @Request() req) {
        return this.usersService.create(body, req.user.id);
    }

    @Patch(':id')
    async update(@Param('id', ParseIntPipe) id: number, @Body() body: UpdateUserDto, @Request() req) {
        return this.usersService.update(id, body, req.user.id);
    }

    @Patch(':id/validate')
    @Put(':id/approve')
    @Patch(':id/approve')
    async validate(@Param('id', ParseIntPipe) id: number, @Request() req) {
        return this.usersService.validateUser(id, req.user.id);
    }

    @Patch(':id/reject-validation')
    @Put(':id/reject')
    @Patch(':id/reject')
    async reject(@Param('id', ParseIntPipe) id: number, @Request() req) {
        return this.usersService.rejectValidation(id, req.user.id);
    }

    @Delete(':id')
    async delete(@Param('id', ParseIntPipe) id: number, @Request() req) {
        return this.usersService.delete(id, req.user.id);
    }
}

@Controller('admin/admins')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('super_admin')
export class AdminManagementController {
    constructor(private readonly usersService: UsersService) { }

    @Get()
    async findAdmins() {
        return this.usersService.findAdmins();
    }

    @Post()
    async createAdmin(@Body() body: any, @Request() req) {
        return this.usersService.createAdmin(body, req.user.id);
    }

    @Patch(':id')
    async updateAdmin(@Param('id', ParseIntPipe) id: number, @Body() body: any, @Request() req) {
        return this.usersService.updateAdmin(id, body, req.user.id);
    }

    @Delete(':id')
    async deleteAdmin(@Param('id', ParseIntPipe) id: number, @Request() req) {
        return this.usersService.delete(id, req.user.id);
    }
}

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin', 'super_admin')
export class AdminRolesController {
    constructor(
        @Inject('KnexConnection') private readonly knex,
        private readonly usersService: UsersService,
    ) {}

    @Get('roles')
    async listRoles() {
        return this.knex('roles').select('id', 'name');
    }

    @Post('send-email')
    async sendEmail(@Body() body: { to: string; subject: string; body: string }, @Request() req) {
        return this.usersService.sendUserEmail(body.to, body.subject, body.body, req.user?.id);
    }
}

@Controller('my')
@UseGuards(JwtAuthGuard)
export class MyProfileController {
    constructor(private readonly usersService: UsersService) {}

    @Post('change-password')
    async changePassword(@Body() body: { currentPassword?: string; newPassword?: string }, @Request() req) {
        return this.usersService.changePassword(req.user.id, body.currentPassword || '', body.newPassword || '');
    }

    @Post('account-deletion')
    async requestAccountDeletion(@Body() body: { reason?: string }, @Request() req) {
        return this.usersService.requestAccountDeletion(req.user.id, body.reason);
    }

    @Post('account/self-delete')
    async selfDeleteAccount(@Body() body: { password?: string; reason?: string }, @Request() req) {
        return this.usersService.selfDeleteAccount(req.user.id, body.password || '', body.reason);
    }

    @Post('send-email')
    async sendEmail(@Body() body: { to: string; subject: string; body: string }, @Request() req) {
        return this.usersService.sendUserEmail(body.to, body.subject, body.body, req.user?.id);
    }
}

@Controller('admin/role-distribution')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('super_admin')
export class RoleDistributionController {
    constructor(private readonly usersService: UsersService) { }

    @Get()
    async getRoleDistribution() {
        return this.usersService.getRoleDistribution();
    }

    @Patch(':id')
    async updateRoleDistribution(
        @Param('id', ParseIntPipe) id: number,
        @Body() body: any,
        @Request() req,
    ) {
        return this.usersService.updateRoleDistribution(id, body, req.user.id);
    }
}
