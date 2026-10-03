import * as sharedModels from "../../shared/sharedModels.js";

export async function upload(media, hashtags, tweet, type, userId, metadata = {}) {
  return await sharedModels.upload(media, hashtags, tweet, type, userId, metadata);
}

export async function allPostsWithUsersAndLikes(userId) {
  return await sharedModels.allPostsWithUsersAndLikes(userId);
}

export async function allPostsWithUsersAndLikesPaginated(userId, opts) {
  return await sharedModels.allPostsWithUsersAndLikesPaginated(userId, opts);
}

export async function getInteractionsForPost(postId) {
  return await sharedModels.getInteractionsForPost({ postId });
}

export async function createInteraction({ postId, userId, text, parent_comment_id }) {
  return await sharedModels.createInteraction({ postId, userId, text, parent_comment_id });
}

export async function toggleLike({ postId, userId }) {
  return await sharedModels.toggleLike({ postId, userId });
}

export async function getLikeActorsForPost(postId) {
  return await sharedModels.getLikeActorsForPost({ postId });
}
