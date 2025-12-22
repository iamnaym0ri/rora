import { query } from "../shared/db.js";
import { withTransaction } from "../shared/dbTransaction.js";

export async function saveUser(username, password, name, email) {
  const result = await query(
    "INSERT INTO rora (username, name, email, password) VALUES ($1, $2, $3, $4) RETURNING *",
    [username, name, email, password]
  );
  const user = result.rows[0];
  await query(
    `INSERT INTO user_profiles (user_id) 
         VALUES ($1)`,
    [user.id]
  );
  return user;
}

export async function findUser(email) {
  const result = await query("SELECT * FROM rora WHERE email = $1", [email]);
  const user = result.rows[0];
  return user;
}

export async function findUserByIdentifier(identifier) {
  let result;

  if (!isNaN(Number(identifier))) {
    result = await query(
      "SELECT * FROM rora WHERE email = $1 OR username = $1 OR id = $2",
      [identifier, Number(identifier)]
    );
  } else {
    result = await query(
      "SELECT * FROM rora WHERE email = $1 OR username = $1",
      [identifier]
    );
  }

  const user = result.rows[0];
  return user;
}

export async function findUserProfile(userId) {
  const result = await query(`SELECT * FROM user_profiles WHERE user_id = $1`, [
    userId,
  ]);
  const profile = result.rows[0];
  return profile;
}

export async function subAccCreation(user, type) {
  const defaultSubData = {
    username: user.username,
    pfp: user.pfp,
    banner: user.banner,
    bio: user.bio,
    name: user.name
  }

  const result = await query(
    `INSERT INTO verse_sub_accounts (user_id, versetype, profiledata, acc_settings) VALUES ($1, $2, $3, $4) RETURNING *`,
    [user.id, type, defaultSubData, {}]
  );

  const sub = result.rows[0];

  return sub;
}

export async function editUserProfile(bio, pfp, banner, userId) {
  const result = await query(
    `UPDATE user_profiles SET bio = $1, profile_picture = $2, banner_picture = $3 WHERE user_id = $4 RETURNING *`,
    [bio, pfp, banner, userId]
  );
  const newUserProfile = result.rows[0];
  return newUserProfile;
}

export async function notification(reciverId, senderId, type, sType, message, sendersMsg, link, pfp, status) {
  if(type === "friend_request"){
    const result = await query(
      `INSERT INTO notifications (user_id, sender_id, type, message, link, pfp) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [reciverId, senderId, type, message, link, pfp]
    );

    const result2 = await query(
      `INSERT INTO notifications (user_id, sender_id, type, message, link, pfp, senders_notification) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [senderId, reciverId, sType, sendersMsg, link, pfp, true]
    );

    const newNotification = result.rows[0];
    const sendersNotification = result2.rows[0];

    return {
      newNotification,
      sendersNotification
    };
  }else if(type === "notify"){
    const result = await query(
      `INSERT INTO notifications (user_id, sender_id, type, message, link, pfp, friend_status) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [reciverId, senderId, type, message, link, pfp, status]
    );

    const newNotification = result.rows[0];
    return newNotification;
  }else{
    return null;
  }
  
}

export async function getNotifications(userId) {
  const result = await query(
    `SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC`,
    [userId]
  );

  const notification = result.rows;
  return notification;
}

export async function prevFriendReqst(reciverId, senderId, duplicate, other) {
  //Duplicate checks if you already sent friend request
  if(duplicate){
    const result = await query(
      `SELECT * FROM notifications WHERE sender_id = $1 AND user_id = $2`,
      [reciverId, senderId]
    );

    const previousFriendRequest = result.rows;
    console.log(previousFriendRequest);
    return previousFriendRequest;
  }else if(other){
    //Other checks if friend request was accepted
    const result = await query(
      `SELECT * FROM notifications WHERE sender_id = $1 AND user_id = $2 AND type = $3`,
      [reciverId, senderId, 'notify']
    );

    const previousFriendRequest = result.rows;
    console.log(previousFriendRequest);
    return previousFriendRequest;
  }else{
    const result = await query(
      `SELECT * FROM notifications WHERE sender_id = $1 AND user_id = $2`,
      [senderId, reciverId]
    );

    const previousFriendRequest = result.rows;
    return previousFriendRequest;
  }
  
}

export async function updateTag(id, state) {
  if(state === "accept"){
    const result = await query(
      `UPDATE notifications SET friend_status = $1 WHERE sender_id = $2 AND type = $3 RETURNING *`,
      ["accepted", id, "friend_request"]
    );

    const updated = result.rows[0];
    console.log("updated is: ", updated);
    return updated
  }
  const result = await query(
    `UPDATE notifications SET friend_status = $1 WHERE user_id = $2 AND type = $3 RETURNING *`,
    ["rejected", id, "friend_request"]
  );

  const updated = result.rows[0];
  return updated;
}

export async function friends(user_id, friends_id){
  const result = await query(
    `INSERT INTO friends (user_id, friend_id) VALUES ($1, $2) RETURNING *`,
    [user_id, friends_id]
  );

  const newFriend = result.rows[0];
  return newFriend;
}

export async function myFriends(user_id){
  const result = await query (
    `SELECT * FROM friends WHERE user_id = $1`,
    [user_id]
  );

  const friends = result.rows;
  return friends;
}

export async function removeFriend(friendId, friendU, friendPfp, id) {
  return withTransaction(async (client) => {
    // 1️⃣ Update notifications (attempt pattern A)
    let result = await client.query(
      `UPDATE notifications
       SET friend_status = $1
       WHERE sender_id = $2 AND user_id = $3 AND type = $4 AND link IS NOT NULL
       RETURNING *`,
      ["removed", friendId, id, "notify"]
    );

    let result2 = await client.query(
      `UPDATE notifications
       SET friend_status = $1
       WHERE sender_id = $2 AND user_id = $3 AND type = $4
       RETURNING *`,
      ["removed", id, friendId, "friend_request"]
    );

    // 2️⃣ Fallback pattern
    if (result.rowCount === 0 && result2.rowCount === 0) {
      result = await client.query(
        `UPDATE notifications
         SET friend_status = $1
         WHERE sender_id = $2 AND user_id = $3 AND type = $4
         RETURNING *`,
        ["removed", friendId, id, "friend_request"]
      );

      result2 = await client.query(
        `UPDATE notifications
         SET friend_status = $1
         WHERE sender_id = $2 AND user_id = $3 AND type = $4
         RETURNING *`,
        ["removed", id, friendId, "notify"]
      );
    }

    // 3️⃣ Remove from friends table (both directions)
    const result3 = await client.query(
      `DELETE FROM friends WHERE user_id = $1 AND friend_id = $2 RETURNING *`,
      [id, friendId]
    );

    const result4 = await client.query(
      `DELETE FROM friends WHERE user_id = $1 AND friend_id = $2 RETURNING *`,
      [friendId, id]
    );

    // 4️⃣ Insert notification
    const result5 = await client.query(
      `INSERT INTO notifications
       (user_id, sender_id, type, message, link, pfp, friend_status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        id,
        friendId,
        "notify",
        `@${friendU} has been removed from your friends list.`,
        null,
        friendPfp,
        "removed"
      ]
    );

    // 5️⃣ Final integrity check
    if (
      result3.rowCount === 0 ||
      result4.rowCount === 0 ||
      result5.rowCount === 0
    ) {
      throw new Error("Friend removal incomplete");
    }

    return true;
  });
}


export async function upload(media, hashtags, tweet, type, userId) {
  let result;
  
  if(type === "post"){
     result = await query(
      `INSERT INTO rora_posts (user_id, verse_subaccount_id, post_type, text_content, media, hashtags, mentions, post_location, visibility, metadata) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [userId, null, "post", null, media, hashtags, [], {}, "public", {} ]
    )
  }else{
     result = await query(
      `INSERT INTO rora_posts (user_id, verse_subaccount_id, post_type, text_content, media, hashtags, mentions, post_location, visibility, metadata) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [userId, null, "tweet", tweet, null, null, [], {}, "public", {} ]
    )
  }
   const upload = result.rows;
   return upload;
}

export async function allPostsWithUsersAndLikes(userId) {
  const result = await query(`
    SELECT
      p.*,
      jsonb_build_object(
        'id', u.id,
        'username', u.username,
        'pfp', prof.profile_picture
      ) AS user,
      EXISTS (
        SELECT 1
        FROM rora_post_likes l
        WHERE l.post_id = p.id
          AND l.user_id = $1
      ) AS liked_by_me
    FROM rora_posts p
    JOIN rora u ON u.id = p.user_id
    LEFT JOIN user_profiles prof ON prof.user_id = u.id
    ORDER BY p.created_at DESC
  `, [userId]);

  return result.rows;
}


export async function getInteractionsForPost(postId) {
  const result = await query(`
    SELECT
      c.*,
      jsonb_build_object(
        'id', u.id,
        'username', u.username,
        'pfp', prof.profile_picture
      ) AS user
    FROM rora_comments c
    JOIN rora u ON u.id = c.user_id
    LEFT JOIN user_profiles prof ON prof.user_id = u.id
    WHERE c.post_id = $1
      AND c.parent_comment_id IS NULL
    ORDER BY c.created_at DESC
  `, [postId]);

  return result.rows;
}

export async function createInteraction({ postId, userId, text, parent_comment_id }) {
  return await withTransaction( async (client) => {
      const result = await client.query(`
          INSERT INTO rora_comments (post_id, user_id, text, parent_comment_id)
          VALUES ($1, $2, $3, $4)
          RETURNING *
        `, [postId, userId, text, parent_comment_id]
      );

    const comment = result.rows[0];

    // increment comment count ONLY for top-level comments
    if (!parent_comment_id) {
      await client.query(`
        UPDATE rora_posts
        SET comment_count = comment_count + 1
        WHERE id = $1
      `, [postId]);
    }

    // fetch user info and attach it
    const userRes = await client.query(`
      SELECT
        u.id,
        u.username,
        prof.profile_picture AS pfp
      FROM rora u
      LEFT JOIN user_profiles prof ON prof.user_id = u.id
      WHERE u.id = $1
    `, [userId]);

    return {
      ...comment,
      user: userRes.rows[0]
    };
  })
}

export async function toggleLike({ postId, userId }) {
  return await withTransaction(async (client) => {

    let liked;

    // Check if like exists
    const existsRes = await client.query(
      `SELECT 1 FROM rora_post_likes WHERE post_id = $1 AND user_id = $2`,
      [postId, userId]
    );

    if (existsRes.rowCount > 0) {
      // UNLIKE      
      await client.query(
        `DELETE FROM rora_post_likes WHERE post_id = $1 AND user_id = $2`,
        [postId, userId]
      );

      await client.query(
        `UPDATE rora_posts
         SET like_count = GREATEST(like_count - 1, 0)
         WHERE id = $1`,
        [postId]
      );

      liked = false;

    } else {
      // LIKE
      await client.query(
        `INSERT INTO rora_post_likes (post_id, user_id)
         VALUES ($1, $2)`,
        [postId, userId]
      );

      await client.query(
        `UPDATE rora_posts
         SET like_count = like_count + 1
         WHERE id = $1`,
        [postId]
      );

      liked = true;
    }

    const countRes = await client.query(
      `SELECT like_count FROM rora_posts WHERE id = $1`,
      [postId]
    );

    return {
      liked,
      like_count: countRes.rows[0].like_count
    };
  });
}

