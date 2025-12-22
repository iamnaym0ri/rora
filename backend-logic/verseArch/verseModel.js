import { query } from "../shared/db.js";

export async function fetchVersePayload(verseId){
    const result = await query("SELECT payload FROM verses WHERE verse_id = $1", [verseId]);
    const payload = result.rows[0].payload;
    return payload;
}

export async function fetchSubAccountuser(userId, verseType){
    const result = await query(`SELECT * FROM verse_sub_accounts WHERE user_id = $1 AND versetype = $2`, [userId, verseType]);
    const newSubAcc = result.rows[0];
    return newSubAcc;
}
 