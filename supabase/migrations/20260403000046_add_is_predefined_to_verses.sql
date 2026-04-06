ALTER TABLE public.verses
ADD COLUMN is_predefined boolean NOT NULL DEFAULT false;

UPDATE public.verses
SET is_predefined = true
WHERE owner_user_id IS NULL;

CREATE INDEX ON public.verses (is_predefined);
