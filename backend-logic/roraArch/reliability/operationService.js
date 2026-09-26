import { reliableCommentAccess } from './reliableCommentAccess.js';
import { OPERATION_TABLES, readOperationResult, operationError } from './operationIdentity.js';
import * as messagingModel from '../models/messagingModel.js';
import { isBlocked } from '../models/blockModel.js';
import { accessiblePostReference } from '../services/mainPostAccess.js';
import { projectMainMessageForResponse } from '../services/messagingService.js';
import { toMainContentRow, toInteractionRow } from '../contracts/mainContentContract.js';
import { subjectVisible } from '../../pushArch/pushEligibility.js';
import { logger } from '../../shared/logger.js';
// Only the three opt-in create operations have receipts. This endpoint cannot
// execute, queue or replay any mutation; it returns the authoritative outcome.
export async function getOperationResult(req,res) {
  const userId=Number(req.user?.id || req.session?.user?.id), kind=String(req.params.kind), id=String(req.params.operationId);
  if (!userId) return res.status(401).json({code:'unauthenticated'});
  if (!OPERATION_TABLES[kind] || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return res.status(400).json({code:'invalid_operation_identity'});
  const unavailable=()=>res.status(410).json({code:'operation_committed_unavailable',committed:true});
  try {
    const row=await readOperationResult({userId,kind,id});
    if (!row) return res.status(404).json({code:'operation_not_found'});
    let result;
    if (kind==='main_message') {
      const thread=await messagingModel.getThreadForUser(userId,row.thread_id,{limit:1});
      if (!thread || !await subjectVisible('main_dm_message',row.id)) return unavailable();
      if (thread.thread?.kind==='dm') {
        const peer=(thread.thread.participants || []).find(person=>Number(person.userId)!==userId);
        if (peer && await isBlocked(userId,peer.userId)) return unavailable();
      }
      const message=await messagingModel.findMessageForParticipant({userId,threadId:row.thread_id,messageId:row.id});
      if (!message) return unavailable();
      result={message:'Message sent',threadId:row.thread_id,payload:projectMainMessageForResponse(message)};
    } else {
      const postId=kind==='main_post'?row.id:row.post_id;
      const post = await accessiblePostReference(postId,userId);
      if (!post || !await subjectVisible(kind==='main_post'?'post':'comment',row.id)) return unavailable();
      if (kind === "main_comment" && post.verse_type != null) await reliableCommentAccess(req,post,userId,{compatibility:false});
      const user=req.session?.user || req.user;
      const author={userId,username:user.username,displayName:user.name,pfp:user.pfp};
      result=kind==='main_post'?toMainContentRow(row,author,false):{interaction:toInteractionRow(row,author)};
    }
    return res.json({state:'confirmed',operationId:id,result});
  } catch(error) {
    const known=operationError(error);
    if(known)return res.status(known.status).json(known.body);
    logger.warn({context:'reliableActions.resolve',code:error?.code},'Submission outcome unavailable');
    return res.status(503).json({code:'operation_status_unavailable'});
  }
}
