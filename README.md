# Science & Technology News Dashboard

An interactive Node.js web application that reads data from a CSV file and presents it as a modern, searchable news dashboard.

---

## Project Structure

```
news-dashboard/
├── src/
│   ├── server.js        # Express backend — API routes
│   └── csvService.js    # CSV parsing & data logic (separated from server)
├── public/
│   └── index.html       # Frontend — HTML + CSS + vanilla JS
├── package.json
└── README.md
```

### Architecture: Backend vs Frontend separation

| Layer | File | Responsibility |
|-------|------|----------------|
| **Backend** | `src/server.js` | Express HTTP server, route definitions |
| **Backend** | `src/csvService.js` | CSV loading, parsing, filtering, sorting, pagination |
| **Frontend** | `public/index.html` | UI rendering, user interactions, API calls via `fetch()` |

The backend exposes a REST API. The frontend is pure static HTML/CSS/JS — it **never** reads the CSV directly.

---

## Prerequisites

- **Node.js v16+** (the project uses `csv-parse` v5 which requires Node ≥ 14)
  - Check your version: `node --version`
  - If you use `nvm`: `nvm use 20`

---

## Quick Start

### 1. Clone / navigate to the project folder

```bash
cd ~/Downloads/news-dashboard
```

### 2. Install dependencies

```bash
npm install
```

### 3. Place the CSV file

By default the app expects the CSV at:

```
~/Downloads/Science_&_Technology_News/Science_&_Technology_News.csv
```

If your file is in a different location, set the `CSV_PATH` environment variable:

```bash
export CSV_PATH="/path/to/your/Science_&_Technology_News.csv"
```

### 4. Start the server

```bash
# Production
npm start

# Development (auto-restart on file changes)
npm run dev
```

### 5. Open your browser

```
http://localhost:3000
```

---

## API Endpoints

The backend exposes three REST endpoints used by the frontend:

### `GET /api/news`

Returns paginated, filtered, and sorted articles.

| Query param | Type | Default | Description |
|-------------|------|---------|-------------|
| `page` | number | `1` | Page number |
| `limit` | number | `12` | Items per page |
| `search` | string | `""` | Full-text search (title + description + source) |
| `source` | string | `""` | Filter by exact source ID |
| `sortBy` | string | `pubDate` | Field to sort by (`pubDate`, `title`, `source_id`) |
| `sortDir` | string | `desc` | Sort direction (`asc` or `desc`) |

**Example:**
```
GET /api/news?page=1&limit=12&search=xiaomi&sortBy=pubDate&sortDir=desc
```

**Response:**
```json
{
  "items": [...],
  "total": 142,
  "page": 1,
  "totalPages": 12,
  "limit": 12
}
```

---

### `GET /api/sources`

Returns a sorted array of distinct source IDs.

```json
["everyeye", "frandroid", "futurezone", ...]
```

---

### `GET /api/stats`

Returns summary statistics used for the header badges.

```json
{
  "total": 8000,
  "sources": 45,
  "topSources": [
    { "name": "everyeye", "count": 312 },
    ...
  ]
}
```

---

## UI Features

| Feature | Description |
|---------|-------------|
| **Search** | Real-time full-text search across title, description, and source |
| **Source Filter** | Click any source in the sidebar or the top bar to filter |
| **Sort** | Newest/Oldest/Title A-Z/Source A-Z |
| **Pagination** | Smart page window with prev/next controls |
| **Grid / List view** | Toggle between card grid and compact list |
| **Article Modal** | Click any card for a detailed overlay with full description and "Read Article" link |
| **Per-page size** | Choose 12, 24, or 48 articles per page |
| **Clear filters** | One-click reset of all filters |

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP port the server listens on |
| `CSV_PATH` | `../../Science_&_Technology_News/Science_&_Technology_News.csv` (relative to `src/`) | Absolute or relative path to the CSV file |

---

## Changing the Port

```bash
PORT=8080 npm start
```

Then open `http://localhost:8080`.

---

## Troubleshooting

**`Error: ENOENT: no such file or directory`**  
The server cannot find the CSV. Set `CSV_PATH` to the correct absolute path.

**`Cannot find module 'csv-parse'`**  
Run `npm install` inside the `news-dashboard` folder, and make sure you are using Node ≥ 14 (`node --version`).

**Blank page / network errors in browser**  
Make sure the server is running (`npm start`) before opening `http://localhost:3000`.
