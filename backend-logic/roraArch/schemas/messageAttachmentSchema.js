import { z } from 'zod';
import { normalizeMime, surfaceAllows } from '../../shared/mediaClasses.js';
import { MESSAGE_ATTACHMENT_MAX_BYTES } from '../../shared/uploadByteLimits.js';

// MAIN-B5 C5-11.6 (owner decision 2026-10-18): up to 5 attachments per message,
// slots 0-4, kept in the order the sender chose. The per-file limit is unchanged.
export const MESSAGE_ATTACHMENT_MAX_FILES = 5;
export const MESSAGE_ATTACHMENT_SLOT = /^[0-4]$/;

// Persist this source identity before uploading. It describes the local file;
// the stage registry separately records the normalized bytes stored privately.
export const messageAttachmentSourceSchema = z.object({
  name: z.string().min(1).max(255).refine(value => Boolean(value.trim()) && !/[\\/\x00-\x1f\x7f]/.test(value)),
  type: z.string().refine(value => surfaceAllows('chat', value)).transform(normalizeMime),
  size: z.number().int().positive().max(MESSAGE_ATTACHMENT_MAX_BYTES),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();

export const messageStagedAttachmentSchema = z.object({
  slot: z.number().int().min(0).max(MESSAGE_ATTACHMENT_MAX_FILES - 1),
  source: messageAttachmentSourceSchema,
}).strict();

export const messageStagedAttachmentsSchema = z.array(messageStagedAttachmentSchema).min(1).max(MESSAGE_ATTACHMENT_MAX_FILES)
  .refine(items => new Set(items.map(item => item.slot)).size === items.length);
