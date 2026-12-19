import Link from "next/link";
import { CourseList } from "@/components/CourseList";
import { HomeContinueLearning } from "@/components/ContinueLearning";
import { LearningOverviewProvider } from "@/components/LearningOverviewProvider";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { SignedOutOnly } from "@/components/SignedOutOnly";
import { Alert, ButtonLink } from "@/components/ui";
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
          <p className="qlc-eyebrow text-acid">Обучение / QLC</p>
          <h1>Программирование через практику</h1>
          <p className="kit-lead">Короткая теория, задачи и проверка решений. Выберите курс и учитесь в своём темпе.</p>
          <div className="kit-home-actions">
            <ButtonLink href="#courses">Выбрать курс →</ButtonLink>
            <SignedOutOnly>
              <Link className="qlc-text-link" href="/register">Создать аккаунт →</Link>
            </SignedOutOnly>
          </div>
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
