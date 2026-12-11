// Public lesson catalogue.
//
// Primary source is the database. When the database is empty or unconfigured
// (common on fresh deploys), fall back to the bundled 61-lesson curriculum so
// the API never serves a blank catalogue.
import { NextRequest, NextResponse } from 'next/server';
import { getAllLessons } from '@/lib/lesson-service';
import { getAllCurriculumLessons } from '@/lib/curriculum/curriculum-data';
import type { Lesson, RowCategoryType } from '@/lib/types';

const ROW_CATEGORIES = new Set<RowCategoryType>([
  'home-row',
  'top-row',
  'bottom-row',
  'mixed-row',
  'kar-row',
  'hasanta-row',
  'phola-row',
  'conjunct-row',
  'special-row',
  'number-row',
  'words-row',
]);

function toTier(level: number): Lesson['level'] {
  if (level <= 4) return 'Beginner';
  if (level <= 8) return 'Intermediate';
  return 'Advanced';
}

/** Static, always-available catalogue derived from the bundled curriculum. */
function getFallbackLessons(): Lesson[] {
  return getAllCurriculumLessons().map((curriculum) => {
    const text = curriculum.sections
      .flatMap((section) => section.items ?? [])
      .join(' ')
      .trim();
    const drills = curriculum.sections.flatMap((section) => section.drills ?? []);
    const row = ROW_CATEGORIES.has(curriculum.moduleId as RowCategoryType)
      ? (curriculum.moduleId as RowCategoryType)
      : undefined;

    return {
      id: curriculum.id,
      title: curriculum.title,
      level: toTier(curriculum.level),
      text,
      drills,
      row,
      isWordDrill: curriculum.moduleId.includes('word'),
    } satisfies Lesson;
  });
}

export async function GET(request: NextRequest) {
  try {
    const stored = await getAllLessons();

    // DB rows keep their original shape for admin/editor consumers; only
    // fall back when there is genuinely nothing stored.
    const lessons: unknown[] = stored.length > 0 ? stored : getFallbackLessons();

    const category = request.nextUrl.searchParams.get('category');
    const level = request.nextUrl.searchParams.get('level');
    const filtered = lessons.filter((item) => {
      if (category && 'row' in (item as Record<string, unknown>) && (item as Lesson).row !== category) {
        return false;
      }
      if (level && 'level' in (item as Record<string, unknown>) && (item as Lesson).level !== level) {
        return false;
      }
      return true;
    });

    return NextResponse.json({
      success: true,
      data: filtered,
      count: filtered.length,
    });
  } catch (error) {
    console.error('Error in GET /api/lessons:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch lessons' },
      { status: 500 },
    );
  }
}
