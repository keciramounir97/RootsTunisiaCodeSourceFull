
import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards, Request, UseInterceptors, UploadedFile, ForbiddenException, NotFoundException, ParseIntPipe, ParseFilePipe, MaxFileSizeValidator, FileTypeValidator, Res } from '@nestjs/common';
import { GalleryService } from './gallery.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { FileInterceptor } from '@nestjs/platform-express';
import { CreateGalleryDto, UpdateGalleryDto } from './dto/gallery.dto';
import { getStoredFilePayload } from '../../common/utils/db-file.util';
import { resolveExistingStoredFilePath, resolveStoredFilePath } from '../../common/utils/file.utils';
import { Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';

@Controller()
export class GalleryController {
    constructor(private readonly galleryService: GalleryService) { }

    @Get('gallery/:id/download')
    @UseGuards(JwtAuthGuard)
    async downloadPublic(@Param('id', ParseIntPipe) id: number, @Res() res: Response) {
        return this.streamPublicImage(id, res);
    }

    @Get('gallery')
    async listPublic() {
        return this.galleryService.listPublic();
    }

    /** Durable image stream (DB blob first, then disk) with immutable caching only on hits. */
    @Get('gallery/:id/image')
    async streamPublicImage(@Param('id', ParseIntPipe) id: number, @Res() res: Response) {
        const item = await this.galleryService.findOne(id);
        if (!item) {
            throw new NotFoundException('Not found');
        }

        const stored = getStoredFilePayload(
            item as any,
            'image_data',
            'image_mime_type',
            'image_path',
            'image/jpeg',
            'gallery-image',
        );
        if (stored) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            return res.type(stored.mimeType).send(stored.data);
        }

        const rawPath = String(item.image_path || '').trim();
        if (/^https?:\/\//i.test(rawPath)) {
            res.setHeader('Cache-Control', 'public, max-age=3600');
            return res.redirect(302, rawPath);
        }

        const filePath =
            resolveExistingStoredFilePath(rawPath) ||
            (rawPath && !rawPath.includes('/uploads/') && !rawPath.startsWith('uploads/')
                ? resolveExistingStoredFilePath(`/uploads/gallery/${rawPath.replace(/^\/+/, '')}`)
                : null) ||
            resolveStoredFilePath(rawPath);
        if (filePath && fs.existsSync(filePath)) {
            const ext = path.extname(filePath).toLowerCase();
            const mime =
                ext === '.png' ? 'image/png' :
                ext === '.webp' ? 'image/webp' :
                ext === '.gif' ? 'image/gif' :
                ext === '.svg' ? 'image/svg+xml' :
                ext === '.avif' ? 'image/avif' :
                'image/jpeg';
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            res.type(mime);
            return fs.createReadStream(filePath).pipe(res);
        }

        res.setHeader('Cache-Control', 'no-cache');
        throw new NotFoundException('Image not found');
    }

    @Get('gallery/:id')
    async getPublic(@Param('id', ParseIntPipe) id: number) {
        return this.galleryService.getPublic(id);
    }

    @Get('my/gallery')
    @UseGuards(JwtAuthGuard)
    async listMy(@Request() req) {
        return this.galleryService.listByUser(req.user.id);
    }

    @Get('my/gallery/:id')
    @UseGuards(JwtAuthGuard)
    async getMy(@Param('id', ParseIntPipe) id: number, @Request() req) {
        const item = await this.galleryService.findOne(id);
        if (item.uploaded_by !== req.user.id) throw new ForbiddenException();
        return item; // Interceptor wraps this
    }

    @Post('my/gallery')
    @UseGuards(JwtAuthGuard)
    @UseInterceptors(FileInterceptor('image'))
    async createMy(
        @Body() body: CreateGalleryDto,
        @Request() req,
        @UploadedFile(
            new ParseFilePipe({
                validators: [
                    new MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 }), // 10MB
                    new FileTypeValidator({ fileType: /^image\/(jpe?g|png|webp|gif|avif|svg\+xml)$/i, skipMagicNumbersValidation: true }),
                ],
                fileIsRequired: true
            })
        ) file: Express.Multer.File
    ) {
        const item = await this.galleryService.create(body, req.user.id, file);
        return item;
    }

    @Post('my/gallery/:id/save')
    @UseGuards(JwtAuthGuard)
    @UseInterceptors(FileInterceptor('image'))
    async saveMy(
        @Param('id', ParseIntPipe) id: number,
        @Body() body: UpdateGalleryDto,
        @Request() req,
        @UploadedFile(
            new ParseFilePipe({
                validators: [
                    new MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 }),
                    new FileTypeValidator({ fileType: /^image\/(jpe?g|png|webp|gif|avif|svg\+xml)$/i, skipMagicNumbersValidation: true }),
                ],
                fileIsRequired: false
            })
        ) file?: Express.Multer.File
    ) {
        const userRole = req.user?.role_id ?? req.user?.roleId ?? req.user?.role;
        return this.galleryService.update(id, body, req.user.id, userRole, file);
    }

    @Put('my/gallery/:id')
    @UseGuards(JwtAuthGuard)
    @UseInterceptors(FileInterceptor('image'))
    async updateMy(
        @Param('id', ParseIntPipe) id: number,
        @Body() body: UpdateGalleryDto,
        @Request() req,
        @UploadedFile(
            new ParseFilePipe({
                validators: [
                    new MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 }),
                    new FileTypeValidator({ fileType: /^image\/(jpe?g|png|webp|gif|avif|svg\+xml)$/i, skipMagicNumbersValidation: true }),
                ],
                fileIsRequired: false
            })
        ) file?: Express.Multer.File
    ) {
        const userRole = req.user?.role_id ?? req.user?.roleId ?? req.user?.role;
        return this.galleryService.update(id, body, req.user.id, userRole, file);
    }

    @Delete('my/gallery/:id')
    @UseGuards(JwtAuthGuard)
    async deleteMy(@Param('id', ParseIntPipe) id: number, @Request() req) {
        const userRole = req.user?.role_id ?? req.user?.roleId ?? req.user?.role;
        await this.galleryService.delete(id, req.user.id, userRole);
        return { message: "Deleted successfully" };
    }

    // Admin Routes
    @Get('admin/gallery')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin', 'super_admin')
    async listAdmin() {
        return this.galleryService.listAdmin();
    }

    @Get('admin/gallery/:id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin', 'super_admin')
    async getAdmin(@Param('id', ParseIntPipe) id: number) {
        return this.galleryService.findOne(id);
    }

    @Post('admin/gallery')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin', 'super_admin')
    @UseInterceptors(FileInterceptor('image'))
    async createAdmin(
        @Body() body: CreateGalleryDto,
        @Request() req,
        @UploadedFile(
            new ParseFilePipe({
                validators: [
                    new MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 }),
                    new FileTypeValidator({ fileType: /^image\/(jpe?g|png|webp|gif|avif|svg\+xml)$/i, skipMagicNumbersValidation: true }),
                ],
                fileIsRequired: true
            })
        ) file: Express.Multer.File
    ) {
        return this.galleryService.create(body, req.user.id, file);
    }

    @Post('admin/gallery/:id/save')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin', 'super_admin')
    @UseInterceptors(FileInterceptor('image'))
    async saveAdmin(
        @Param('id', ParseIntPipe) id: number,
        @Body() body: UpdateGalleryDto,
        @Request() req,
        @UploadedFile(
            new ParseFilePipe({
                validators: [
                    new MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 }),
                    new FileTypeValidator({ fileType: /^image\/(jpe?g|png|webp|gif|avif|svg\+xml)$/i, skipMagicNumbersValidation: true }),
                ],
                fileIsRequired: false
            })
        ) file?: Express.Multer.File
    ) {
        const userRole = req.user?.role_id ?? req.user?.roleId ?? req.user?.role;
        return this.galleryService.update(id, body, req.user.id, userRole, file);
    }

    @Put('admin/gallery/:id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin', 'super_admin')
    @UseInterceptors(FileInterceptor('image'))
    async updateAdmin(
        @Param('id', ParseIntPipe) id: number,
        @Body() body: UpdateGalleryDto,
        @Request() req,
        @UploadedFile(
            new ParseFilePipe({
                validators: [
                    new MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 }),
                    new FileTypeValidator({ fileType: /^image\/(jpe?g|png|webp|gif|avif|svg\+xml)$/i, skipMagicNumbersValidation: true }),
                ],
                fileIsRequired: false
            })
        ) file?: Express.Multer.File
    ) {
        const userRole = req.user?.role_id ?? req.user?.roleId ?? req.user?.role;
        return this.galleryService.update(id, body, req.user.id, userRole, file);
    }

    @Delete('admin/gallery/:id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin', 'super_admin')
    async deleteAdmin(@Param('id', ParseIntPipe) id: number, @Request() req) {
        const userRole = req.user?.role_id ?? req.user?.roleId ?? req.user?.role;
        await this.galleryService.delete(id, req.user.id, userRole);
        return { message: "Deleted successfully" };
    }
}
