import Link from "next/link";
import { CourseArtwork } from "@/components/DesignKit";
import type { CourseDto } from "@/types";

export function CourseCard({ course, home = false }: { course: CourseDto; home?: boolean }) {
  const href = `/courses/${course.slug}`;
  return <article className={`kit-course-card ${home ? "kit-course-card--home" : ""}`}>
    <Link aria-label={`О курсе «${course.title}»`} className="kit-course-card-art" href={href}>
      <CourseArtwork title={course.title} />
    </Link>
    <div className="kit-course-card-body">
      <h3><Link href={href}>{course.title}</Link></h3>
      <p className="kit-description">{course.description}</p>
    </div>
  </article>;
}
