// MAIN-B4 operator proposal only. No rows rewritten; fails if legacy duplicates
// exist. Preflight duplicates and include in the single reviewed release scope.
export const batch4ReportDuplicateSql = `
CREATE UNIQUE INDEX IF NOT EXISTS content_reports_reporter_subject_uidx
ON public.content_reports (reporter_user_id, subject_type, subject_id)
WHERE reporter_user_id IS NOT NULL;
`;
