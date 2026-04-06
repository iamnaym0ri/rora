CREATE OR REPLACE FUNCTION set_verse_id_from_id()
RETURNS trigger AS $$
BEGIN
  IF NEW.verse_id IS NULL THEN
    NEW.verse_id := NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_set_verse_id ON public.verses;
CREATE TRIGGER trg_set_verse_id
BEFORE INSERT ON public.verses
FOR EACH ROW EXECUTE FUNCTION set_verse_id_from_id();
