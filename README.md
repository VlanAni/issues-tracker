# issues-tracker

## Запуск через Docker Compose

Из корня репозитория выполните:

```sh
docker compose up -d --build
docker compose ps -a
```

В корневом `.env` должны быть заданы `MYSQL_DATABASE`, `MYSQL_ROOT_PASSWORD`,
`MIGRATOR_USER`, `MIGRATOR_PASSWORD`, `APP_USER` и `APP_PASSWORD`.
Для существующего тома MySQL укажите действующие пароли пользователей базы.
Успешный запуск мигратора отображается как `Exited (0)`.

Откройте http://127.0.0.1:5173. Контейнер `frontend` раздаёт собранное
приложение через Nginx и передаёт запросы `/api/` сервису `api`.
Если порт занят, задайте `FRONTEND_PORT=8081` в `.env` и откройте
http://127.0.0.1:8081. Для остановки выполните `docker compose down`.
