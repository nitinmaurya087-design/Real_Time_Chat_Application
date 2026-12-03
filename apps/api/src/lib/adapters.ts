import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { env } from '../config/env.js';

export interface EmailProvider {
  isConfigured(): boolean;
  sendVerificationEmail(to: string, token: string): Promise<{ delivered: boolean; devToken?: string }>;
  sendPasswordResetEmail(to: string, token: string): Promise<{ delivered: boolean; devToken?: string }>;
}

class DevConsoleEmailProvider implements EmailProvider {
  isConfigured(): boolean {
    return false;
  }
  async sendVerificationEmail(to: string, token: string) {
    if (env.NODE_ENV !== 'test') {
      console.info(`[DevEmailAdapter] Verification token for ${to}: ${token}`);
    }
    return { delivered: false, devToken: env.NODE_ENV === 'production' ? undefined : token };
  }
  async sendPasswordResetEmail(to: string, token: string) {
    if (env.NODE_ENV !== 'test') {
      console.info(`[DevEmailAdapter] Password reset token for ${to}: ${token}`);
    }
    return { delivered: false, devToken: env.NODE_ENV === 'production' ? undefined : token };
  }
}

export interface PushProvider {
  isConfigured(): boolean;
  sendPush(tokens: string[], title: string, body: string, data?: Record<string, string>): Promise<{ sent: number; configured: boolean }>;
}

class UnconfiguredPushProvider implements PushProvider {
  isConfigured(): boolean {
    return false;
  }
  async sendPush() {
    return { sent: 0, configured: false };
  }
}

export interface StorageProvider {
  saveObject(buffer: Buffer, ext: string): Promise<{ storageKey: string; checksum: string }>;
  readObject(storageKey: string): Promise<Buffer>;
  deleteObject(storageKey: string): Promise<void>;
}

class LocalStorageProvider implements StorageProvider {
  private baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = path.resolve(process.cwd(), baseDir);
  }

  async saveObject(buffer: Buffer, ext: string) {
    await fs.mkdir(this.baseDir, { recursive: true });
    const safeExt = ext.replace(/[^a-zA-Z0-9.]/g, '');
    const storageKey = `${crypto.randomUUID()}${safeExt}`;
    const checksum = crypto.createHash('sha256').update(buffer).digest('hex');
    await fs.writeFile(path.join(this.baseDir, storageKey), buffer);
    return { storageKey, checksum };
  }

  async readObject(storageKey: string): Promise<Buffer> {
    const safeKey = path.basename(storageKey);
    return fs.readFile(path.join(this.baseDir, safeKey));
  }

  async deleteObject(storageKey: string): Promise<void> {
    const safeKey = path.basename(storageKey);
    await fs.unlink(path.join(this.baseDir, safeKey)).catch(() => undefined);
  }
}

export const emailProvider: EmailProvider = new DevConsoleEmailProvider();
export const pushProvider: PushProvider = new UnconfiguredPushProvider();
export const storageProvider: StorageProvider = new LocalStorageProvider(env.STORAGE_LOCAL_DIR);
