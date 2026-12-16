import { Injectable, Inject, NotFoundException, ForbiddenException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { Gallery } from '../../models/Gallery';
import { getSelectColumnsWithoutBlobs } from '../../common/utils/db-file.util';
import { ActivityService } from '../activity/activity.service';
import { resolveExistingStoredFilePath, resolveStoredFilePath, safeUnlink } from '../../common/utils/file.utils';
import * as path from 'path';
import * as fs from 'fs';

import { SubscriptionsService } from '../subscriptions/subscriptions.service';

@Injectable()
export class GalleryService implements OnModuleInit {
    constructor(
        @Inject('KnexConnection') private readonly knex,
        private readonly activityService: ActivityService,
        private readonly subscriptionsService: SubscriptionsService,
    ) { }

    private publicListCache: { at: number; rows: any[] } | null = null;

    private invalidatePublicList() {
        this.publicListCache = null;
    }

    onModuleInit() {
    // Non-blocking background init so HTTP port binds in <300ms on EasyPanel/containers
    const timer = setImmediate(() => {
      void (async () => {
        try {
            if (!(await this.knex.schema.hasTable('gallery'))) return;
            if (!(await this.knex.schema.hasColumn('gallery', 'image_data'))) {
                await this.knex.schema.alterTable('gallery', (t: any) => t.specificType('image_data', 'LONGBLOB').nullable());
            }
            if (!(await this.knex.schema.hasColumn('gallery', 'image_mime_type'))) {
                await this.knex.schema.alterTable('gallery', (t: any) => t.string('image_mime_type', 120).nullable());
            }
            if (!(await this.knex.schema.hasColumn('gallery', 'book_id'))) {
                await this.knex.schema.alterTable('gallery', (t: any) => t.integer('book_id').unsigned().nullable());
            }
            if (!(await this.knex.schema.hasColumn('gallery', 'tree_id'))) {
                await this.knex.schema.alterTable('gallery', (t: any) => t.integer('tree_id').unsigned().nullable());
            }
            await this.removeTestPlaceholderRows();
            await this.backfillImageData();
        } catch (err: any) {
            console.warn(`Gallery file-backup init skipped: ${err?.message || err}`);
        }
    
      })().catch((err: any) => {
        console.warn('[StartupInit] background init warning: ' + (err?.message || err));
      });
    });
    if (typeof (timer as any)?.unref === "function") (timer as any).unref();
  }

    private isTestPlaceholderRow(row: any): boolean {
        const title = String(row?.title || '').trim().toLowerCase();
        const desc = String(row?.description || '').trim().toLowerCase();
        const imgPath = String(row?.image_path || '').trim().toLowerCase();
        if (
            title === 'test test' ||
            title === 'git cheat sheet' ||
            title === 'test upload' ||
            title === 'test image'
        ) {
            return true;
        }
        if (
            /git[\s_-]*cheat[\s_-]*sheet|cheatsheet|cheat[\s_-]+sheet/i.test(title) ||
            /git[\s_-]*cheat[\s_-]*sheet|cheatsheet|cheat[\s_-]+sheet/i.test(desc) ||
            /git[\s_-]*cheat[\s_-]*sheet|cheatsheet|cheat[\s_-]+sheet/i.test(imgPath)
        ) {
            return true;
        }
        return false;
    }

    private async removeTestPlaceholderRows() {
        try {
            const candidates = await this.knex('gallery').select('id', 'title', 'description', 'image_path');
            const toDelete = (candidates || []).filter((r: any) => this.isTestPlaceholderRow(r));
            for (const row of toDelete) {
                try {
                    if (row.image_path) {
                        const fp = resolveExistingStoredFilePath(row.image_path) || resolveStoredFilePath(row.image_path);
                        if (fp) safeUnlink(fp);
                    }
                    await this.knex('gallery').where('id', row.id).del();
                } catch {
                    // Non-fatal cleanup
                }
            }
        } catch {
            // Non-fatal on startup
        }
    }

    private mimeForPath(p: string): string {
        const ext = path.extname(p).toLowerCase();
        const map: Record<string, string> = {
            '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
            '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.avif': 'image/avif',
        };
        return map[ext] || 'application/octet-stream';
    }

    private async backfillImageData() {
        const rows = await this.knex('gallery')
            .select('id', 'image_path')
            .whereNotNull('image_path')
            .andWhere((b: any) => b.whereNull('image_data').orWhere('image_data', ''));
        for (const row of rows) {
            try {
                const fp = resolveExistingStoredFilePath(row.image_path) || resolveStoredFilePath(row.image_path);
                if (fp && fs.existsSync(fp)) {
                    await this.knex('gallery').where('id', row.id).update({
                        image_data: fs.readFileSync(fp),
                        image_mime_type: this.mimeForPath(fp),
                    });
                }
            } catch (err: any) {
                console.warn(`Gallery backfill skipped for #${row.id}: ${err?.message || err}`);
            }
        }
    }

    private isPublicAssetAvailable(row: any): boolean {
        const raw = String(row?.image_path || '').trim();
        if (!raw || /^blob:/i.test(raw)) return false;
        if (/^https?:\/\//i.test(raw) || raw.startsWith('/assets/')) return true;
        if (Number(row?.has_image_backup) === 1) return true;
        const fp = resolveExistingStoredFilePath(raw);
        if (fp && fs.existsSync(fp)) return true;
        if (raw.includes('/uploads/') || raw.startsWith('uploads/')) return false;
        // Bare filenames without /uploads/ prefix (e.g. legacy UUIDs) must exist in uploads/gallery
        const galleryFp = resolveExistingStoredFilePath(`/uploads/gallery/${raw.replace(/^\/+/, '')}`);
        return Boolean(galleryFp && fs.existsSync(galleryFp));
    }

    async listPublic() {
        if (this.publicListCache && Date.now() - this.publicListCache.at < 30000) {
            return this.publicListCache.rows;
        }
        const colInfo = await this.knex('gallery').columnInfo();
        const colNames = Object.keys(colInfo || {});
        const hasBackupCol = colNames.includes('image_data');
        const selectCols: any[] = colNames
            .filter((col) => col !== 'image_data')
            .map((col) => `gallery.${col}`);

        if (hasBackupCol) {
            selectCols.push(
                this.knex.raw(
                    '(CASE WHEN gallery.image_data IS NOT NULL THEN 1 ELSE 0 END) as has_image_backup',
                ),
            );
        }

        const query = Gallery.query(this.knex)
            .where('is_public', true)
            .orderBy('created_at', 'desc')
            .withGraphFetched('uploader')
            .modifyGraph('uploader', (builder) => builder.select('id', 'full_name'));

        if (selectCols.length > 0) {
            query.select(selectCols);
        }

        const rows = await query;
        const visible = (rows || []).filter((r: any) => !this.isTestPlaceholderRow(r) && this.isPublicAssetAvailable(r));
        this.publicListCache = { at: Date.now(), rows: visible };
        return visible;
    }

    async getPublic(id: number) {
        const item = await Gallery.query(this.knex)
            .findById(id)
            .where('is_public', true)
            .withGraphFetched('uploader')
            .modifyGraph('uploader', (builder) => builder.select('id', 'full_name'));

        if (!item) throw new NotFoundException('Not found');
        return item;
    }

    async listByUser(userId: number) {
        return Gallery.query(this.knex)
            .select('id', 'title', 'description', 'category', 'image_path', 'is_public', 'location', 'year', 'photographer', 'seed_key', 'show_details', 'uploaded_by', 'created_at', 'updated_at')
            .where('uploaded_by', userId)
            .orderBy('created_at', 'desc');
    }

    async listAdmin() {
        return Gallery.query(this.knex)
            .select('id', 'title', 'description', 'category', 'image_path', 'is_public', 'location', 'year', 'photographer', 'seed_key', 'show_details', 'uploaded_by', 'created_at', 'updated_at')
            .orderBy('created_at', 'desc')
            .withGraphFetched('uploader')
            .modifyGraph('uploader', (builder: any) => builder.select('id', 'full_name', 'email'));
    }

    async findOne(id: number) {
        const item = await Gallery.query(this.knex).findById(id).withGraphFetched('uploader');
        if (!item) throw new NotFoundException('Gallery item not found');
        return item;
    }

    async findImageMeta(id: number) {
        const row = await this.knex('gallery').where('id', id).first('id', 'image_path', 'image_mime_type');
        if (!row) throw new NotFoundException('Gallery item not found');
        return row;
    }

    async readImageBlob(id: number): Promise<{ data: Buffer; mimeType: string } | null> {
        if (!(await this.knex.schema.hasColumn('gallery', 'image_data'))) return null;
        const row = await this.knex('gallery').where('id', id).first('image_data', 'image_mime_type');
        const raw = row?.image_data;
        if (!raw) return null;
        const data = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
        if (!data.length) return null;
        return { data, mimeType: row.image_mime_type || 'image/jpeg' };
    }

    async create(data: any, userId: number, file: Express.Multer.File) {
        await this.subscriptionsService.checkUserQuota(userId, 'gallery');
        if (!data.title || !file) {
            throw new BadRequestException('Title and image are required');
        }

        const isPublic = data.isPublic === 'true' || data.isPublic === true;
        const filename = file.filename || `${Date.now()}-${(file.originalname || 'photo.webp').replace(/[^\w.-]+/g, '_')}`;
        const targetDir = path.join(process.cwd(), 'uploads/gallery');
        if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });
        const targetPath = path.join(targetDir, filename);

        let imageData: Buffer;
        if (file.buffer) {
            imageData = file.buffer;
            fs.writeFileSync(targetPath, file.buffer);
        } else if (file.path && fs.existsSync(file.path)) {
            imageData = fs.readFileSync(file.path);
        } else {
            imageData = Buffer.from([]);
        }

        const imagePath = `/uploads/gallery/${filename}`;

        const newItem = await Gallery.query(this.knex).insertAndFetch({
            title: data.title,
            description: data.description || '',
            image_path: imagePath,
            image_data: imageData,
            image_mime_type: file.mimetype || this.mimeForPath(file.originalname || imagePath),
            uploaded_by: userId,
            is_public: isPublic,
            archive_source: data.archiveSource || null,
            document_code: data.documentCode || null,
            location: data.location || null,
            year: data.year || null,
            photographer: data.photographer || null,
            book_id: data.bookId || data.book_id || null,
            tree_id: data.treeId || data.tree_id || null,
        });

        await this.activityService.log(userId, 'gallery', `Created gallery item: ${data.title}`);
        return newItem;
    }

    async update(id: number, data: any, userId: number, userRole: number, file: Express.Multer.File) {
        const item = await this.findOne(id);

        const roleId = Number(userRole ?? 0);
        const isAdmin = roleId === 1 || roleId === 3;
        const isOwner = item.uploaded_by === userId;
        if (!isAdmin && !isOwner) {
            throw new ForbiddenException('Forbidden');
        }

        const updateData: any = {};
        if (data.title) updateData.title = data.title;
        if (data.description !== undefined) updateData.description = data.description;
        if (data.archiveSource !== undefined) updateData.archive_source = data.archiveSource;
        if (data.documentCode !== undefined) updateData.document_code = data.documentCode;
        if (data.location !== undefined) updateData.location = data.location;
        if (data.year !== undefined) updateData.year = data.year;
        if (data.photographer !== undefined) updateData.photographer = data.photographer;

        const isPublic = data.isPublic !== undefined
            ? (data.isPublic === 'true' || data.isPublic === true || data.isPublic === 1)
            : !!item.is_public;
        updateData.is_public = Boolean(isPublic);

        if (file) {
            const filename = file.filename || `${Date.now()}-${(file.originalname || 'photo.webp').replace(/[^\w.-]+/g, '_')}`;
            const targetDir = path.join(process.cwd(), 'uploads/gallery');
            if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });
            const targetPath = path.join(targetDir, filename);

            let imageData: Buffer;
            if (file.buffer) {
                imageData = file.buffer;
                fs.writeFileSync(targetPath, file.buffer);
            } else if (file.path && fs.existsSync(file.path)) {
                imageData = fs.readFileSync(file.path);
            } else {
                imageData = Buffer.from([]);
            }

            if (item.image_path) safeUnlink(resolveStoredFilePath(item.image_path));
            updateData.image_path = `/uploads/gallery/${filename}`;
            updateData.image_data = imageData;
            updateData.image_mime_type = file.mimetype || this.mimeForPath(file.originalname || filename);
        }

        await Gallery.query(this.knex).patch(updateData).where('id', id);
        await this.activityService.log(userId, 'gallery', `Updated gallery item: ${item.title}`);

        return { id };
    }

    async delete(id: number, userId: number, userRole: number) {
        const item = await this.findOne(id);

        const roleId = Number(userRole ?? 0);
        const isAdmin = roleId === 1 || roleId === 3;
        const isOwner = item.uploaded_by === userId;
        if (!isAdmin && !isOwner) {
            throw new ForbiddenException('Forbidden');
        }

        if (item.image_path) safeUnlink(resolveStoredFilePath(item.image_path));

        await Gallery.query(this.knex).deleteById(id);
        await this.activityService.log(userId, 'gallery', `Deleted gallery item: ${item.title}`);

        return { message: 'Deleted' };
    }
}
