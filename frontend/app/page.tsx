import Link from "next/link";
import { CourseList } from "@/components/CourseList";
import { HomeContinueLearning } from "@/components/ContinueLearning";
import { LearningOverviewProvider } from "@/components/LearningOverviewProvider";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { Alert } from "@/components/ui";
import { getCourseCatalog } from "@/services/api";
import type { CourseDto } from "@/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let courses: CourseDto[] = [];
  let loadError = "";
  try { courses = await getCourseCatalog(); }
  catch { loadError = "Каталог временно недоступен. Попробуйте обновить страницу."; }

  return (
    <LearningOverviewProvider>
      <div className="kit-shell">
        <SiteHeader />
        <main className="kit-page" id="main-content" tabIndex={-1}>
          <HomeContinueLearning />
          <section className="kit-home-courses" id="courses" aria-labelledby="courses-title">
            <div className="kit-program-heading">
              <h2 id="courses-title">Курсы</h2>
              <Link className="qlc-text-link text-muted" href="/courses">Все курсы →</Link>
            </div>
            {loadError ? <Alert title="Не удалось загрузить курсы" tone="warning">{loadError}</Alert> :
              courses.length ? <CourseList courses={courses} home /> :
              <Alert title="Готовим новые курсы" tone="neutral">Курсы появятся здесь после публикации.</Alert>}
          </section>
        </main>
        <SiteFooter />
      </div>
    </LearningOverviewProvider>
  );
}
