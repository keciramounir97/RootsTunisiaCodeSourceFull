import { Injectable, Inject, NotFoundException, ForbiddenException, OnModuleInit } from '@nestjs/common';
import { Audio } from '../../models/Audio';
import { getSelectColumnsWithoutBlobs } from '../../common/utils/db-file.util';
import { ActivityService } from '../activity/activity.service';
import { resolveStoredFilePath, safeUnlink, UPLOADS_DIR } from '../../common/utils/file.utils';
import * as path from 'path';
import * as fs from 'fs';

import { SubscriptionsService } from '../subscriptions/subscriptions.service';

export const AUDIO_UPLOADS_DIR = path.join(UPLOADS_DIR, 'audios');

@Injectable()
export class AudiosService implements OnModuleInit {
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
            const exists = await this.knex.schema.hasTable('audios');
            if (!exists) {
                await this.knex.schema.createTable('audios', (table) => {
                    table.increments('id').primary();
                    table.string('title', 255).notNullable();
                    table.text('description').nullable();
                    table.string('audio_path', 512).nullable();
                    table.integer('duration').nullable();
                    table.string('category', 100).nullable();
                    table.string('archive_source', 255).nullable();
                    table.integer('uploaded_by').unsigned().nullable();
                    table.boolean('is_public').defaultTo(true);
                    table.integer('likes').defaultTo(0);
                    table.specificType('audio_data', 'LONGBLOB').nullable();
                    table.string('audio_mime_type', 120).nullable();
                    table.timestamp('created_at').defaultTo(this.knex.fn.now());
                    table.timestamp('updated_at').defaultTo(this.knex.fn.now());
                });
            }

            if (!(await this.knex.schema.hasColumn('audios', 'category'))) {
                await this.knex.schema.alterTable('audios', (table) => {
                    table.string('category', 100).nullable();
                });
            }

            // DB backup columns for the uploaded audio bytes.
            if (!(await this.knex.schema.hasColumn('audios', 'audio_data'))) {
                await this.knex.schema.alterTable('audios', (t: any) => t.specificType('audio_data', 'LONGBLOB').nullable());
            }
            if (!(await this.knex.schema.hasColumn('audios', 'audio_mime_type'))) {
                await this.knex.schema.alterTable('audios', (t: any) => t.string('audio_mime_type', 120).nullable());
            }
            await this.backfillAudioData();
        } catch (err: any) {
            console.warn(`Audios schema init skipped: ${err?.message || err}`);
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
            '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
            '.ogg': 'audio/ogg', '.aac': 'audio/aac', '.flac': 'audio/flac', '.webm': 'audio/webm',
        };
        return map[ext] || 'application/octet-stream';
    }

    private async backfillAudioData() {
        const rows = await this.knex('audios')
            .select('id', 'audio_path')
            .whereNotNull('audio_path')
            .andWhere((b: any) => b.whereNull('audio_data').orWhere('audio_data', ''));
        for (const row of rows) {
            try {
                const fp = resolveStoredFilePath(row.audio_path);
                if (fp && fs.existsSync(fp)) {
                    await this.knex('audios').where('id', row.id).update({
                        audio_data: fs.readFileSync(fp),
                        audio_mime_type: this.mimeForPath(fp),
                    });
                }
            } catch (err: any) {
                console.warn(`Audios backfill skipped for #${row.id}: ${err?.message || err}`);
            }
        }
    }

    async listPublic() {
        const cols = await getSelectColumnsWithoutBlobs(this.knex, 'audios', ['audio_data']);
        return Audio.query(this.knex).select(cols).where('is_public', true).orderBy('created_at', 'desc');
    }

    async getPublic(id: number) {
        const audio = await Audio.query(this.knex).findById(id).where('is_public', true);
        if (!audio) throw new NotFoundException('Audio not found');
        return audio;
    }

    async listByUser(userId: number) {
        const cols = await getSelectColumnsWithoutBlobs(this.knex, 'audios', ['audio_data']);
        return Audio.query(this.knex).select(cols).where('uploaded_by', userId).orderBy('created_at', 'desc');
    }

    async listAdmin() {
        const cols = await getSelectColumnsWithoutBlobs(this.knex, 'audios', ['audio_data']);
        return Audio.query(this.knex).select(cols).orderBy('created_at', 'desc');
    }

    async findOne(id: number) {
        const audio = await Audio.query(this.knex).findById(id);
        if (!audio) throw new NotFoundException('Audio not found');
        return audio;
    }

    async create(data: any, userId: number, file?: Express.Multer.File) {
        await this.subscriptionsService.checkUserQuota(userId, 'audios');
        const audioPath = file ? `/uploads/audios/${file.filename}` : null;

        const audio = await Audio.query(this.knex).insertAndFetch({
            title: data.title,
            description: data.description || null,
            audio_path: audioPath,
            audio_data: file ? fs.readFileSync(file.path) : null,
            audio_mime_type: file ? (file.mimetype || this.mimeForPath(file.originalname || audioPath || '')) : null,
            duration: data.duration ? Number(data.duration) : null,
            category: data.category || null,
            archive_source: data.archiveSource || null,
            uploaded_by: userId,
            is_public: data.isPublic !== 'false' && data.isPublic !== false,
            likes: 0,
        });

        await this.activityService.log(userId, 'audios', `Uploaded audio: ${data.title}`);
        return audio;
    }

    async update(id: number, data: any, userId: number, userRole: number, file?: Express.Multer.File) {
        const audio = await this.findOne(id);
        const roleId = Number(userRole ?? 0);
        const isAdmin = roleId === 1 || roleId === 3;
        const isOwner = audio.uploaded_by === userId;
        if (!isAdmin && !isOwner) throw new ForbiddenException('Forbidden');

        const updateData: any = {};
        if (data.title !== undefined) updateData.title = data.title;
        if (data.description !== undefined) updateData.description = data.description;
        if (data.duration !== undefined) updateData.duration = Number(data.duration);
        if (data.category !== undefined) updateData.category = data.category;
        if (data.archiveSource !== undefined) updateData.archive_source = data.archiveSource;
        if (data.isPublic !== undefined) updateData.is_public = data.isPublic !== 'false' && data.isPublic !== false;

        if (file) {
            if (audio.audio_path) safeUnlink(resolveStoredFilePath(audio.audio_path));
            updateData.audio_path = `/uploads/audios/${file.filename}`;
            updateData.audio_data = fs.readFileSync(file.path);
            updateData.audio_mime_type = file.mimetype || this.mimeForPath(file.originalname || file.filename);
        }

        await Audio.query(this.knex).patch(updateData).where('id', id);
        await this.activityService.log(userId, 'audios', `Updated audio: ${audio.title}`);
        return { id };
    }

    async delete(id: number, userId: number, userRole: number) {
        const audio = await this.findOne(id);
        const roleId = Number(userRole ?? 0);
        const isAdmin = roleId === 1 || roleId === 3;
        const isOwner = audio.uploaded_by === userId;
        if (!isAdmin && !isOwner) throw new ForbiddenException('Forbidden');

        if (audio.audio_path) safeUnlink(resolveStoredFilePath(audio.audio_path));
        await Audio.query(this.knex).deleteById(id);
        await this.activityService.log(userId, 'audios', `Deleted audio: ${audio.title}`);
        return { message: 'Deleted' };
    }
}
