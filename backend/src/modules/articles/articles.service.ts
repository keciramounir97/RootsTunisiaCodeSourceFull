import { Injectable, Inject, NotFoundException, ForbiddenException, OnModuleInit, Logger } from '@nestjs/common';
import { ActivityService } from '../activity/activity.service';
import { GALLERY_UPLOADS_DIR } from '../../common/utils/file.utils';
import * as fs from 'fs';
import * as path from 'path';
import { REAL_GENEALOGICAL_ARTICLES } from './seed-articles-data';


@Injectable()
export class ArticlesService implements OnModuleInit {
    private readonly logger = new Logger(ArticlesService.name);
    private readonly imageExtensions = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp']);
    private seedPromise: Promise<void> | null = null;
    private seedEnsured = false;

    constructor(
        @Inject('KnexConnection') private readonly knex,
        private readonly activityService: ActivityService,
    ) {}

    onModuleInit() {
    // Non-blocking background init so HTTP port binds in <300ms on EasyPanel/containers
    const timer = setImmediate(() => {
      void (async () => {
        try {
            await this.ensureArticleSchema();
        } catch (err: any) {
            this.logger.warn(`Articles schema init skipped: ${err?.message || err}`);
        }
    
      })().catch((err: any) => {
        console.warn('[StartupInit] background init warning: ' + (err?.message || err));
      });
    });
    if (typeof (timer as any)?.unref === "function") (timer as any).unref();
  }

    private async ensureArticleSchema() {
        const exists = await this.knex.schema.hasTable('articles');
        if (!exists) {
            await this.knex.schema.createTable('articles', (table) => {
                table.increments('id').primary();
                table.string('title', 255).nullable();
                table.string('category', 255).nullable();
                table.text('content').notNullable();
                table.integer('author_id').unsigned().nullable();
                table.string('author_name', 255).nullable();
                table.text('images').nullable();
                table.text('videos').nullable();
                table.text('comments').nullable();
                table.string('visibility', 50).defaultTo('public');
                table.integer('likes').defaultTo(0);
                table.boolean('is_public').defaultTo(true);
                table.string('seed_key', 120).unique().nullable();
                table.timestamp('created_at').defaultTo(this.knex.fn.now());
                table.timestamp('updated_at').defaultTo(this.knex.fn.now());
                table.index(['is_public', 'created_at']);
                table.index(['author_id', 'created_at']);
            });
            return;
        }

        await this.addArticleColumn('title', (table) => table.string('title', 255).nullable());
        await this.addArticleColumn('category', (table) => table.string('category', 255).nullable());
        await this.addArticleColumn('author_id', (table) => table.integer('author_id').unsigned().nullable());
        await this.addArticleColumn('author_name', (table) => table.string('author_name', 255).nullable());
        await this.addArticleColumn('images', (table) => table.text('images').nullable());
        await this.addArticleColumn('videos', (table) => table.text('videos').nullable());
        await this.addArticleColumn('sources', (table) => table.text('sources').nullable());
        await this.addArticleColumn('comments', (table) => table.text('comments').nullable());
        await this.addArticleColumn('visibility', (table) => table.string('visibility', 50).defaultTo('public'));
        await this.addArticleColumn('likes', (table) => table.integer('likes').defaultTo(0));
        await this.addArticleColumn('is_public', (table) => table.boolean('is_public').defaultTo(true));
        await this.addArticleColumn('seed_key', (table) => table.string('seed_key', 120).unique().nullable());
        await this.addArticleColumn('created_at', (table) => table.timestamp('created_at').defaultTo(this.knex.fn.now()));
        await this.addArticleColumn('updated_at', (table) => table.timestamp('updated_at').defaultTo(this.knex.fn.now()));
        await this.backfillArticleDefaults();
    }

    private async addArticleColumn(column: string, build: (table: any) => void) {
        if (await this.knex.schema.hasColumn('articles', column)) return;
        await this.knex.schema.alterTable('articles', build);
    }

    private async backfillArticleDefaults() {
        const rows = await this.knex('articles')
            .select('id', 'title', 'content', 'visibility', 'is_public', 'likes')
            .limit(500);

        for (const row of rows) {
            const patch: Record<string, any> = {};
            if (!row.title) patch.title = this.buildTitle(null, row.content);
            if (!row.visibility) patch.visibility = 'public';
            if (row.likes === null || row.likes === undefined) patch.likes = 0;
            if (row.is_public === null || row.is_public === undefined) {
                patch.is_public = String(row.visibility || 'public').toLowerCase() !== 'private';
            }
            if (Object.keys(patch).length) {
                await this.knex('articles').where('id', row.id).update(patch);
            }
        }
    }

    private buildTitle(rawTitle: any, rawContent: any) {
        const explicit = String(rawTitle || '').trim();
        if (explicit) return explicit.slice(0, 255);

        const content = String(rawContent || '').replace(/\s+/g, ' ').trim();
        if (!content) return 'Heritage post';
        return content.slice(0, 90);
    }

    private parseMedia(value: any): string[] {
        if (!value) return [];
        if (Array.isArray(value)) {
            return value.map((item) => String(item || '').trim()).filter(Boolean);
        }
        if (typeof value === 'object') {
            const url = value.url || value.src || value.path || value.image_path;
            return url ? [String(url).trim()] : [];
        }

        const raw = String(value || '').trim();
        if (!raw) return [];
        try {
            const parsed = JSON.parse(raw);
            return this.parseMedia(parsed);
        } catch {
            return raw
                .split(/\r?\n/)
                .map((item) => item.trim())
                .filter(Boolean);
        }
    }

    private serializeMedia(value: any) {
        const media = this.parseMedia(value);
        return media.length ? JSON.stringify(media) : null;
    }

    private parseBoolean(value: any) {
        if (typeof value === 'boolean') return value;
        if (typeof value === 'number') return value === 1;
        const raw = String(value || '').trim().toLowerCase();
        return raw === 'true' || raw === '1' || raw === 'yes';
    }

    private parseComments(value: any): any[] {
        if (!value) return [];
        if (Array.isArray(value)) return value;
        try {
            const parsed = JSON.parse(String(value));
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }

    private parseSources(value: any): Array<{ title: string; cote?: string; url?: string; note?: string }> {
        if (!value) return [];
        if (Array.isArray(value)) return value;
        try {
            const parsed = JSON.parse(String(value));
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return String(value)
                .split('\n')
                .map((line) => line.trim())
                .filter(Boolean)
                .map((title) => ({ title }));
        }
    }

    private formatArticle(row: any) {
        if (!row) return row;
        const userName = row.userName || row.author_name || row.authorFullName || 'RootsTunisia Admin';
        return {
            ...row,
            title: row.title || this.buildTitle(null, row.content),
            images: this.parseMedia(row.images),
            videos: this.parseMedia(row.videos),
            sources: this.parseSources(row.sources),
            comments: this.parseComments(row.comments),
            createdAt: row.created_at || row.createdAt,
            updatedAt: row.updated_at || row.updatedAt,
            userId: row.author_id,
            userName,
            author: row.author_id
                ? {
                    id: row.author_id,
                    full_name: userName,
                    fullName: userName,
                    email: row.authorEmail || null,
                }
                : null,
            isPublic: row.is_public === true || row.is_public === 1 || row.is_public === '1',
        };
    }

    private articleQuery() {
        return this.knex('articles')
            .leftJoin('users', 'articles.author_id', 'users.id')
            .select(
                'articles.*',
                'users.full_name as userName',
                'users.email as authorEmail',
            );
    }

    private async findArticleRow(id: number) {
        const article = await this.articleQuery().where('articles.id', id).first();
        if (!article) throw new NotFoundException('Article not found');
        return article;
    }

    private async ensureSeedPosts() {
        if (this.seedEnsured) return;
        if (!this.seedPromise) {
            this.seedPromise = this.seedArticlePosts()
                .then(() => {
                    this.seedEnsured = true;
                })
                .catch((error) => {
                    this.logger.warn(`Article seed skipped: ${error?.message || error}`);
                })
                .finally(() => {
                    this.seedPromise = null;
                });
        }
        await this.seedPromise;
    }

    private async cleanupMockArticles() {
        try {
            // Eradicate any previous mock test posts from the database
            await this.knex('articles')
                .where('seed_key', 'like', '%@rootstunisia.com:%')
                .orWhere('title', 'like', '%smoke%')
                .orWhere('title', 'like', '%Family archive photo%')
                .orWhere('title', 'like', '%preserved portrait%')
                .orWhere('title', 'like', '%Archive detail%')
                .orWhere('title', 'like', '%Photo note%')
                .orWhere('title', 'like', '%Gallery image%')
                .orWhere('title', 'like', '%migration story%')
                .orWhere('title', 'like', '%photo check%')
                .orWhere('images', 'like', '%seed-galleryimage%')
                .delete();
        } catch (err: any) {
            this.logger.warn(`Cleanup mock articles warning: ${err?.message || err}`);
        }
    }

    private async seedArticlePosts() {
        await this.ensureArticleSchema();
        if (!(await this.knex.schema.hasTable('users'))) return;

        // Eradicate old mock articles
        await this.cleanupMockArticles();

        const now = Date.now();
        let offset = 0;

        for (let index = 0; index < REAL_GENEALOGICAL_ARTICLES.length; index += 1) {
            const article = REAL_GENEALOGICAL_ARTICLES[index];
            const seedKey = `genealogy-monograph-14p-${index + 1}`;

            // Check if user exists for this email
            const user = await this.knex('users')
                .where({ email: article.authorEmail.toLowerCase() })
                .orWhere({ email: article.authorEmail })
                .first();

            const authorId = user ? user.id : 1;
            const authorName = user?.full_name || article.authorFullName;

            const createdAt = new Date(now - (offset + 1) * 86400 * 1000)
                .toISOString()
                .slice(0, 19)
                .replace('T', ' ');
            offset += 1;

            const existing = await this.knex('articles').where({ seed_key: seedKey }).first();
            if (existing) {
                // Update to ensure no images, 0 likes, 0 comments, and full rich text and sources
                await this.knex('articles').where({ id: existing.id }).update({
                    title: article.title,
                    category: article.category,
                    content: article.content,
                    author_id: authorId,
                    author_name: authorName,
                    images: JSON.stringify([]),
                    videos: JSON.stringify([]),
                    sources: JSON.stringify(article.sources),
                    comments: JSON.stringify([]),
                    visibility: 'public',
                    likes: 0,
                    is_public: true,
                    updated_at: createdAt,
                });
            } else {
                await this.knex('articles').insert({
                    title: article.title,
                    category: article.category,
                    content: article.content,
                    author_id: authorId,
                    author_name: authorName,
                    images: JSON.stringify([]),
                    videos: JSON.stringify([]),
                    sources: JSON.stringify(article.sources),
                    comments: JSON.stringify([]),
                    visibility: 'public',
                    likes: 0,
                    is_public: true,
                    seed_key: seedKey,
                    created_at: createdAt,
                    updated_at: createdAt,
                });
            }
        }
    }

    async listPublic() {
        await this.ensureSeedPosts();
        const rows = await this.articleQuery()
            .where((builder) => {
                builder.where('articles.is_public', true).orWhereNull('articles.is_public');
            })
            .whereNot('articles.visibility', 'private')
            .orderBy('articles.created_at', 'desc');
        return rows.map((row) => this.formatArticle(row));
    }

    async getPublic(id: number) {
        await this.ensureSeedPosts();
        const article = await this.articleQuery()
            .where('articles.id', id)
            .where((builder) => {
                builder.where('articles.is_public', true).orWhereNull('articles.is_public');
            })
            .whereNot('articles.visibility', 'private')
            .first();
        if (!article) throw new NotFoundException('Article not found');
        return this.formatArticle(article);
    }

    async listByUser(userId: number) {
        await this.ensureSeedPosts();
        const rows = await this.articleQuery()
            .where('articles.author_id', userId)
            .orderBy('articles.created_at', 'desc');
        return rows.map((row) => this.formatArticle(row));
    }

    async listAdmin() {
        await this.ensureSeedPosts();
        const rows = await this.articleQuery().orderBy('articles.created_at', 'desc');
        return rows.map((row) => this.formatArticle(row));
    }

    async findOne(id: number) {
        return this.formatArticle(await this.findArticleRow(id));
    }

    private async resolveAuthorName(userId: number, data: any) {
        const explicit = String(data.author_name || data.userName || data.user_name || '').trim();
        if (explicit) return explicit;
        const user = await this.knex('users').select('full_name').where({ id: userId }).first();
        return user?.full_name || null;
    }

    async create(data: any, userId: number) {
        await this.ensureArticleSchema();
        const content = String(data.content || '').trim();
        const title = this.buildTitle(data.title, content);
        const visibility = data.visibility || 'public';
        const isPublic =
            data.is_public !== undefined
                ? this.parseBoolean(data.is_public)
                : data.isPublic !== undefined
                    ? this.parseBoolean(data.isPublic)
                    : String(visibility).toLowerCase() !== 'private';

        const [id] = await this.knex('articles').insert({
            title,
            content,
            author_id: userId,
            author_name: await this.resolveAuthorName(userId, data),
            category: data.category || null,
            images: this.serializeMedia(data.images),
            videos: this.serializeMedia(data.videos),
            sources: data.sources ? (typeof data.sources === 'string' ? data.sources : JSON.stringify(data.sources)) : null,
            comments: JSON.stringify([]),
            visibility,
            likes: 0,
            is_public: isPublic,
            created_at: this.knex.fn.now(),
            updated_at: this.knex.fn.now(),
        });

        await this.activityService.log(userId, 'articles', `Posted article: ${title}`);
        return this.formatArticle(await this.findArticleRow(id));
    }

    async update(id: number, data: any, userId: number, userRole: number) {
        const article = await this.findArticleRow(id);
        const roleId = Number(userRole ?? 0);
        const isAdmin = roleId === 1 || roleId === 3;
        const isOwner = Number(article.author_id) === Number(userId);
        if (!isAdmin && !isOwner) throw new ForbiddenException('Forbidden');

        const updateData: any = {};
        if (data.title !== undefined) updateData.title = this.buildTitle(data.title, data.content ?? article.content);
        if (data.category !== undefined) updateData.category = data.category || null;
        if (data.content !== undefined) {
            updateData.content = String(data.content || '').trim();
            if (data.title === undefined && !article.title) {
                updateData.title = this.buildTitle(null, data.content);
            }
        }
        if (data.visibility !== undefined) {
            updateData.visibility = data.visibility;
            if (data.is_public === undefined && data.isPublic === undefined) {
                updateData.is_public = String(data.visibility).toLowerCase() !== 'private';
            }
        }
        if (data.images !== undefined) updateData.images = this.serializeMedia(data.images);
        if (data.videos !== undefined) updateData.videos = this.serializeMedia(data.videos);
        if (data.sources !== undefined) {
            updateData.sources = data.sources ? (typeof data.sources === 'string' ? data.sources : JSON.stringify(data.sources)) : null;
        }
        if (data.is_public !== undefined) updateData.is_public = this.parseBoolean(data.is_public);
        if (data.isPublic !== undefined) updateData.is_public = this.parseBoolean(data.isPublic);
        updateData.updated_at = this.knex.fn.now();

        await this.knex('articles').where('id', id).update(updateData);
        await this.activityService.log(userId, 'articles', `Updated article: ${article.title || article.content}`);
        return this.formatArticle(await this.findArticleRow(id));
    }

    async delete(id: number, userId: number, userRole: number) {
        const article = await this.findArticleRow(id);
        const roleId = Number(userRole ?? 0);
        const isAdmin = roleId === 1 || roleId === 3;
        const isOwner = Number(article.author_id) === Number(userId);
        if (!isAdmin && !isOwner) throw new ForbiddenException('Forbidden');

        await this.knex('articles').delete().where('id', id);
        await this.activityService.log(userId, 'articles', `Deleted article: ${article.title || article.content}`);
        return { message: 'Deleted' };
    }

    async like(id: number, userId: number) {
        await this.knex('articles').where('id', id).increment('likes', 1);
        const article = await this.findArticleRow(id);
        await this.activityService.log(userId, 'articles', `Liked article #${id}`);
        return { id, likes: article.likes };
    }
}
