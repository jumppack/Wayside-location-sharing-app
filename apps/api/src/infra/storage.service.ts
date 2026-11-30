import {
  CreateBucketCommand,
  HeadBucketCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';

/**
 * A thin wrapper over an S3-compatible store: SeaweedFS locally, AWS S3 later
 * (DESIGN.md §10.3).
 *
 * Two clients are kept on purpose. `internal` talks to the store from the API
 * process. `publicSigner` signs presigned URLs for the host that phones can
 * reach (S3_PUBLIC_ENDPOINT).
 */
@Injectable()
export class StorageService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(StorageService.name);
  readonly bucket: string;
  readonly internal: S3Client;
  readonly publicSigner: S3Client;

  constructor(config: ConfigService<Env, true>) {
    const credentials = {
      accessKeyId: config.get('S3_ACCESS_KEY', { infer: true }),
      secretAccessKey: config.get('S3_SECRET_KEY', { infer: true }),
    };
    const region = config.get('S3_REGION', { infer: true });
    this.bucket = config.get('S3_BUCKET', { infer: true });
    this.internal = new S3Client({
      endpoint: config.get('S3_ENDPOINT', { infer: true }),
      region,
      credentials,
      forcePathStyle: true,
      maxAttempts: 2,
    });
    this.publicSigner = new S3Client({
      endpoint: config.get('S3_PUBLIC_ENDPOINT', { infer: true }),
      region,
      credentials,
      forcePathStyle: true,
    });
  }

  async onModuleInit() {
    try {
      await this.ensureBucket();
    } catch (err) {
      // Don't block startup. /health reports storage as down.
      this.logger.warn(`Could not ensure bucket "${this.bucket}": ${(err as Error).message}`);
    }
  }

  onModuleDestroy() {
    this.internal.destroy();
    this.publicSigner.destroy();
  }

  async ensureBucket() {
    try {
      await this.internal.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch (err) {
      const status = err instanceof S3ServiceException ? err.$metadata.httpStatusCode : undefined;
      if (status !== 404) throw err;
      await this.internal.send(new CreateBucketCommand({ Bucket: this.bucket }));
      this.logger.log(`Created bucket "${this.bucket}"`);
    }
  }

  async ping(): Promise<void> {
    await this.internal.send(new HeadBucketCommand({ Bucket: this.bucket }));
  }
}
