export type Role = 'teacher' | 'student' | null;

const PUBLIC_PAGES = ['/login', '/join', '/showcase'];
const STUDENT_PAGES = ['/leaderboard', '/assignments', '/questions'];

/**
 * Which pages open for whom. Anything not listed is for the teacher, so a new page starts closed.
 * This only decides what is shown: the data itself is protected in the API routes.
 */
export function pageAllowed(pathname: string, role: Role): boolean {
  const listed = (pages: string[]) => pages.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  return role === 'teacher' || listed(PUBLIC_PAGES) || (role === 'student' && listed(STUDENT_PAGES));
}
