import "dotenv/config";
import pg from "pg";

const connectionString = String(process.env.DATABASE_URL || "").trim();
if (!connectionString) {
  throw new Error("DATABASE_URL is required");
}

const client = new pg.Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
});
const repairPredefinedMemberships = process.argv.includes("--repair-predefined-memberships");

await client.connect();

try {
  const query = async (text, values = []) => (await client.query(text, values)).rows;
  const report = {};

  report.constraints = await query(`
    SELECT conname, pg_get_constraintdef(oid) AS definition
      FROM pg_constraint
     WHERE conrelid = to_regclass($1)
     ORDER BY conname
  `, ["public.verse_memberships"]);

  report.subaccountsWithoutMembership = await query(`
    SELECT count(*)::int AS total,
           count(*) FILTER (WHERE v.is_predefined)::int AS predefined,
           count(*) FILTER (WHERE v.owner_user_id = sa.user_id)::int AS owned
      FROM verse_sub_accounts sa
      JOIN verses v ON v.verse_id = sa.verse_id
      LEFT JOIN verse_memberships vm
        ON vm.user_id = sa.user_id AND vm.verse_id = sa.verse_id
     WHERE sa.verse_id IS NOT NULL
       AND sa.deactivated_at IS NULL
       AND sa.purged_at IS NULL
       AND v.status = $1
       AND vm.id IS NULL
  `, ["active"]);

  report.membershipsWithoutSubaccount = await query(`
    SELECT count(*)::int AS total,
           count(*) FILTER (WHERE v.is_predefined)::int AS predefined,
           count(*) FILTER (WHERE v.owner_user_id = vm.user_id)::int AS owned
      FROM verse_memberships vm
      JOIN verses v ON v.verse_id = vm.verse_id
      LEFT JOIN verse_sub_accounts sa
        ON sa.id = vm.subaccount_id AND sa.user_id = vm.user_id
     WHERE vm.status = $1
       AND sa.id IS NULL
       AND v.status = $1
  `, ["active"]);

  report.multipleActiveDefaults = await query(`
    SELECT count(*)::int AS users
      FROM (
        SELECT user_id
          FROM verse_sub_accounts
         WHERE is_default = true AND deactivated_at IS NULL
         GROUP BY user_id
        HAVING count(*) > 1
      ) duplicates
  `);

  report.missingMembershipRoles = await query(`
    SELECT CASE WHEN v.owner_user_id = sa.user_id THEN $1 ELSE $2 END AS derived_role,
           count(*)::int AS total
      FROM verse_sub_accounts sa
      JOIN verses v ON v.verse_id = sa.verse_id
      LEFT JOIN verse_memberships vm
        ON vm.user_id = sa.user_id AND vm.verse_id = sa.verse_id
     WHERE sa.verse_id IS NOT NULL
       AND sa.deactivated_at IS NULL
       AND sa.purged_at IS NULL
       AND v.status = $3
       AND vm.id IS NULL
     GROUP BY 1
     ORDER BY 1
  `, ["owner", "member", "active"]);

  report.muteStorage = await query(`
    SELECT count(*) FILTER (WHERE vm.metadata->>'muted' = $1)::int AS legacy_membership_muted,
           count(*) FILTER (
             WHERE sa.acc_settings->'verse_settings'->'notifications'->>'muted' = $1
           )::int AS canonical_subaccount_muted
      FROM verse_memberships vm
      LEFT JOIN verse_sub_accounts sa ON sa.id = vm.subaccount_id
     WHERE vm.status = $2
  `, ["true", "active"]);

  if (repairPredefinedMemberships) {
    await client.query("BEGIN");
    try {
      const repaired = await query(`
        INSERT INTO verse_memberships (
          verse_id, user_id, role, subaccount_id, status, joined_at, metadata
        )
        SELECT sa.verse_id,
               sa.user_id,
               $1,
               sa.id,
               $2,
               COALESCE(sa.created_at, clock_timestamp()),
               '{}'::jsonb
          FROM verse_sub_accounts sa
          JOIN verses v ON v.verse_id = sa.verse_id
          LEFT JOIN verse_memberships vm
            ON vm.user_id = sa.user_id AND vm.verse_id = sa.verse_id
         WHERE sa.verse_id IS NOT NULL
           AND sa.deactivated_at IS NULL
           AND sa.purged_at IS NULL
           AND v.status = $2
           AND v.is_predefined = true
           AND v.owner_user_id IS DISTINCT FROM sa.user_id
           AND vm.id IS NULL
        ON CONFLICT (verse_id, user_id) DO NOTHING
        RETURNING id
      `, ["member", "active"]);
      report.repair = { predefinedMembershipsInserted: repaired.length };
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  }

  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} finally {
  await client.end();
}
