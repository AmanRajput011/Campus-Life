-- Campus Life Global Exam Type Standardization Migration
-- Approved examination types ONLY:
--   1. PUT       -> PUT (Pre-University Test)
--   2. EXTERNAL  -> External Semester Examination (AKTU)

BEGIN;

-- Safely remove obsolete unreferenced exam types (CT-1, CT-2, etc.)
-- Rows referenced by any academic content table are intentionally preserved
-- for manual review rather than silently reassigned or deleted.
DELETE FROM "examination_types" et
WHERE et."code" NOT IN ('PUT', 'EXTERNAL')
  AND NOT EXISTS (SELECT 1 FROM "study_materials" sm WHERE sm."examination_type_id" = et."id")
  AND NOT EXISTS (SELECT 1 FROM "important_questions" iq WHERE iq."examination_type_id" = et."id")
  AND NOT EXISTS (SELECT 1 FROM "previous_year_papers" pyq WHERE pyq."examination_type_id" = et."id")
  AND NOT EXISTS (SELECT 1 FROM "examination_coverage" ec WHERE ec."examination_type_id" = et."id");

-- Standardize approved labels, descriptions, and sort order
UPDATE "examination_types"
SET "name" = 'PUT (Pre-University Test)',
    "description" = 'Pre-University Test covering the full semester syllabus.',
    "sort_order" = 1
WHERE "code" = 'PUT';

UPDATE "examination_types"
SET "name" = 'External Semester Examination (AKTU)',
    "description" = 'Final AKTU external university theory semester examination.',
    "sort_order" = 2
WHERE "code" = 'EXTERNAL';

-- Enforce database-level integrity so no other exam type codes can be inserted
ALTER TABLE "examination_types"
  ADD CONSTRAINT "exam_types_code_check"
  CHECK ("code" IN ('PUT', 'EXTERNAL'));

COMMIT;
