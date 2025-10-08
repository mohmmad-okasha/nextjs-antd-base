import { Storage, File as MegaFile } from 'megajs';

export type MegaAuth = {
  email: string;
  password: string;
};

export async function getMegaStorage() {
  const email = process.env.MEGA_EMAIL;
  const password = process.env.MEGA_PASSWORD;
  if (!email || !password) throw new Error('MEGA credentials are not configured (MEGA_EMAIL, MEGA_PASSWORD)');
  const storage = await new Storage({ email, password }).ready;
  return storage;
}

export async function uploadBufferToMega(buffer: Buffer, filename: string, folderPath?: string) {
  const storage = await getMegaStorage();

  // Navigate to folder if provided (e.g., "Backups/CompanyA")
  let parent: any = storage.root;
  if (folderPath) {
    const parts = folderPath.split('/').filter(Boolean);
    for (const part of parts) {
      // Find existing folder by name
      let child = parent.children?.find((c: any) => c.name === part && c.directory);
      if (!child) {
        // Create folder if missing
        child = await parent.mkdir(part);
      }
      parent = child;
    }
  }

  // Some environments require Uint8Array
  const data = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const uploaded = await parent.upload({ name: filename }, data);
  const file = uploaded.complete ? await uploaded.complete : uploaded;
  const link = await file.link();
  return { file, url: link as string };
}

export async function downloadMegaPublicFile(url: string): Promise<Buffer> {
  if (!url) throw new Error('Invalid MEGA URL');
  const file = MegaFile.fromURL(url);
  await file.loadAttributes();
  const data = await file.downloadBuffer();
  return Buffer.from(data);
}

export async function deleteMegaFileByPath(folderPath: string, filename: string): Promise<boolean> {
  const storage = await getMegaStorage();
  let parent: any = storage.root;
  if (folderPath) {
    const parts = folderPath.split('/').filter(Boolean);
    for (const part of parts) {
      const child = parent.children?.find((c: any) => c.name === part && c.directory);
      if (!child) return false; // folder not found
      parent = child;
    }
  }
  const target = parent.children?.find((c: any) => !c.directory && c.name === filename);
  if (!target) return false;
  if (typeof target.delete === 'function') {
    await target.delete(true);
    return true;
  }
  if (typeof target.unlink === 'function') {
    await target.unlink(true);
    return true;
  }
  return false;
}
