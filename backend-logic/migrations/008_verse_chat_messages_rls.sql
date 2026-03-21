-- Migration 008: RLS for verse_chat_messages
-- Protects chat messages from unauthorized direct-client access.
ALTER TABLE verse_chat_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "member_select" ON verse_chat_messages;
CREATE POLICY "member_select" ON verse_chat_messages FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM verse_chat_memberships cm JOIN verse_sub_accounts sa ON sa.id = cm.subaccount_id WHERE cm.verse_type = verse_chat_messages.verse_type AND cm.channel_key = verse_chat_messages.channel_key AND sa.user_id = get_app_user_id()));
DROP POLICY IF EXISTS "owner_insert" ON verse_chat_messages;
CREATE POLICY "owner_insert" ON verse_chat_messages FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM verse_sub_accounts sa WHERE sa.id = verse_chat_messages.sender_subaccount_id AND sa.user_id = get_app_user_id()));
DROP POLICY IF EXISTS "owner_update" ON verse_chat_messages;
CREATE POLICY "owner_update" ON verse_chat_messages FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM verse_sub_accounts sa WHERE sa.id = verse_chat_messages.sender_subaccount_id AND sa.user_id = get_app_user_id())) WITH CHECK (EXISTS (SELECT 1 FROM verse_sub_accounts sa WHERE sa.id = verse_chat_messages.sender_subaccount_id AND sa.user_id = get_app_user_id()));
DROP POLICY IF EXISTS "owner_delete" ON verse_chat_messages;
CREATE POLICY "owner_delete" ON verse_chat_messages FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM verse_sub_accounts sa WHERE sa.id = verse_chat_messages.sender_subaccount_id AND sa.user_id = get_app_user_id()));
