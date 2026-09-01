\set ON_ERROR_STOP on
\getenv rollback_approved STANDBY_ROLLBACK_APPROVED
\getenv publication_name STANDBY_PUBLICATION_NAME

SELECT :'rollback_approved' = 'YES' AS rollback_is_approved
\gset
\if :rollback_is_approved
\else
  \echo 'Refusing publication drop: STANDBY_ROLLBACK_APPROVED must equal YES.'
  \quit 3
\endif

SELECT EXISTS (
  SELECT 1 FROM pg_publication WHERE pubname = :'publication_name'
) AS publication_exists
\gset
\if :publication_exists
  DROP PUBLICATION :"publication_name";
\else
  \echo 'Publication is already absent; no action required.'
\endif
