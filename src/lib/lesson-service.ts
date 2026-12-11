// Lesson service - fetch lessons from database
import { createPublicServerClient } from './db';
import type { Lesson, LessonDrill } from './db';

/**
 * Public catalogue reads run on the server, where the browser-only
 * `supabase` proxy is deliberately blocked. Use a token-free anon client
 * instead so RLS still applies with `auth.uid() IS NULL`.
 */
function db() {
  return createPublicServerClient();
}

/**
 * Get all lessons from database
 */
export async function getAllLessons(): Promise<Lesson[]> {
  try {
    const { data, error } = await db()
      .from('lessons')
      .select('*')
      .order('sort_order', { ascending: true });

    if (error) {
      console.error('Error fetching lessons:', error);
      return [];
    }

    return (data || []) as Lesson[];
  } catch (err) {
    console.error('Exception fetching lessons:', err);
    return [];
  }
}

/**
 * Get a specific lesson by ID with all its drills
 */
export async function getLessonWithDrills(lessonId: string): Promise<(Lesson & { drills?: LessonDrill[] }) | null> {
  try {
    const { data: lesson, error: lessonError } = await db()
      .from('lessons')
      .select('*')
      .eq('id', lessonId)
      .single();

    if (lessonError) {
      console.error('Error fetching lesson:', lessonError);
      return null;
    }

    const { data: drills, error: drillsError } = await db()
      .from('lesson_drills')
      .select('*')
      .eq('lesson_id', lessonId)
      .order('drill_order', { ascending: true });

    if (drillsError) {
      console.error('Error fetching drills:', drillsError);
    }

    return {
      ...(lesson as Lesson),
      drills: (drills || []) as LessonDrill[],
    };
  } catch (err) {
    console.error('Exception fetching lesson with drills:', err);
    return null;
  }
}

/**
 * Get lessons filtered by level
 */
export async function getLessonsByLevel(
  level: 'Beginner' | 'Intermediate' | 'Advanced'
): Promise<Lesson[]> {
  try {
    const { data, error } = await db()
      .from('lessons')
      .select('*')
      .eq('level', level)
      .order('sort_order', { ascending: true });

    if (error) {
      console.error('Error fetching lessons by level:', error);
      return [];
    }

    return (data || []) as Lesson[];
  } catch (err) {
    console.error('Exception fetching lessons by level:', err);
    return [];
  }
}

/**
 * Get lessons filtered by category
 */
export async function getLessonsByCategory(category: string): Promise<Lesson[]> {
  try {
    const { data, error } = await db()
      .from('lessons')
      .select('*')
      .eq('category', category)
      .order('sort_order', { ascending: true });

    if (error) {
      console.error('Error fetching lessons by category:', error);
      return [];
    }

    return (data || []) as Lesson[];
  } catch (err) {
    console.error('Exception fetching lessons by category:', err);
    return [];
  }
}

/**
 * Get word drill lessons
 */
export async function getWordDrills(): Promise<Lesson[]> {
  try {
    const { data, error } = await db()
      .from('lessons')
      .select('*')
      .eq('is_word_drill', true)
      .order('sort_order', { ascending: true });

    if (error) {
      console.error('Error fetching word drills:', error);
      return [];
    }

    return (data || []) as Lesson[];
  } catch (err) {
    console.error('Exception fetching word drills:', err);
    return [];
  }
}

/**
 * Get paragraph lessons
 */
export async function getParagraphLessons(): Promise<Lesson[]> {
  try {
    const { data, error } = await db()
      .from('lessons')
      .select('*')
      .eq('is_paragraph', true)
      .order('sort_order', { ascending: true });

    if (error) {
      console.error('Error fetching paragraph lessons:', error);
      return [];
    }

    return (data || []) as Lesson[];
  } catch (err) {
    console.error('Exception fetching paragraph lessons:', err);
    return [];
  }
}

/**
 * Get lessons by row (home-row, top-row, bottom-row)
 */
export async function getLessonsByRow(row: 'home-row' | 'top-row' | 'bottom-row'): Promise<Lesson[]> {
  try {
    const { data, error } = await db()
      .from('lessons')
      .select('*')
      .eq('category', row)
      .order('sort_order', { ascending: true });

    if (error) {
      console.error('Error fetching lessons by row:', error);
      return [];
    }

    return (data || []) as Lesson[];
  } catch (err) {
    console.error('Exception fetching lessons by row:', err);
    return [];
  }
}

/**
 * Sanitize a free-text lesson search query before embedding it in a
 * PostgREST `.or()` filter.
 *
 * PostgREST splits `.or()` on top-level commas and treats `(`, `)`, `"` and
 * `'` as filter syntax, so unsanitized input can break out of the intended
 * `title.ilike.%…%,description.ilike.%…%` shape (filter injection). Stripping
 * those characters keeps the query a plain literal, and the 100-char cap
 * bounds filter length.
 */
export function sanitizeLessonSearchQuery(query: string): string {
  return query
    .replace(/[,()"'%_\\]/g, '')
    .trim()
    .slice(0, 100);
}

/**
 * Search lessons by title
 */
export async function searchLessons(query: string): Promise<Lesson[]> {
  try {
    const q = sanitizeLessonSearchQuery(query);
    if (!q) return [];
    const { data, error } = await db()
      .from('lessons')
      .select('*')
      .or(`title.ilike.%${q}%,description.ilike.%${q}%`)
      .order('sort_order', { ascending: true });

    if (error) {
      console.error('Error searching lessons:', error);
      return [];
    }

    return (data || []) as Lesson[];
  } catch (err) {
    console.error('Exception searching lessons:', err);
    return [];
  }
}

/**
 * Get lesson drills for a specific lesson
 */
export async function getLessonDrills(lessonId: string): Promise<LessonDrill[]> {
  try {
    const { data, error } = await db()
      .from('lesson_drills')
      .select('*')
      .eq('lesson_id', lessonId)
      .order('drill_order', { ascending: true });

    if (error) {
      console.error('Error fetching drills:', error);
      return [];
    }

    return (data || []) as LessonDrill[];
  } catch (err) {
    console.error('Exception fetching drills:', err);
    return [];
  }
}
