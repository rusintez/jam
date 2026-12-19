UPDATE artifacts
SET kind = 'deck'
WHERE kind = 'site'
  AND (
    lower(title) LIKE '%deck%'
    OR lower(title) LIKE '%slide%'
    OR lower(title) LIKE '%presentation%'
    OR lower(title) LIKE '%pitch%'
    OR EXISTS (
      SELECT 1 FROM artifact_versions v
      WHERE v.id = artifacts.current_version_id
        AND (
          lower(v.entry_path) LIKE '%slide%'
          OR lower(v.entry_path) LIKE '%deck%'
          OR lower(v.entry_path) LIKE '%presentation%'
        )
    )
  );

UPDATE artifacts
SET kind = 'doc'
WHERE kind = 'site'
  AND (
    lower(title) LIKE '%brief%'
    OR lower(title) LIKE '%report%'
    OR lower(title) LIKE '%spec%'
    OR lower(title) LIKE '%proposal%'
    OR lower(title) LIKE '%memo%'
    OR lower(title) LIKE '%notes%'
    OR lower(title) LIKE '%readme%'
    OR lower(title) LIKE '%document%'
    OR lower(title) LIKE '%prd%'
    OR lower(title) LIKE 'doc%'
    OR lower(title) LIKE '% doc%'
    OR EXISTS (
      SELECT 1 FROM artifact_versions v
      WHERE v.id = artifacts.current_version_id
        AND lower(v.entry_path) LIKE '%.md'
    )
  );

UPDATE artifacts
SET kind = 'design'
WHERE kind = 'site'
  AND (
    lower(title) LIKE '%design%'
    OR lower(title) LIKE '%mockup%'
    OR lower(title) LIKE '%wireframe%'
    OR lower(title) LIKE '%prototype%'
  );

UPDATE artifacts
SET kind = 'board'
WHERE kind = 'site'
  AND (
    (lower(title) LIKE '%board%' AND lower(title) NOT LIKE '%dashboard%')
    OR lower(title) LIKE '%whiteboard%'
    OR lower(title) LIKE '%moodboard%'
  );
