import { CourseList } from "@/components/CourseList";
import { HomeContinueLearning } from "@/components/ContinueLearning";
import { LearningOverviewProvider } from "@/components/LearningOverviewProvider";
import { SiteFooter } from "@/components/SiteFooter";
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
                <main className="kit-page home-simple" id="main-content" tabIndex={-1}>
          <h1 className="sr-only">Курсы</h1>
          <HomeContinueLearning />
          <section className="home-simple-courses" id="courses" aria-label="Курсы">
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
