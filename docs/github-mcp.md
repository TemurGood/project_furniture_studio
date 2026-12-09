# GitHub MCP (локальный Cursor)

Официальный сервер: Docker-образ [`ghcr.io/github/github-mcp-server`](https://github.com/github/github-mcp-server). Пакет npm `@modelcontextprotocol/server-github` больше не поддерживается.

Токен **не** хранится в git. Cursor запускает `scripts/github-mcp.sh`, скрипт читает `.env` и передаёт значение в контейнер как `GITHUB_PERSONAL_ACCESS_TOKEN`.

## Файлы

| Файл | Назначение |
| --- | --- |
| `.cursor/mcp.json` | Конфиг MCP проекта |
| `.env.example` | Шаблон переменной `GITHUB_ACCESS_TOKEN=` |
| `.env` | Ваш токен (в `.gitignore`) |
| `scripts/github-mcp.sh` | dotenv → Docker |

## Шаги для Temur

1. **Docker Desktop** должен быть установлен и запущен.
2. Создайте **classic PAT**: [github.com/settings/tokens](https://github.com/settings/tokens) → Generate new token (classic).
3. Сроки жизни — по желанию. Минимальные scope:
   - `repo` — репозиторий, issues, PR (для приватного `TemurGood/project_furniture_studio` обязательно);
   - `read:org` — если нужны org/team;
   - `workflow` — только если агенту нужны GitHub Actions.
4. В корне проекта: `cp .env.example .env`
5. В `.env` одна строка (без кавычек, без пробелов вокруг `=`):

   ```
   GITHUB_ACCESS_TOKEN=ghp_ваш_токен
   ```

6. **Полностью перезапустите Cursor** (Quit → открыть проект снова).
7. Settings → MCP: сервер `github` должен быть зелёным. Если красный — проверьте Docker и что `.env` не пустой.

Не вставляйте токен в `.cursor/mcp.json` и не коммитьте `.env`.
