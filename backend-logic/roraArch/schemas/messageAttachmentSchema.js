import { z } from 'zod';
import { normalizeMime, surfaceAllows } from '../../shared/mediaClasses.js';
import { MESSAGE_ATTACHMENT_MAX_BYTES } from '../../shared/uploadByteLimits.js';

// Persist this source identity before uploading. It describes the local file;
// the stage registry separately records the normalized bytes stored privately.
export const messageAttachmentSourceSchema = z.object({
  name: z.string().min(1).max(255).refine(value => Boolean(value.trim()) && !/[\\/\x00-\x1f\x7f]/.test(value)),
  type: z.string().refine(value => surfaceAllows('chat', value)).transform(normalizeMime),
  size: z.number().int().positive().max(MESSAGE_ATTACHMENT_MAX_BYTES),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();

export const messageStagedAttachmentSchema = z.object({
  slot: z.number().int().min(0).max(2),
  source: messageAttachmentSourceSchema,
}).strict();

export const messageStagedAttachmentsSchema = z.array(messageStagedAttachmentSchema).min(1).max(3)
  .refine(items => new Set(items.map(item => item.slot)).size === items.length);
