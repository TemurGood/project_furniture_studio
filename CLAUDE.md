# Residence Aurora / project_furniture_studio

Планировщик новостройки: этажи, квартиры, прогулка 3D, заявровка мебели.
Интерфейс на русском и узбекском. Размеры в сантиметрах, шаг 1 см.

## Данные
- `apartments.json` (корень) — квартиры: номер, комнаты, площадь, этаж, цена (сумы), статус
- `booking.json` — записи на показ
- `public/data/catalog.json` — каталог мебели
- `orders/orders.json` — заявки с сайта

## MCP-сервер
Сервер лежит в папке `mcp-server/`.
Стек: Node.js и официальный SDK `@modelcontextprotocol/sdk`.
Транспорт: HTTP, порт `3001`.
Токен доступа берётся из `.env` (`MCP_TOKEN`); без токена сервер возвращает `401`.
Данные квартир лежат в `apartments.json` в корне проекта.
Записи на показ — в `booking.json`.
Все цены в сумах.

Инструменты: `search_apartments`, `get_apartment`, `calc_mortgage`, `book_viewing`.
