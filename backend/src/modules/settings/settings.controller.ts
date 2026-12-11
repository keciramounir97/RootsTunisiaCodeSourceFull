import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Request,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { Roles } from "../../common/decorators/roles.decorator";
import { SettingsService } from "./settings.service";
import { UpdateSettingsDto } from "./dto/settings.dto";
import { FileInterceptor, FilesInterceptor } from "@nestjs/platform-express";
import { SITE_UPLOADS_DIR } from "../../common/utils/file.utils";
import * as crypto from "crypto";
import * as multer from "multer";
import * as path from "path";

const siteImageUploadOptions = {
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, SITE_UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || "");
      cb(null, `site-${crypto.randomBytes(16).toString("hex")}${ext}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(
      path.extname(file.originalname || "").toLowerCase(),
    );
    const mimetype = allowedTypes.test(file.mimetype || "");
    if (mimetype && extname) return cb(null, true);
    return cb(new Error("Only image files are allowed"), false);
  },
};

@Controller("admin/settings")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("admin", "super_admin")
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  async getSettings() {
    return this.settingsService.getSettings();
  }

  @Put()
  async updateSettings(@Body() body: UpdateSettingsDto, @Request() req) {
    return this.settingsService.updateSettings(body, req.user.id);
  }

  @Get("payment")
  getPaymentSettings() {
    return this.settingsService.getPaymentSettings();
  }

  @Put("payment")
  updatePaymentSettings(@Body() body: any, @Request() req) {
    return this.settingsService.updatePaymentSettings(body, req.user.id);
  }

  @Get("social-credentials")
  @Roles("super_admin")
  getSocialCredentials() {
    return this.settingsService.getSocialCredentials();
  }

  @Put("social-credentials")
  @Roles("super_admin")
  updateSocialCredentials(@Body() body: any, @Request() req) {
    return this.settingsService.updateSocialCredentials(body, req.user.id);
  }
}

@Controller("social-pages")
export class PublicSocialPagesController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  getSocialPages() {
    return this.settingsService.getPublicSocialPages();
  }
}

@Controller("site-images")
export class PublicSiteImagesController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  async getSiteImages() {
    return this.settingsService.getSiteImages();
  }
}

@Controller("admin/site-images")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("admin", "super_admin")
export class AdminSiteImagesController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  async getSiteImages() {
    return this.settingsService.getSiteImages();
  }

  @Get("hero")
  async getHeroImages() {
    return this.settingsService.getSiteImages();
  }

  @Put("hero")
  async updateHeroOptions(@Body() body: any, @Request() req) {
    return this.settingsService.updateHeroOptions(body, req.user.id);
  }

  @Post("hero")
  @UseInterceptors(FilesInterceptor("images", 12, siteImageUploadOptions))
  async addHeroImages(
    @UploadedFiles() files: Express.Multer.File[],
    @Request() req,
  ) {
    return this.settingsService.addHeroImages(files, req.user.id);
  }

  @Put("hero/reorder")
  async reorderHeroImages(@Body() body: any, @Request() req) {
    const ids = Array.isArray(body?.ids) ? body.ids.map(Number) : [];
    return this.settingsService.reorderHeroImages(ids, req.user.id);
  }

  @Patch("hero/:id")
  async updateHeroImage(
    @Param("id", ParseIntPipe) id: number,
    @Body() body: any,
    @Request() req,
  ) {
    return this.settingsService.updateHeroImage(id, body, req.user.id);
  }

  @Delete("hero/:id")
  async deleteHeroImage(@Param("id", ParseIntPipe) id: number, @Request() req) {
    return this.settingsService.deleteHeroImage(id, req.user.id);
  }

  @Get("background")
  async getBackgroundImage() {
    return this.settingsService.getSiteImages();
  }

  @Put("background")
  async updateBackgroundOptions(@Body() body: any, @Request() req) {
    return this.settingsService.updateBackgroundOptions(body, req.user.id);
  }

  @Post("background")
  @UseInterceptors(FilesInterceptor("images", 12, siteImageUploadOptions))
  async addBackgroundImages(
    @UploadedFiles() files: Express.Multer.File[],
    @Request() req,
  ) {
    return this.settingsService.addBackgroundImages(files, req.user.id);
  }

  @Delete("background/:id")
  async deleteBackgroundImage(
    @Param("id", ParseIntPipe) id: number,
    @Request() req,
  ) {
    return this.settingsService.deleteBackgroundImage(id, req.user.id);
  }

  @Delete("background")
  async deleteBackgroundImages(@Request() req) {
    return this.settingsService.deleteBackgroundImages(req.user.id);
  }
}

@Controller("banner-slides")
export class PublicBannerSlidesController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  async listActiveBannerSlides() {
    return this.settingsService.listBannerSlides(true);
  }
}

@Controller("admin/banner-slides")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("admin", "super_admin")
export class AdminBannerSlidesController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  async listBannerSlides() {
    return this.settingsService.listBannerSlides(false);
  }

  @Post("seed-defaults")
  async seedHomepageDefaultBanners(@Request() req) {
    return this.settingsService.seedHomepageDefaultBanners(req.user.id);
  }

  @Post()
  @UseInterceptors(FileInterceptor("image", siteImageUploadOptions))
  async addBannerSlide(
    @UploadedFile() file: Express.Multer.File,
    @Body() body: any,
    @Request() req,
  ) {
    return this.settingsService.addBannerSlide(
      file,
      {
        width: Number(body?.width),
        height: Number(body?.height),
        title: body?.title,
      },
      req.user.id,
    );
  }

  @Put("selection")
  async setBannerSelection(@Body() body: any, @Request() req) {
    const ids = Array.isArray(body?.ids) ? body.ids.map(Number) : [];
    return this.settingsService.setBannerSelection(ids, req.user.id);
  }

  @Patch(":id")
  async updateBannerSlide(
    @Param("id", ParseIntPipe) id: number,
    @Body() body: any,
    @Request() req,
  ) {
    return this.settingsService.updateBannerSlide(
      id,
      {
        title: body?.title,
        caption: body?.caption,
        isActive:
          body?.isActive !== undefined
            ? Boolean(body.isActive)
            : body?.is_active !== undefined
              ? Boolean(body.is_active)
              : undefined,
      },
      req.user.id,
    );
  }

  @Delete(":id")
  async deleteBannerSlide(
    @Param("id", ParseIntPipe) id: number,
    @Request() req,
  ) {
    return this.settingsService.deleteBannerSlide(id, req.user.id);
  }
}

@Controller("admin/email-templates")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("admin", "super_admin")
export class AdminEmailTemplatesController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  async list() {
    return this.settingsService.listEmailTemplates();
  }

  @Post()
  async upsert(@Body() body: any) {
    return this.settingsService.upsertEmailTemplate(body);
  }
}
