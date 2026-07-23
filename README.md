# job-finder

Система автопоиска работы. Полный план и архитектура: [PLAN.md](PLAN.md).

## Запуск

```sh
npm run run:pipeline   # полный цикл: сбор → обогащение → скоринг → борда → дайджест
npm run collect        # только сбор вакансий в SQLite
npm run enrich         # дотянуть описания вакансий LinkedIn
npm run score          # скоринг новых вакансий (claude -p, haiku)
npm run board          # выгрузка оценённых на Trello
```

## Компоненты

- `profile/profile.yaml` — профиль кандидата, источник правды для скоринга и CV.
- `src/collectors/` — источники: LinkedIn guest-поиск, Remotive, RemoteOK, WeWorkRemotely, ATS-вотчлист (Greenhouse/Lever/Ashby — слаги в `src/config.ts`), LinkedIn-алерты из почты.
- `src/lib/fetch-job.ts` — разбор вакансии по любой ссылке: API Lever/Greenhouse/Ashby, guest-парсер LinkedIn, для незнакомых сайтов — извлечение полей из HTML через Claude. Используется командой `/add` в боте.
- `src/formscan.ts` — сканирует форму заявки (Greenhouse/Lever/Ashby), собирает все поля и генерит ответ на каждое из профиля; кладёт комментарием к карточке.
- `data/jobs.db` — SQLite, дедуп по компания+тайтл. Статусы: `new → scored → on_board | archived`.
- Скоринг: батчи по 8 вакансий через `claude -p --model haiku`, пороги 60/80 в `src/config.ts`.
- Борда: Trello (колонки Inbox / Посмотреть / …), дайджест в Telegram (@alehsjobfinder_bot).
- Секреты: `.env` (см. `.env.example`).

## Фоновые процессы (Task Scheduler)

- `scripts\register-schedule.ps1` — «JobFinder Pipeline»: полный цикл каждые 2 часа.
- `scripts\register-listener.ps1` — «JobFinder Telegram Listener»: резидентный процесс. Слэш-команды `/add`, `/review`, `/help` в чате бота, кнопки апрува (Approve/Decline, Applied/Cancel), проверка Gmail (IMAP) каждые 20 минут + автозабор вакансий из LinkedIn-алертов, а также вотчер колонки «Ready to approve» на Trello раз в минуту: перетащил карточку — она прилетает в Telegram с кнопками (если пакета нет, он собирается автоматически).

Gmail-монитор требует `GMAIL_USER` + `GMAIL_APP_PASSWORD` в `.env` (app password: https://myaccount.google.com/apppasswords).
