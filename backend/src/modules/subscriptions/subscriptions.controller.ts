import {
    Controller,
    Get,
    Post,
    Put,
    Patch,
    Delete,
    Param,
    Body,
    UseGuards,
    Request,
    ParseIntPipe,
    Query,
    UseInterceptors,
    UploadedFile,
    BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { SubscriptionsService } from './subscriptions.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { PAYMENT_PROOF_UPLOADS_DIR } from '../../common/utils/file.utils';
import * as crypto from 'crypto';
import * as multer from 'multer';
import * as path from 'path';

const paymentProofUploadOptions = {
    storage: multer.diskStorage({
        destination: (_req, _file, cb) => cb(null, PAYMENT_PROOF_UPLOADS_DIR),
        filename: (_req, file, cb) => {
            const ext = path.extname(file.originalname || '') || '.bin';
            cb(null, `proof-${crypto.randomBytes(16).toString('hex')}${ext}`);
        },
    }),
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        const allowedTypes = /jpeg|jpg|png|gif|webp|pdf/;
        const extname = allowedTypes.test(
            path.extname(file.originalname || '').toLowerCase(),
        );
        const mimetype =
            allowedTypes.test((file.mimetype || '').split('/').pop() || '') ||
            /^(image\/(jpeg|jpg|png|gif|webp)|application\/pdf)$/i.test(
                file.mimetype || '',
            );
        if (mimetype && extname) return cb(null, true);
        return cb(
            new Error('Only image (jpeg/png/gif/webp) or PDF files are allowed'),
            false,
        );
    },
};

@Controller()
export class SubscriptionsController {
    constructor(private readonly service: SubscriptionsService) {}

    @Get('subscriptions/tiers')
    async listTiers() {
        return this.service.listTiers();
    }

    @Get('subscriptions/tiers/:id')
    async getTier(@Param('id', ParseIntPipe) id: number) {
        return this.service.getTier(id);
    }

    @Get('subscriptions/tiers/:id/access')
    async getPageAccess(@Param('id', ParseIntPipe) id: number) {
        return this.service.getPageAccess(id);
    }

    @Get('my/subscription')
    @UseGuards(JwtAuthGuard)
    async getMySubscription(@Request() req) {
        return this.service.getUserSubscription(req.user.id);
    }

    @Post('my/subscription')
    @UseGuards(JwtAuthGuard)
    async createMySubscription(@Body() body: { tier_id: number }, @Request() req) {
        const userId: number = Number(req.user.id);
        return this.service.createSubscription({ user_id: userId, tier_id: body.tier_id });
    }

    @Post('my/subscription/:id/cancel')
    @UseGuards(JwtAuthGuard)
    async cancelMySubscription(@Param('id', ParseIntPipe) id: number, @Request() req) {
        return this.service.cancelSubscription(id, req.user.id);
    }

    // ===== PAYMENT ENDPOINTS =====

    @Get('payment-settings')
    @UseGuards(JwtAuthGuard)
    async getPaymentSettings() {
        return this.service.getPaymentSettings();
    }

    @Post('my/subscription/payment/proof')
    @UseGuards(JwtAuthGuard)
    @UseInterceptors(FileInterceptor('proof', paymentProofUploadOptions))
    async uploadPaymentProof(@UploadedFile() file?: Express.Multer.File) {
        if (!file?.filename) {
            throw new BadRequestException('Payment proof file is required');
        }
        return { path: `/uploads/payment-proofs/${file.filename}` };
    }

    @Post('my/subscription/payment')
    @UseGuards(JwtAuthGuard)
    @UseInterceptors(FileInterceptor('proof', paymentProofUploadOptions))
    async submitPayment(
        @UploadedFile() file: Express.Multer.File | undefined,
        @Body()
        body: {
            tier_id: number | string;
            amount: number | string;
            currency?: string;
            payment_method?: string;
            proof_url?: string;
            notes?: string;
        },
        @Request() req,
    ) {
        if (!file?.filename) {
            throw new BadRequestException(
                'Payment proof file is required / Preuve de paiement requise (image ou PDF)',
            );
        }
        const proofUrl = `/uploads/payment-proofs/${file.filename}`;
        return this.service.submitPayment({
            user_id: req.user.id,
            tier_id: Number(body.tier_id),
            amount: Number(body.amount),
            currency: body.currency,
            payment_method: body.payment_method,
            proof_url: proofUrl,
            notes: undefined,
        });
    }

    @Get('my/subscription/payments')
    @UseGuards(JwtAuthGuard)
    async listMyPayments(@Request() req) {
        return this.service.listMyPayments(req.user.id);
    }

    // ===== ADMIN ENDPOINTS =====

    @Get('admin/subscriptions')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(1, 3)
    async listAll() {
        return this.service.listAllSubscriptions();
    }

    @Get('admin/subscription-payments')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(1, 3)
    async listAllPayments(@Query('status') status?: string) {
        return this.service.listAllPayments(status);
    }

    @Get('admin/subscription-payments/flagged')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(1, 3)
    async listFlaggedPayments() {
        return this.service.listFlaggedPayments();
    }

    @Patch('admin/subscription-payments/:id/review')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(3)
    async reviewPayment(
        @Param('id', ParseIntPipe) id: number,
        @Body()
        body: {
            decision: 'approved' | 'rejected';
            admin_message?: string;
            flag?: 'refund' | 'false_payment' | 'fraudulent' | null;
        },
        @Request() req,
    ) {
        return this.service.reviewPayment(
            id,
            req.user.id,
            body.decision,
            body.admin_message,
            body.flag,
        );
    }

    @Patch('admin/subscription-payments/:id/flag')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(3)
    async setPaymentFlag(
        @Param('id', ParseIntPipe) id: number,
        @Body() body: { flag: 'refund' | 'false_payment' | 'fraudulent' | null },
    ) {
        return this.service.setPaymentFlag(id, body.flag ?? null);
    }

    @Delete('admin/subscription-payments/:id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(3)
    async deletePayment(@Param('id', ParseIntPipe) id: number) {
        return this.service.deletePayment(id);
    }

    @Patch('admin/users/:userId/subscription')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(3)
    async upgradeUser(
        @Param('userId', ParseIntPipe) userId: number,
        @Body() body: { tier_id: number },
        @Request() req,
    ) {
        return this.service.upgradeUserSubscription(userId, body.tier_id, req.user.id);
    }

    // ===== Tier feature flags (redesign parity) =====

    @Get('admin/subscription-tiers')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(1, 3)
    async listTiersForAdmin() {
        return this.service.listTiersForAdmin();
    }

    @Get('admin/subscription-tier-features')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(1, 3)
    async listTierFeatures() {
        return this.service.listTierFeatures();
    }

    @Post('admin/subscription-tier-features')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(3)
    async createFeature(@Body() body: { featureKey: string; label: string }) {
        return this.service.createFeature(body.featureKey, body.label);
    }

    @Delete('admin/subscription-tier-features/:featureKey')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(3)
    async deleteFeature(@Param('featureKey') featureKey: string) {
        return this.service.deleteFeature(featureKey);
    }

    @Put('admin/subscription-tier-features/:tierId/:featureKey')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(3)
    async setTierFeature(
        @Param('tierId', ParseIntPipe) tierId: number,
        @Param('featureKey') featureKey: string,
        @Body() body: { enabled: boolean },
    ) {
        return this.service.setTierFeature(tierId, featureKey, body.enabled);
    }

    // ===== CREATION QUOTA LIMIT ENDPOINTS =====

    @Get('my/quotas')
    @UseGuards(JwtAuthGuard)
    async getMyQuotas(@Request() req) {
        return this.service.getUserQuotas(req.user.id);
    }

    @Get('admin/users/:userId/quotas')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(1, 3)
    async getUserQuotasForAdmin(@Param('userId', ParseIntPipe) userId: number) {
        return this.service.getUserQuotas(userId);
    }

    @Patch('admin/subscription-tiers/:id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(3)
    async updateTierContent(
        @Param('id', ParseIntPipe) id: number,
        @Body()
        body: {
            name?: string;
            price?: number;
            badge?: string;
            description?: string;
            tagline?: string;
            features?: string[] | string;
            is_active?: boolean;
        },
    ) {
        return this.service.updateTierContent(id, body);
    }

    @Patch('admin/subscription-tiers/:id/limits')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(3)
    async updateTierLimits(
        @Param('id', ParseIntPipe) id: number,
        @Body() body: { max_trees?: number; max_gallery?: number; max_audios?: number; max_documents?: number; max_individuals?: number; max_sources?: number; max_notes?: number; max_tasks?: number },
    ) {
        return this.service.updateTierLimits(id, body);
    }

    @Patch('admin/users/:userId/limits')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(3)
    async updateUserLimits(
        @Param('userId', ParseIntPipe) userId: number,
        @Body() body: { custom_max_trees?: number | null; custom_max_gallery?: number | null; custom_max_audios?: number | null; custom_max_documents?: number | null; custom_max_individuals?: number | null; custom_max_sources?: number | null; custom_max_notes?: number | null; custom_max_tasks?: number | null },
    ) {
        return this.service.updateUserLimits(userId, body);
    }

    // ===== PUBLIC CURRENCIES & PAYMENT METHODS =====

    @Get('currencies')
    async getPublicCurrencies() {
        return this.service.listCurrencies(true);
    }

    @Get('payment-methods')
    async getPublicPaymentMethods() {
        return this.service.listPaymentMethods(true);
    }

    // ===== SUPER ADMIN CURRENCIES (TAUX DE CHANGE) =====

    @Get('admin/currencies')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(1, 3)
    async getAdminCurrencies() {
        return this.service.listCurrencies(false);
    }

    @Post('admin/currencies')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(3)
    async addCurrency(@Body() body: { code: string; name?: string; symbol?: string; rate: number; is_base?: boolean }) {
        return this.service.addCurrency(body);
    }

    @Put('admin/currencies/:id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(3)
    async updateCurrency(
        @Param('id', ParseIntPipe) id: number,
        @Body() body: { name?: string; symbol?: string; rate?: number; is_active?: boolean; is_base?: boolean }
    ) {
        return this.service.updateCurrency(id, body);
    }

    @Delete('admin/currencies/:id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(3)
    async deleteCurrency(@Param('id', ParseIntPipe) id: number) {
        return this.service.deleteCurrency(id);
    }

    // ===== SUPER ADMIN PAYMENT METHODS (ADD / EDIT / REMOVE) =====

    @Get('admin/payment-methods')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(1, 3)
    async getAdminPaymentMethods() {
        return this.service.listPaymentMethods(false);
    }

    @Post('admin/payment-methods')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(3)
    async addPaymentMethod(
        @Body() body: { code?: string; name: string; account_details?: string; instructions?: string; fee_note?: string; badge?: string; sort_order?: number }
    ) {
        return this.service.addPaymentMethod(body);
    }

    @Put('admin/payment-methods/:id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(3)
    async updatePaymentMethod(
        @Param('id', ParseIntPipe) id: number,
        @Body() body: { name?: string; account_details?: string; instructions?: string; fee_note?: string; badge?: string; is_active?: boolean; sort_order?: number }
    ) {
        return this.service.updatePaymentMethod(id, body);
    }

    @Delete('admin/payment-methods/:id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(3)
    async deletePaymentMethod(@Param('id', ParseIntPipe) id: number) {
        return this.service.deletePaymentMethod(id);
    }
}
