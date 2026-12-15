import { BadRequestException, Inject, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import * as path from 'path';
import * as fs from 'fs';
import { UPLOADS_DIR } from '../../common/utils/file.utils';

export const ADMIN_UPLOADS_DIR = path.join(UPLOADS_DIR, 'admin');
if (!fs.existsSync(ADMIN_UPLOADS_DIR)) {
    fs.mkdirSync(ADMIN_UPLOADS_DIR, { recursive: true });
}

const TASK_STATUSES = new Set(['todo', 'in_progress', 'done']);

@Injectable()
export class WorkspaceService implements OnModuleInit {
    private schemaPromise: Promise<void> | null = null;

    constructor(@Inject('KnexConnection') private readonly knex) { }

    onModuleInit() {
        const timer = setImmediate(() => {
            void this.ensureSchema().catch((err: any) => {
                console.warn('[WorkspaceService] background schema check skipped: ' + (err?.message || err));
            });
        });
        if (typeof (timer as any)?.unref === 'function') (timer as any).unref();
    }

    private ensureSchema(): Promise<void> {
        if (!this.schemaPromise) {
            this.schemaPromise = (async () => {
                if (!(await this.knex.schema.hasTable('admin_notes'))) {
                    await this.knex.schema.createTable('admin_notes', (t: any) => {
                        t.increments('id').primary();
                        t.integer('admin_id').unsigned().nullable().index();
                        t.string('title', 255).notNullable();
                        t.text('content').nullable();
                        t.string('image_url', 512).nullable();
                        t.timestamp('created_at').defaultTo(this.knex.fn.now());
                        t.timestamp('updated_at').defaultTo(this.knex.fn.now());
                    });
                }
                if (!(await this.knex.schema.hasTable('admin_tasks'))) {
                    await this.knex.schema.createTable('admin_tasks', (t: any) => {
                        t.increments('id').primary();
                        t.integer('admin_id').unsigned().nullable().index();
                        t.string('title', 255).notNullable();
                        t.text('description').nullable();
                        t.string('status', 32).defaultTo('todo');
                        t.string('image_url', 512).nullable();
                        t.timestamp('created_at').defaultTo(this.knex.fn.now());
                        t.timestamp('updated_at').defaultTo(this.knex.fn.now());
                    });
                }
            })().catch((err) => {
                this.schemaPromise = null;
                throw err;
            });
        }
        return this.schemaPromise;
    }

    private now() {
        return new Date().toISOString().slice(0, 19).replace('T', ' ');
    }

    private clean(value: any) {
        const text = String(value ?? '').trim();
        return text.length ? text : null;
    }

    private imageUrl(file?: Express.Multer.File) {
        return file ? `/uploads/admin/${file.filename}` : undefined;
    }

    private async withAuthor(table: string) {
        await this.ensureSchema();
        return this.knex(table)
            .leftJoin('users', `${table}.admin_id`, 'users.id')
            .select(`${table}.*`, 'users.email as user_email')
            .orderBy(`${table}.created_at`, 'desc');
    }

    listNotes() {
        return this.withAuthor('admin_notes');
    }

    async createNote(adminId: number, data: any, file?: Express.Multer.File) {
        await this.ensureSchema();
        const title = this.clean(data?.title);
        if (!title) throw new BadRequestException('Title is required');
        const [id] = await this.knex('admin_notes').insert({
            admin_id: adminId,
            title,
            content: this.clean(data?.content) || '',
            image_url: this.imageUrl(file) || null,
        });
        return this.knex('admin_notes').where('id', id).first();
    }

    async updateNote(id: number, data: any, file?: Express.Multer.File) {
        await this.ensureSchema();
        const row = await this.knex('admin_notes').where('id', id).first();
        if (!row) throw new NotFoundException('Note not found');
        const patch: Record<string, any> = { updated_at: this.now() };
        if (data?.title !== undefined) patch.title = this.clean(data.title) || row.title;
        if (data?.content !== undefined) patch.content = String(data.content ?? '');
        const imageUrl = this.imageUrl(file);
        if (imageUrl) patch.image_url = imageUrl;
        await this.knex('admin_notes').where('id', id).update(patch);
        return this.knex('admin_notes').where('id', id).first();
    }

    async deleteNote(id: number) {
        await this.ensureSchema();
        const deleted = await this.knex('admin_notes').where('id', id).delete();
        if (!deleted) throw new NotFoundException('Note not found');
        return { deleted: true };
    }

    listTasks() {
        return this.withAuthor('admin_tasks');
    }

    async createTask(adminId: number, data: any, file?: Express.Multer.File) {
        await this.ensureSchema();
        const title = this.clean(data?.title);
        if (!title) throw new BadRequestException('Title is required');
        const status = TASK_STATUSES.has(String(data?.status)) ? String(data.status) : 'todo';
        const [id] = await this.knex('admin_tasks').insert({
            admin_id: adminId,
            title,
            description: this.clean(data?.description) || '',
            status,
            image_url: this.imageUrl(file) || null,
        });
        return this.knex('admin_tasks').where('id', id).first();
    }

    async updateTask(id: number, data: any, file?: Express.Multer.File) {
        await this.ensureSchema();
        const row = await this.knex('admin_tasks').where('id', id).first();
        if (!row) throw new NotFoundException('Task not found');
        const patch: Record<string, any> = { updated_at: this.now() };
        if (data?.title !== undefined) patch.title = this.clean(data.title) || row.title;
        if (data?.description !== undefined) patch.description = String(data.description ?? '');
        if (data?.status !== undefined && TASK_STATUSES.has(String(data.status))) {
            patch.status = String(data.status);
        }
        const imageUrl = this.imageUrl(file);
        if (imageUrl) patch.image_url = imageUrl;
        await this.knex('admin_tasks').where('id', id).update(patch);
        return this.knex('admin_tasks').where('id', id).first();
    }

    async deleteTask(id: number) {
        await this.ensureSchema();
        const deleted = await this.knex('admin_tasks').where('id', id).delete();
        if (!deleted) throw new NotFoundException('Task not found');
        return { deleted: true };
    }
}
