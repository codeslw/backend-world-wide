import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../db/prisma.service';
import { DigitalOceanService } from '../digital-ocean/digital-ocean.service';

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/** Photos of accounts and students. */
export const PHOTO_FOLDER = 'avatars';
/** Photos of people who exist only in edu-crm; it may delete these. */
export const CRM_PHOTO_FOLDER = 'avatars/crm';

const STARTS = (...bytes: number[]) => (file: Buffer) =>
  bytes.every((byte, i) => file[i] === byte);

/** Recognised by content: the name and MIME type are whatever the sender says. */
const IMAGE_TYPES = [
  { ext: 'jpg', mime: 'image/jpeg', matches: STARTS(0xff, 0xd8, 0xff) },
  {
    ext: 'png',
    mime: 'image/png',
    matches: STARTS(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
  },
  {
    ext: 'webp',
    mime: 'image/webp',
    matches: (file: Buffer) =>
      file.toString('latin1', 0, 4) === 'RIFF' &&
      file.toString('latin1', 8, 12) === 'WEBP',
  },
];

@Injectable()
export class AvatarsService {
  private readonly logger = new Logger(AvatarsService.name);

  constructor(
    private readonly storage: DigitalOceanService,
    private readonly prisma: PrismaService,
  ) {}

  /** Stores an image and returns its public URL. */
  async store(
    file: Express.Multer.File | undefined,
    folder: string = PHOTO_FOLDER,
  ): Promise<string> {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Choose a photo to upload');
    }
    if (file.size > MAX_PHOTO_BYTES) {
      throw new BadRequestException('The photo must be 5 MB or smaller');
    }
    const type = IMAGE_TYPES.find((t) => t.matches(file.buffer));
    if (!type) {
      throw new BadRequestException('The photo must be a JPEG, PNG or WebP image');
    }
    // The original name is left out: it can carry the person's name.
    const key = await this.storage.uploadFile(
      { ...file, originalname: `photo.${type.ext}`, mimetype: type.mime },
      folder,
    );
    return this.storage.getPublicUrl(key);
  }

  /** Deletes a stored photo. Best effort: nothing points at it any more. */
  async discard(
    url: string | null | undefined,
    folder: string = PHOTO_FOLDER,
  ): Promise<void> {
    if (!url) return;
    const key = this.storage.getStorageKey(url);
    if (!key.startsWith(`${folder}/`) || key.includes('..')) return;
    try {
      await this.storage.deleteFile(key);
    } catch (error) {
      this.logger.warn(`Old photo was not deleted: ${error.message}`);
    }
  }

  async setForUser(userId: string, file: Express.Multer.File | undefined) {
    const user = await this.findUser(userId);
    const avatarUrl = await this.store(file);
    await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl },
    });
    await this.discard(user.avatarUrl);
    return { avatarUrl };
  }

  async clearForUser(userId: string) {
    const user = await this.findUser(userId);
    if (user.avatarUrl) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { avatarUrl: null },
      });
      await this.discard(user.avatarUrl);
    }
    return { avatarUrl: null };
  }

  /** `current` is the photo the student has now; the caller checks access. */
  async setForStudent(
    studentId: string,
    current: string | null,
    file: Express.Multer.File | undefined,
  ) {
    const photoUrl = await this.store(file);
    await this.prisma.partnerStudent.update({
      where: { id: studentId },
      data: { photoUrl },
    });
    await this.discard(current);
    return { photoUrl };
  }

  async clearForStudent(studentId: string, current: string | null) {
    if (current) {
      await this.prisma.partnerStudent.update({
        where: { id: studentId },
        data: { photoUrl: null },
      });
      await this.discard(current);
    }
    return { photoUrl: null };
  }

  private async findUser(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { avatarUrl: true },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }
}
