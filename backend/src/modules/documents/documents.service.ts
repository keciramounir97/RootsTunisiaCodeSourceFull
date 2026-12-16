import { Injectable, Inject, NotFoundException, ForbiddenException, OnModuleInit } from '@nestjs/common';
import { Document } from '../../models/Document';
import { getSelectColumnsWithoutBlobs } from '../../common/utils/db-file.util';
import { ActivityService } from '../activity/activity.service';
import { resolveStoredFilePath, safeUnlink, UPLOADS_DIR } from '../../common/utils/file.utils';
import * as path from 'path';
import * as fs from 'fs';

import { SubscriptionsService } from '../subscriptions/subscriptions.service';

export const DOCUMENT_UPLOADS_DIR = path.join(UPLOADS_DIR, 'documents');

@Injectable()
export class DocumentsService implements OnModuleInit {
    constructor(
        @Inject('KnexConnection') private readonly knex,
        private readonly activityService: ActivityService,
        private readonly subscriptionsService: SubscriptionsService,
    ) {}

    onModuleInit() {
    // Non-blocking background init so HTTP port binds in <300ms on EasyPanel/containers
    const timer = setImmediate(() => {
      void (async () => {
        try {
            const exists = await this.knex.schema.hasTable('documents');
            if (!exists) {
                await this.knex.schema.createTable('documents', (table) => {
                    table.increments('id').primary();
                    table.string('title', 255).notNullable();
                    table.text('description').nullable();
                    table.string('file_path', 512).nullable();
                    table.specificType('file_data', 'LONGBLOB').nullable();
                    table.string('file_mime_type', 120).nullable();
                    table.string('file_type', 50).nullable();
                    table.string('category', 100).nullable();
                    table.string('archive_source', 255).nullable();
                    table.string('document_code', 100).nullable();
                    table.string('date', 50).nullable();
                    table.integer('uploaded_by').unsigned().nullable();
                    table.boolean('is_public').defaultTo(true);
                    table.integer('likes').defaultTo(0);
                    table.timestamp('created_at').defaultTo(this.knex.fn.now());
                    table.timestamp('updated_at').defaultTo(this.knex.fn.now());
                });
            }

            if (!(await this.knex.schema.hasColumn('documents', 'category'))) {
                await this.knex.schema.alterTable('documents', (table) => {
                    table.string('category', 100).nullable();
                });
            }

            // DB backup columns for the uploaded file bytes.
            if (!(await this.knex.schema.hasColumn('documents', 'file_data'))) {
                await this.knex.schema.alterTable('documents', (table) => {
                    table.specificType('file_data', 'LONGBLOB').nullable();
                });
            }
            if (!(await this.knex.schema.hasColumn('documents', 'file_mime_type'))) {
                await this.knex.schema.alterTable('documents', (table) => {
                    table.string('file_mime_type', 120).nullable();
                });
            }
            await this.backfillFileData();
        } catch (err: any) {
            console.warn(`Documents schema init skipped: ${err?.message || err}`);
        }
    
      })().catch((err: any) => {
        console.warn('[StartupInit] background init warning: ' + (err?.message || err));
      });
    });
    if (typeof (timer as any)?.unref === "function") (timer as any).unref();
  }

    private mimeForPath(p: string): string {
        const ext = path.extname(p).toLowerCase();
        const map: Record<string, string> = {
            '.pdf': 'application/pdf', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
            '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml',
            '.doc': 'application/msword',
            '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            '.txt': 'text/plain',
        };
        return map[ext] || 'application/octet-stream';
    }

    private async backfillFileData() {
        const rows = await this.knex('documents')
            .select('id', 'file_path')
            .whereNotNull('file_path')
            .andWhere((b: any) => b.whereNull('file_data').orWhere('file_data', ''));
        for (const row of rows) {
            try {
                const fp = resolveStoredFilePath(row.file_path);
                if (fp && fs.existsSync(fp)) {
                    await this.knex('documents').where('id', row.id).update({
                        file_data: fs.readFileSync(fp),
                        file_mime_type: this.mimeForPath(fp),
                    });
                }
            } catch (err: any) {
                console.warn(`Documents backfill skipped for #${row.id}: ${err?.message || err}`);
            }
        }
    }

    async listPublic() {
        const cols = await getSelectColumnsWithoutBlobs(this.knex, 'documents', ['file_data']);
        return Document.query(this.knex).select(cols).where('is_public', true).orderBy('created_at', 'desc');
    }

    async getPublic(id: number) {
        const doc = await Document.query(this.knex).findById(id).where('is_public', true);
        if (!doc) throw new NotFoundException('Document not found');
        return doc;
    }

    async listByUser(userId: number) {
        const cols = await getSelectColumnsWithoutBlobs(this.knex, 'documents', ['file_data']);
        return Document.query(this.knex).select(cols).where('uploaded_by', userId).orderBy('created_at', 'desc');
    }

    async listAdmin() {
        const cols = await getSelectColumnsWithoutBlobs(this.knex, 'documents', ['file_data']);
        return Document.query(this.knex).select(cols).orderBy('created_at', 'desc');
    }

    async findOne(id: number) {
        const doc = await Document.query(this.knex).findById(id);
        if (!doc) throw new NotFoundException('Document not found');
        return doc;
    }

    async create(data: any, userId: number, file?: Express.Multer.File) {
        await this.subscriptionsService.checkUserQuota(userId, 'documents');
        const filePath = file ? `/uploads/documents/${file.filename}` : null;
        const ext = file ? path.extname(file.originalname).replace('.', '').toUpperCase() : null;

        const doc = await Document.query(this.knex).insertAndFetch({
            title: data.title,
            description: data.description || null,
            file_path: filePath,
            file_data: file ? fs.readFileSync(file.path) : null,
            file_mime_type: file ? (file.mimetype || this.mimeForPath(file.originalname || filePath || '')) : null,
            file_type: data.fileType || ext || null,
            category: data.category || null,
            archive_source: data.archiveSource || null,
            document_code: data.documentCode || null,
            date: data.date || null,
            uploaded_by: userId,
            is_public: data.isPublic !== 'false' && data.isPublic !== false,
            likes: 0,
        });

        await this.activityService.log(userId, 'documents', `Uploaded document: ${data.title}`);
        return doc;
    }

    async update(id: number, data: any, userId: number, userRole: number, file?: Express.Multer.File) {
        const doc = await this.findOne(id);
        const roleId = Number(userRole ?? 0);
        const isAdmin = roleId === 1 || roleId === 3;
        const isOwner = doc.uploaded_by === userId;
        if (!isAdmin && !isOwner) throw new ForbiddenException('Forbidden');

        const updateData: any = {};
        if (data.title !== undefined) updateData.title = data.title;
        if (data.description !== undefined) updateData.description = data.description;
        if (data.category !== undefined) updateData.category = data.category;
        if (data.archiveSource !== undefined) updateData.archive_source = data.archiveSource;
        if (data.documentCode !== undefined) updateData.document_code = data.documentCode;
        if (data.date !== undefined) updateData.date = data.date;
        if (data.isPublic !== undefined) updateData.is_public = data.isPublic !== 'false' && data.isPublic !== false;

        if (file) {
            if (doc.file_path) safeUnlink(resolveStoredFilePath(doc.file_path));
            const ext = path.extname(file.originalname).replace('.', '').toUpperCase();
            updateData.file_path = `/uploads/documents/${file.filename}`;
            updateData.file_data = fs.readFileSync(file.path);
            updateData.file_mime_type = file.mimetype || this.mimeForPath(file.originalname || file.filename);
            updateData.file_type = ext || doc.file_type;
        }

        await Document.query(this.knex).patch(updateData).where('id', id);
        await this.activityService.log(userId, 'documents', `Updated document: ${doc.title}`);
        return { id };
    }

    async delete(id: number, userId: number, userRole: number) {
        const doc = await this.findOne(id);
        const roleId = Number(userRole ?? 0);
        const isAdmin = roleId === 1 || roleId === 3;
        const isOwner = doc.uploaded_by === userId;
        if (!isAdmin && !isOwner) throw new ForbiddenException('Forbidden');

        if (doc.file_path) safeUnlink(resolveStoredFilePath(doc.file_path));
        await Document.query(this.knex).deleteById(id);
        await this.activityService.log(userId, 'documents', `Deleted document: ${doc.title}`);
        return { message: 'Deleted' };
    }
}
