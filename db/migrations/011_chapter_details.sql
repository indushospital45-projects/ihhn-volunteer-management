-- 011: Chapter (table sub_chapters) details: country, region and WhatsApp group link. Only adds nullable columns.

ALTER TABLE sub_chapters ADD COLUMN IF NOT EXISTS country text;
ALTER TABLE sub_chapters ADD COLUMN IF NOT EXISTS region text;
ALTER TABLE sub_chapters ADD COLUMN IF NOT EXISTS whatsapp_group_link text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sub_chapters_whatsapp_https') THEN
    ALTER TABLE sub_chapters ADD CONSTRAINT sub_chapters_whatsapp_https
      CHECK (whatsapp_group_link IS NULL OR whatsapp_group_link ~* '^https://[^\s]+$');
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS sub_chapters_country_idx ON sub_chapters (lower(country));
CREATE INDEX IF NOT EXISTS sub_chapters_region_idx ON sub_chapters (lower(region));
