package com.qlc.api.services;

/** Static catalogue of the 30 profile achievements; progress is computed from existing data. */
public enum AchievementDefinition {
  FIRST_TOPIC("Achievement-01", "Первая тема", "Прочитана первая тема курса.", "Теория"),
  FIRST_TASK("Achievement-02", "Первая задача", "Решена первая задача.", "Практика"),
  FIVE_SOLUTIONS("Achievement-03", "Пять решений", "Решены пять разных задач.", "Практика"),
  TEN_SOLUTIONS("Achievement-04", "Десять решений", "Решены десять разных задач.", "Практика"),
  TWENTY_FIVE_SOLUTIONS("Achievement-05", "Двадцать пять решений", "Решены двадцать пять разных задач.", "Практика"),
  FIFTY_SOLUTIONS("Achievement-06", "Пятьдесят решений", "Решены пятьдесят разных задач.", "Практика"),
  FIRST_MODULE("Achievement-07", "Первый модуль", "Завершён первый модуль курса.", "Курсы"),
  THREE_MODULES("Achievement-08", "Три модуля", "Завершены три модуля курса.", "Курсы"),
  FIVE_MODULES("Achievement-09", "Пять модулей", "Завершены пять модулей курса.", "Курсы"),
  FIRST_COURSE("Achievement-10", "Первый курс", "Завершён первый курс.", "Курсы"),
  TWO_COURSES("Achievement-11", "Два курса", "Завершены два курса.", "Курсы"),
  TEN_TOPICS("Achievement-12", "Десять тем", "Прочитаны десять тем курса.", "Теория"),
  TWENTY_FIVE_TOPICS("Achievement-13", "Двадцать пять тем", "Прочитаны двадцать пять тем курса.", "Теория"),
  FIFTY_TOPICS("Achievement-14", "Пятьдесят тем", "Прочитаны пятьдесят тем курса.", "Теория"),
  THREE_DAY_STREAK("Achievement-15", "Три дня практики", "Задачи решались три дня подряд.", "Регулярность"),
  SEVEN_DAY_STREAK("Achievement-16", "Неделя практики", "Задачи решались семь дней подряд.", "Регулярность"),
  FOURTEEN_DAY_STREAK("Achievement-17", "Две недели практики", "Задачи решались четырнадцать дней подряд.", "Регулярность"),
  THIRTY_DAY_STREAK("Achievement-18", "Месяц практики", "Задачи решались тридцать дней подряд.", "Регулярность"),
  RETURN_TO_TOPIC("Achievement-19", "Возвращение к теме", "После изучения темы решена связанная с ней задача.", "Практика"),
  TOPIC_CONSOLIDATED("Achievement-20", "Тема закреплена", "Решены все задачи одной темы.", "Практика"),
  DIFFERENT_TOPICS("Achievement-21", "Разные темы", "Решены задачи из пяти разных тем.", "Практика"),
  LAYERED_PRACTICE("Achievement-22", "Послойная практика", "Решены задачи из десяти разных тем.", "Практика"),
  SEQUENCE("Achievement-23", "Последовательность", "Решены все задачи трёх тем подряд.", "Практика"),
  FULL_REVIEW("Achievement-24", "Полный обзор", "Прочитаны все темы одного модуля.", "Теория"),
  SELF_CHECK("Achievement-25", "Самостоятельная проверка", "Решение исправлено после неуспешной проверки.", "Практика"),
  FIVE_CORRECTIONS("Achievement-26", "Пять исправлений", "Пять задач решены после исправления первоначального решения.", "Практика"),
  MODULE_PRACTICE("Achievement-27", "Практика в модуле", "Решены все задачи одного модуля.", "Курсы"),
  COURSE_PRACTICE("Achievement-28", "Практика в курсе", "Решены все задачи одного курса.", "Курсы"),
  STEADY_RHYTHM("Achievement-29", "Устойчивый ритм", "За семь дней решены не менее десяти разных задач.", "Регулярность"),
  HUNDRED_SOLUTIONS("Achievement-30", "Сто решений", "Решены сто разных задач.", "Практика");

  private final String code;
  private final String title;
  private final String description;
  private final String category;

  AchievementDefinition(String code, String title, String description, String category) {
    this.code = code;
    this.title = title;
    this.description = description;
    this.category = category;
  }

  public String code() {
    return code;
  }

  public String title() {
    return title;
  }

  public String description() {
    return description;
  }

  public String category() {
    return category;
  }

  public String icon() {
    return code;
  }
}
