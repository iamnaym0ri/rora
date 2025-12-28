import { supabase } from "../shared/db.js";

export async function fetchVersePayload(verseId) {
  const { data, error } = await supabase
    .from("verses")
    .select("payload")
    .eq("verse_id", verseId)
    .single();

  if (error) throw error;
  return data.payload;
}

export async function fetchSubAccountUser(userId, verseType) {
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("*")
    .eq("user_id", userId)
    .eq("versetype", verseType)
    .maybeSingle(); // better than .single() if it might not exist yet

  if (error) throw error;
  return data; // null if none
}