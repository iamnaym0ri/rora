import { fetchVerifiedProviderGif, verifiedProviderGifSource, allowlistedGifUrl } from '../../../shared/externalMediaImport.js';
import { isTypedMediaError } from '../../../shared/mediaErrors.js';
import { providerGifMatchers } from '../../../mediaArch/knownContent/providerGifClearance.js';
import { RecipeCompatibilityError } from "../../shared/recipeCompatibilityGate.js";
import {prepareMessageAttachmentBytes,inspectMessageAttachmentBytes} from '../../../shared/uploadBytes.js';
import { admitKnownContent } from '../../../mediaArch/knownContent/admissionStage.js';
import { enqueueMediaPrescreen } from '../../../mediaArch/prescreen/enqueuePrescreen.js';
import { isMediaObjectWithheld } from '../../../mediaArch/withheldObjects.js';
import { SCAN_PART_CLASSES } from '../../../mediaArch/knownContent/parts/scanPartStore.js';
import { admissionClassFor } from '../../../shared/mediaClasses.js';
import crypto from "node:crypto";
import {
  ChannelHubChatAuthorityError,
  normalizeChatNumericId,
} from "../../services/channelHubChatAuthority.js";
import { filterVerseChatMessages } from "../../../moderationArch/moderationHooks.js";
import {
  AttachmentInspectionError,
  inspectAttachmentBytes,
} from "./attachmentInspection.js";
import {
  channelHubAttachmentStageReceiptSchema,
  channelHubProviderGifStageRequestSchema,
  channelHubAttachmentStageRequestSchema,
} from "./attachmentSchemas.js";
import {
  channelHubAttachmentSignedUrlTtl,
  channelHubPrivateBucket,
  PrivateAttachmentStorageError,
} from "./privateAttachmentStorage.js";

const DB_CONFLICT = "R4B01";
const DB_AUTHORITY = "R4B02";
const DB_INVALID = "R4B03";
const DB_UNAVAILABLE = "R4B04";

export class ChannelHubAttachmentError extends Error {
  constructor(code, httpStatus, publicMessage, { retryable = false } = {}) {
    super(publicMessage || code);
    this.name = "ChannelHubAttachmentError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.publicMessage = publicMessage || "Attachment unavailable";
    this.retryable = retryable;
  }
}

function mapError(error) {
  if (error instanceof RecipeCompatibilityError) return error;
  if (error instanceof ChannelHubAttachmentError
      || error instanceof ChannelHubChatAuthorityError
      || error instanceof AttachmentInspectionError) return error;
  if (isTypedMediaError(error)) return new ChannelHubAttachmentError(error.code, error.status, error.message, { retryable: error.status === 503 });
  if (error?.code === DB_CONFLICT) {
    return new ChannelHubAttachmentError("CHANNEL_HUB_ATTACHMENT_ACTION_CONFLICT", 409, "This attachment action conflicts with its original file");
  }
  if (error?.code === DB_AUTHORITY || error?.code === "R4A02") {
    return new ChannelHubAttachmentError("CHAT_TARGET_UNAVAILABLE", 404, "Chat target unavailable");
  }
  if (error?.code === DB_INVALID || error?.code === DB_UNAVAILABLE) {
    return new ChannelHubAttachmentError("CHANNEL_HUB_ATTACHMENT_INVALID", 409, "Attachment stage is unavailable");
  }
  if (error instanceof PrivateAttachmentStorageError) {
    return new ChannelHubAttachmentError("CHANNEL_HUB_ATTACHMENT_STORAGE_UNAVAILABLE", 503, "Attachment storage temporarily unavailable", { retryable: true });
  }
  return new ChannelHubAttachmentError("CHANNEL_HUB_ATTACHMENT_TEMPORARY_FAILURE", 503, "Attachment service temporarily unavailable", { retryable: true });
}

function receipt(stage) {
  return channelHubAttachmentStageReceiptSchema.parse({
    version: 1,
    stageId: stage.stageId,
    actionKey: stage.actionKey,
    target: { verseId: stage.verseId, roomId: stage.roomId, channelId: stage.channelId },
    ordinal: stage.ordinal,
    attachment: {
      name: stage.displayName,
      mediaClass: stage.mediaClass,
      mimeType: stage.mimeType,
      sizeBytes: stage.sizeBytes,
    },
    status: "verified",
    expiresAt: stage.expiresAt,
    replayed: stage.replayed,
  });
}

/** The default part store: the service-role client the private bucket already uses (loaded on first use). */
async function storeChannelHubScanParts(args) {
  const [{ supabaseAdmin }, { storeScanParts }] = await Promise.all([
    import("../../../shared/supabaseAdmin.js"), import("../../../mediaArch/knownContent/parts/scanPartStore.js")]);
  return storeScanParts({ client: supabaseAdmin, ...args });
}

export function createChannelHubAttachmentService({
  resolveAuthority,
  getActiveRecipeInstance,
  model,
  storage,
  moderationFilter = filterVerseChatMessages,
  scanParts = storeChannelHubScanParts,
  // CS6-PRESEND-1 part B: the L2 prescreen queue (never throws).
  enqueuePrescreen = enqueueMediaPrescreen,
  isWithheld = isMediaObjectWithheld,
  fetchGif = fetchVerifiedProviderGif,
} = {}) {
  if (typeof resolveAuthority !== "function") throw new TypeError("Attachment staging requires chat authority");
  if (typeof getActiveRecipeInstance !== "function") throw new TypeError("Attachment staging requires recipe identity");
  if (!model || typeof model.allocateStage !== "function") throw new TypeError("Attachment staging requires a model");
  if (!storage || typeof storage.upload !== "function") throw new TypeError("Attachment staging requires private storage");

  const providerRequests = new WeakMap();
  async function authorize(actorId, verseId, parsed) {
    const authority = await resolveAuthority({
      requestVerseId: verseId,
      actorUserId: actorId,
      roomId: parsed.roomId,
      channelId: parsed.channelId,
      action: "write",
      requireChannel: true,
    });
    const instance = await getActiveRecipeInstance(verseId);
    if (!instance || instance.status !== "active" || instance.recipe_key !== "channel_hub") {
      throw new ChannelHubAttachmentError("CHAT_TARGET_UNAVAILABLE", 404, "Chat target unavailable");
    }
    if (authority.channel?.recipe_instance_id != null
      && String(authority.channel.recipe_instance_id) !== String(instance.id)) {
      throw new ChannelHubAttachmentError("CHAT_TARGET_UNAVAILABLE", 404, "Chat target unavailable");
    }
    return authority;
  }

  // Named, then frozen: `access` delegates to `resolveAccessTarget`, and a
  // caller that destructures the service must still get a working method.
  const service = {
    async stageProviderGif({ actorUserId, pathVerseId, request } = {}) {
      try {
        const actorId = normalizeChatNumericId(actorUserId), verseId = normalizeChatNumericId(pathVerseId);
        const validation = channelHubProviderGifStageRequestSchema.safeParse(request);
        if (!validation.success) {
          throw new ChannelHubAttachmentError("CHANNEL_HUB_ATTACHMENT_INVALID", 400, "Invalid attachment request");
        }
        const parsed = validation.data;
        if (!allowlistedGifUrl(parsed.gif.url, parsed.gif.provider)) {
          throw new ChannelHubAttachmentError("external_media_unverified", 400, "Choose a GIF from Rora's GIF search");
        }
        const authority = await authorize(actorId, verseId, parsed);
        const requestHash = crypto.createHash("sha256").update(JSON.stringify(parsed.gif)).digest("hex");
        // Read before provider access. Unknown read/authority is never absence.
        const old = await model.readProviderStage({ actorUserId: actorId, verseId,
          roomId: parsed.roomId, channelId: parsed.channelId, senderSubaccountId: Number(authority.senderSubaccount.id),
          actionKey: parsed.actionKey, ordinal: parsed.ordinal, requestHash });
        if (old && ["verified", "committed"].includes(old.status)) return receipt(old);
        const file = await fetchGif(parsed.gif);
        const source = verifiedProviderGifSource(file);
        if (!source || source.provider !== parsed.gif.provider || source.providerId !== parsed.gif.providerId) {
          throw new ChannelHubAttachmentError("external_media_unverified", 400, "Choose a GIF from Rora's GIF search");
        }
        providerRequests.set(file, requestHash);
        const { gif, ...stageRequest } = parsed;
        try { return await service.stage({ actorUserId: actorId, pathVerseId: verseId, request: stageRequest, file }); }
        finally { providerRequests.delete(file); }
      } catch (error) { throw mapError(error); }
    },
    async stage({ actorUserId, pathVerseId, request, file } = {}) {
      let actorId;
      let verseId;
      let parsed;
      let inspected;
      try {
        actorId = normalizeChatNumericId(actorUserId);
        verseId = normalizeChatNumericId(pathVerseId);
        parsed = channelHubAttachmentStageRequestSchema.parse(request);
        if (!file?.buffer) throw new AttachmentInspectionError("CHANNEL_HUB_ATTACHMENT_REQUIRED", "Attachment is required");
        inspected = inspectAttachmentBytes({
          buffer: file.buffer,
          claimedMimeType: file.mimetype,
          displayName: file.originalname,
        });
      } catch (error) {
        throw mapError(error);
      }

      let authority;
      try { authority = await authorize(actorId, verseId, parsed); } catch (error) { throw mapError(error); }
      const source = providerRequests.has(file) ? verifiedProviderGifSource(file) : null;
      const requestHash = source ? providerRequests.get(file) : null;

      // CHILD-SAFETY-L1 (pipeline L1 / D2-L5; iMac review PS-SAFE-API-709): the
      // non-transforming checks, then the known-content check on the ORIGINAL
      // bytes, before the safe decoder re-encodes them and before any stage row
      // or private-bucket object exists. A match answers like any byte refusal;
      // a hold is the retryable 503.
      try { inspectMessageAttachmentBytes(file,{surface:'channelHub'}); } catch(error) { throw new ChannelHubAttachmentError(error.code||"INVALID_ATTACHMENT",error.status||400,error.message); }
      const originalBytes = file.buffer;
      const originalName = file.originalname || null;
      let known = null;
      try {
        known = await admitKnownContent({
          bytes: originalBytes, mime: inspected.mimeType, mediaClass: inspected.mediaClass, uploaderUserId: Number(actorId),
          context: { folder: `verse/${verseId}/channel-hub`, originalName, uploadContext: file.roraUploadContext || null },
        });
      } catch (error) {
        if (error?.knownContent === "blocked") {
          throw new AttachmentInspectionError("CHANNEL_HUB_ATTACHMENT_CONTENT_MISMATCH", "Attachment content does not match its declared type");
        }
        // CS-1 (PS-SAFE-API-906): a file the pipeline can't check (over a limit,
        // carrying an embedded file, unparseable) is a permanent refusal.
        if (error?.knownContent === "refused") throw new ChannelHubAttachmentError(error.code, error.status || 400, error.message);
        throw new ChannelHubAttachmentError("CHANNEL_HUB_ATTACHMENT_TEMPORARY_FAILURE", 503, "Attachment service temporarily unavailable", { retryable: true });
      }
      try { await prepareMessageAttachmentBytes(file,{surface:'channelHub'}); inspected=inspectAttachmentBytes({buffer:file.buffer,claimedMimeType:file.mimetype,displayName:file.originalname}); } catch(error) { throw new ChannelHubAttachmentError(error.code||"INVALID_ATTACHMENT",error.status||400,error.message); }
      const stageId = crypto.randomUUID();
      const objectKey = `channel-hub/stages/${stageId}/${crypto.randomBytes(16).toString("hex")}`;
      let stage;
      try {
        const proof = source ? { v: 1, requestHash, provider: source.provider, providerId: source.providerId,
          sourceSha256: source.sourceSha256, sha256: inspected.sha256, mimeType: inspected.mimeType,
          sizeBytes: inspected.sizeBytes, matchers: providerGifMatchers(known) } : null;
        stage = await (proof ? model.allocateProviderStage : model.allocateStage)({
          stageId,
          actorUserId: actorId,
          verseId,
          roomId: parsed.roomId,
          channelId: parsed.channelId,
          senderSubaccountId: Number(authority.senderSubaccount.id),
          actionKey: parsed.actionKey,
          ordinal: parsed.ordinal,
          bucket: channelHubPrivateBucket(),
          objectKey,
          ...inspected,
          ...(proof ? {proof} : {}),
        });
        if (stage?.status === "committed" || stage?.status === "verified") return receipt(stage);
      } catch (error) {
        throw mapError(error);
      }

      let storedBytes;
      try {
        try {
          await storage.upload({
            objectKey: stage.objectKey,
            bytes: file.buffer,
            mimeType: inspected.mimeType,
          });
        } catch {
          // Upload responses can be lost. Reading the same server-generated key
          // resolves the ambiguity without allocating another durable object.
        }
        storedBytes = await storage.download({ bucket: stage.bucket, objectKey: stage.objectKey });
        await model.markUploaded({ stageId: stage.stageId, actorUserId: actorId, actionKey: parsed.actionKey });
      } catch (error) {
        try {
          await model.recordFailure({
            stageId: stage.stageId,
            actorUserId: actorId,
            actionKey: parsed.actionKey,
            category: "storage_unavailable",
            terminal: false,
          });
        } catch { /* primary storage error remains authoritative */ }
        throw mapError(error);
      }

      let storedInspection;
      try {
        storedInspection = inspectAttachmentBytes({
          buffer: storedBytes,
          claimedMimeType: inspected.mimeType,
          displayName: inspected.displayName,
        });
        if (
          storedInspection.sha256 !== inspected.sha256
          || storedInspection.sizeBytes !== inspected.sizeBytes
          || storedInspection.mimeType !== inspected.mimeType
        ) throw new AttachmentInspectionError("CHANNEL_HUB_ATTACHMENT_STORED_MISMATCH", "Stored attachment verification failed");
      } catch (error) {
        try {
          await model.recordFailure({
            stageId: stage.stageId,
            actorUserId: actorId,
            actionKey: parsed.actionKey,
            category: "verification_mismatch",
            terminal: true,
          });
        } catch { /* preserve content-verification error */ }
        try { await storage.remove({ bucket: stage.bucket, objectKey: stage.objectKey }); } catch { /* cleanup worker retries */ }
        throw mapError(error);
      }

      try {
        stage = await model.markVerified({
          stageId: stage.stageId,
          actorUserId: actorId,
          actionKey: parsed.actionKey,
          sha256: storedInspection.sha256,
          sizeBytes: storedInspection.sizeBytes,
          mimeType: storedInspection.mimeType,
        });
      } catch (error) {
        throw mapError(error);
      }
      // CS-1 chunk 2b (PS-SAFE-API-906): the parts L1 cleared become transient scan inputs for the nudity
      // check (L2), registered against this verified stage. It never fails the attachment: without a
      // registered set the message waits for a person, as before. The class is the database's (from MIME).
      const partClass = admissionClassFor({ mime: storedInspection.mimeType });
      if (SCAN_PART_CLASSES.has(String(partClass)) && known?.scanParts?.length) {
        try {
          await scanParts({ ownerId: Number(actorId), bucket: stage.bucket, parentKey: stage.objectKey,
            parentSha256: storedInspection.sha256, parentClass: partClass, parts: known.scanParts });
        } catch { /* never fails the attachment (the default store never throws) */ }
      }
      // CS6-PRESEND-1 part B (cs6-presend; migration 23): this stage is stored, verified and L1-cleared before Send:
      // queue the L2 prescreen of the stored bytes for their owner. Never fails the attachment.
      if (!source) await enqueuePrescreen({ ownerId: Number(actorId), sha256: storedInspection.sha256, bucket: stage.bucket, objectKey: stage.objectKey,
        mime: storedInspection.mimeType, mediaClass: partClass, surface: "channel_hub", stageExpiresAt: stage.expiresAt });
      try {
        return receipt(stage);
      } catch (error) {
        throw mapError(error);
      }
    },

    // The authority, alone. Every check that decides whether this viewer may
    // read these bytes lives here and nowhere else, so the two things that
    // consume it — the access receipt and the byte route — cannot drift apart
    // and cannot each grow their own idea of who is allowed.
    //
    // Order is security-critical and unchanged from the original access():
    // resolve the target inside this verse, prove chat read authority on the
    // exact room and channel, then run the moderation filter. A viewer who
    // fails any of them gets NOT_FOUND, never a reason.
    async resolveAccessTarget({ actorUserId, pathVerseId, messageId, attachmentId } = {}) {
      let actorId;
      let verseId;
      try {
        actorId = normalizeChatNumericId(actorUserId);
        verseId = normalizeChatNumericId(pathVerseId);
      } catch (error) {
        throw mapError(error);
      }
      try {
        const target = await model.getAccessTarget({ messageId, attachmentId, viewerUserId: actorId });
        if (!target || target.verseId !== verseId) {
          throw new ChannelHubAttachmentError("CHANNEL_HUB_ATTACHMENT_NOT_FOUND", 404, "Attachment unavailable");
        }
        await resolveAuthority({
          requestVerseId: verseId,
          actorUserId: actorId,
          roomId: target.roomId,
          channelId: target.channelId,
          action: "read",
          requireChannel: true,
        });
        const filtered = await moderationFilter([target.message], actorId);
        const visibility = filtered[0]?._moderation?.viewerVisibility;
        // PS-SWEEP 19 (CS-6 G1, contract cs6-send-2026-10-31.2): the sender opens their own attachment while
        // its media check is open, as for any of their own media. Only when the database said so for THIS
        // viewer (owner_held is returned to the sender alone) and the filter shows the sender's own held view.
        const ownHeld = target.ownerHeld === true && visibility === "under_review_notice"
          && target.message.user_id != null && Number(target.message.user_id) === actorId;
        if (!filtered[0] || !(new Set(["full", "full_audit", "own_content"]).has(visibility) || ownHeld)) {
          throw new ChannelHubAttachmentError("CHANNEL_HUB_ATTACHMENT_NOT_FOUND", 404, "Attachment unavailable");
        }

        // Presentation metadata, read only after authority has passed. It is
        // never an authority input — it decides how the bytes are labelled, not
        // whether they are served. Worth having: the S3 import wrote every
        // object in this bucket as application/octet-stream, so the row is the
        // only place the real type still exists.
        const presentation = typeof model.getAttachmentPresentation === "function"
          ? await model.getAttachmentPresentation({ messageId, attachmentId })
          : null;

        return {
          bucket: target.bucket,
          objectKey: target.objectKey,
          mimeType: presentation?.mimeType || null,
          filename: presentation?.displayName || null,
          mediaClass: presentation?.mediaClass || null,
          sizeBytes: presentation?.sizeBytes ?? null,
        };
      } catch (error) {
        throw mapError(error);
      }
    },

    // The signed-URL form. Retained because it is the tested minting path and
    // because a Storage-signed URL is still the right answer for any
    // server-to-server caller; the browser no longer receives one.
    async access({ actorUserId, pathVerseId, messageId, attachmentId } = {}) {
      const target = await service.resolveAccessTarget({ actorUserId, pathVerseId, messageId, attachmentId });
      // The L1 object fence (mediaArch/withheldObjects.js): a withheld object answers like a missing attachment;
      // fail-closed when the fence cannot answer (retryable, nothing minted).
      let withheld;
      try { withheld = await isWithheld({ bucket: target.bucket, objectKey: target.objectKey }); }
      catch { throw new ChannelHubAttachmentError("CHANNEL_HUB_ATTACHMENT_STORAGE_UNAVAILABLE", 503, "Attachment storage temporarily unavailable", { retryable: true }); }
      if (withheld) throw new ChannelHubAttachmentError("CHANNEL_HUB_ATTACHMENT_NOT_FOUND", 404, "Attachment unavailable");
      try {
        return storage.sign({
          bucket: target.bucket,
          objectKey: target.objectKey,
          expiresInSeconds: channelHubAttachmentSignedUrlTtl(),
        });
      } catch (error) {
        throw mapError(error);
      }
    },
  };

  return Object.freeze(service);
}

export const __test = Object.freeze({ mapError, receipt });
