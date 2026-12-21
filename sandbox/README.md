# Запуск решений

## Пробные запуски

«Запустить» использует тот же контейнер и ограничения безопасности, но передаёт
`QLC_CUSTOM_RUN=true`. В stdin — только пользовательские тесты: массив объектов
`input` и необязательного `output` (null — не сравнивать; пустая строка — ожидается пустой вывод).
Компиляция выполняется один раз; все тесты выполняются даже после WA/RE/TLE.
Ответ содержит `tests`: статус, stdout, stderr, время, память и признак обрезки вывода.
Каждый поток возвращается максимум по 16 КБ, без интерпретации HTML.
В обычном режиме judge по-прежнему останавливается на первом провале и не возвращает
ввод/вывод закрытых тестов. После изменения judge пересоберите **все десять образов** ниже.

Контейнерные проверки обоих режимов:
`QLC_DOCKER_TESTS=true ./gradlew :worker:test --tests 'com.qlc.worker.runners.DockerCodeRunnerIntegrationTest' --tests 'com.qlc.worker.runners.CustomRunDockerIntegrationTest'`
из каталога `backend/`.

## Сборка образов

Из корня репозитория соберите все образы (Docker должен быть запущен):

```sh
docker build -f sandbox/Dockerfile -t qlc-cpp-runner:dev .
docker build -f sandbox/Dockerfile.python --build-arg PYTHON_IMAGE=python:3.12-slim-trixie -t qlc-python312-runner:dev .
docker build -f sandbox/Dockerfile.python --build-arg PYTHON_IMAGE=pypy:3.12-slim-trixie -t qlc-pypy312-runner:dev .
docker build -f sandbox/Dockerfile.java21 -t qlc-java21-runner:dev .
docker build -f sandbox/Dockerfile.go120 -t qlc-go120-runner:dev .
docker build -f sandbox/Dockerfile.rust -t qlc-rust-runner:dev .
docker build -f sandbox/Dockerfile.node -t qlc-node-runner:dev .
docker build -f sandbox/Dockerfile.typescript5 -t qlc-typescript5-runner:dev .
docker build -f sandbox/Dockerfile.csharp -t qlc-csharp-runner:dev .
docker build -f sandbox/Dockerfile.php81 -t qlc-php-runner:dev .
```

Образ Java наследует общий sandbox/judge из C++-образа, поэтому собирается после него.
C17 использует тот же образ `qlc-cpp-runner:dev`, что и C++23.
Из `backend/` можно запустить контейнерные тесты с `QLC_DOCKER_TESTS=true ./gradlew :worker:test --tests com.qlc.worker.runners.DockerCodeRunnerIntegrationTest --tests com.qlc.worker.runners.CustomRunDockerIntegrationTest`.

Профили находятся в `backend/shared/src/main/java/com/qlc/shared/language/LanguageProfile.java`.
Лимиты задачи считаются базой для C/C++: обе версии получают 1× время и 1× память;
CPython 3.12 — 3× время, 2× память и не менее 128 МиБ;
PyPy 3.12 — 3× время, 4× память и не менее 256 МиБ;
Java 21 — 2× время плюс 500 мс на запуск JVM, 3× память и не менее 256 МиБ;
C# 12 — 2× время плюс 500 мс на запуск .NET, 3× память и не менее 256 МиБ;
JavaScript ES2022 — 2× время плюс 100 мс на запуск Node.js, 3× память и не менее 256 МиБ;
TypeScript 5 — 2× время плюс 100 мс на запуск Node.js, 3× память и не менее 256 МиБ;
PHP 8.1 — 3× время, 2× память и не менее 128 МиБ;
Go 1.20 — 1× время, 2× память и не менее 128 МиБ;
Rust 2021 — 1× время, 2× память и не менее 128 МиБ.
К лимиту памяти программы контейнер добавляет 256 МиБ для компилятора и проверяющего процесса.
На компиляцию или проверку синтаксиса judge отводит до 90 секунд, чтобы холодная сборка Go, Rust и .NET не упиралась во внутренний таймаут.
Ограничение на объём виртуального адресного пространства отключено для Java, PyPy, Go, JavaScript, TypeScript, C# и PHP;
для C, C++, Rust и CPython оно включено. Для Java виртуальную память ограничивает отдельный лимит кучи JVM.
Там, где ограничение адресного пространства отключено, фактическую память ограничивает Docker,
а judge сравнивает пиковую RSS с лимитом программы.

Это стартовая политика, а не гарантия одинакового времени для любого алгоритма.
Перед публикацией задачи с несколькими языками прогоняйте эталонные решения и пограничные тесты
на каждом поддерживаемом языке и корректируйте политику, если один из них оказывается несправедливо зажат.
Все 11 языков из профилей отправляются в контейнер.

## Проверка циклического списка игр

В закрытом тесте задачи «Названия на компакт-диске» укажите
`"checker": "cyclic_game_catalog"` рядом с `input` и `output`.
Судья проверяет количество и уникальность номеров, их диапазон и совпадение
склеенных названий с прочитанной строкой с точностью до циклического сдвига.
Ответ `NO` принимается только для теста с проверенным эталонным `NO`.
Для `YES` эталонный порядок номеров не обязателен. Тесты без `checker`
сравниваются прежним способом. Пробные пользовательские запуски этот тип
проверяющего не принимают; неизвестное значение вызывает ошибку настройки.
