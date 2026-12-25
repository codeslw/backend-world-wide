import { BadRequestException } from '@nestjs/common';
import { AvatarsService, CRM_PHOTO_FOLDER } from './avatars.service';

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const file = (buffer: Buffer, size = buffer.length) =>
  ({
    buffer,
    size,
    originalname: 'Aziza Karimova.png',
    mimetype: 'image/png',
  }) as Express.Multer.File;

function setup(current: string | null = null) {
  const storage = {
    uploadFile: jest.fn().mockResolvedValue('avatars/new.jpg'),
    getPublicUrl: (key: string) => `https://files.test/${key}`,
    getStorageKey: (url: string) => url.replace('https://files.test/', ''),
    deleteFile: jest.fn().mockResolvedValue(true),
  };
  const prisma = {
    user: {
      findUnique: jest.fn().mockResolvedValue({ avatarUrl: current }),
      update: jest.fn(),
    },
    partnerStudent: { update: jest.fn() },
  };
  const service = new AvatarsService(storage as any, prisma as any);
  return { service, storage, prisma };
}

describe('AvatarsService', () => {
  it('stores an image by its content, without the original name', async () => {
    const { service, storage } = setup();
    await expect(service.store(file(jpeg))).resolves.toBe(
      'https://files.test/avatars/new.jpg',
    );
    expect(storage.uploadFile).toHaveBeenCalledWith(
      expect.objectContaining({ originalname: 'photo.jpg', mimetype: 'image/jpeg' }),
      'avatars',
    );
  });

  it.each([
    ['nothing', undefined],
    ['a file that only claims to be an image', file(Buffer.from('<svg/>'))],
    ['a file over 5 MB', file(jpeg, 5 * 1024 * 1024 + 1)],
  ])('refuses %s', async (_name, upload) => {
    const { service, storage } = setup();
    await expect(service.store(upload as any)).rejects.toThrow(
      BadRequestException,
    );
    expect(storage.uploadFile).not.toHaveBeenCalled();
  });

  it('deletes the replaced photo', async () => {
    const { service, storage, prisma } = setup('https://files.test/avatars/old.jpg');
    await service.setForUser('u1', file(jpeg));
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { avatarUrl: 'https://files.test/avatars/new.jpg' },
    });
    expect(storage.deleteFile).toHaveBeenCalledWith('avatars/old.jpg');
  });

  it('never deletes a file outside the folder it was asked about', async () => {
    const { service, storage } = setup();
    await service.discard('https://files.test/uploads/passport.pdf');
    await service.discard('https://files.test/avatars/a.jpg', CRM_PHOTO_FOLDER);
    await service.discard('https://files.test/avatars/crm/../x.jpg', CRM_PHOTO_FOLDER);
    expect(storage.deleteFile).not.toHaveBeenCalled();
  });
});
