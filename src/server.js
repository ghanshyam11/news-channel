require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const https = require('https');
const qs = require('querystring');
const csvService = require('./csvService');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// ── Load NewsData.io config from environment variables (.env / GitHub Secrets) ─
const apiConfig = {
  newsdata: process.env.NEWSDATA_API_KEY ? {
    apiKey:         process.env.NEWSDATA_API_KEY,
    baseUrl:        process.env.NEWSDATA_BASE_URL        || 'https://newsdata.io/api/1/latest',
    country:        process.env.NEWSDATA_COUNTRY         || 'in',
    timezone:       process.env.NEWSDATA_TIMEZONE        || 'Asia/Kolkata',
    priorityDomain: process.env.NEWSDATA_PRIORITY_DOMAIN || 'top',
  } : null,
};

if (!apiConfig.newsdata) {
  console.warn('.env missing NEWSDATA_API_KEY — live India news route will be disabled.');
}

// ── CSV category configuration ────────────────────────────────────────────────
// Add a new entry here whenever a new category CSV is available.
// slug        : URL segment  →  /api/<slug>/news|sources|stats
// csvPath     : path to the CSV file (env var takes precedence)
// ─────────────────────────────────────────────────────────────────────────────
const DATA_DIR = path.join(__dirname, '..', 'data');

const CATEGORIES = {
  scitech: {
    label: 'Science & Technology',
    csvPath: process.env.SCITECH_CSV ||
      path.join(__dirname, '..', 'Science_&_Technology_News', 'Science_&_Technology_News.csv'),
  },
  india: {
    label: 'India',
    csvPath: process.env.INDIA_CSV || path.join(DATA_DIR, 'india.csv'),
  },
  world: {
    label: 'World',
    csvPath: process.env.WORLD_CSV ||
      path.join(__dirname, '..', 'World_Politics_News', 'World_Politics_News.csv'),
  },
  local: {
    label: 'Local',
    csvPath: process.env.LOCAL_CSV || path.join(DATA_DIR, 'local.csv'),
  },
  business: {
    label: 'Business',
    csvPath: process.env.BUSINESS_CSV ||
      path.join(__dirname, '..', 'Business_News', 'Business_News.csv'),
  },
  entertainment: {
    label: 'Entertainment',
    csvPath: process.env.ENTERTAINMENT_CSV ||
      path.join(__dirname, '..', 'Entertainment_News', 'Entertainment_News.csv'),
  },
  sports: {
    label: 'Sports',
    csvPath: process.env.SPORTS_CSV ||
      path.join(__dirname, '..', 'Sports_News', 'Sports_News.csv'),
  },
  health: {
    label: 'Health',
    csvPath: process.env.HEALTH_CSV ||
      path.join(__dirname, '..', 'Health_News', 'Health_News.csv'),
  },
};

// ── Dynamic route registration ────────────────────────────────────────────────
// For every category that has a CSV file present on disk, register:
//   GET /api/:slug/news
//   GET /api/:slug/sources
//   GET /api/:slug/stats
// Categories whose CSV is missing respond with 503 (not yet available).
// ─────────────────────────────────────────────────────────────────────────────
function csvAvailable(csvPath) {
  try { return fs.existsSync(csvPath); } catch (e) { return false; }
}

function registerCategoryRoutes(slug, category) {
  const { label, csvPath } = category;

  // GET /api/:slug/news
  app.get(`/api/${slug}/news`, async (req, res) => {
    if (!csvAvailable(csvPath)) {
      return res.status(503).json({ error: `Data for "${label}" is not yet available.` });
    }
    try {
      const {
        page    = 1,
        limit   = 12,
        search  = '',
        source  = '',
        sortBy  = 'pubDate',
        sortDir = 'desc',
      } = req.query;

      const result = await csvService.getNews(csvPath, {
        page:    parseInt(page),
        limit:   parseInt(limit),
        search:  search.trim(),
        source:  source.trim(),
        sortBy,
        sortDir,
      });

      res.json(result);
    } catch (err) {
      console.error(`[${slug}] /news error:`, err.message);
      res.status(500).json({ error: 'Failed to load news data' });
    }
  });

  // GET /api/:slug/sources
  app.get(`/api/${slug}/sources`, async (req, res) => {
    if (!csvAvailable(csvPath)) {
      return res.status(503).json({ error: `Data for "${label}" is not yet available.` });
    }
    try {
      const sources = await csvService.getSources(csvPath);
      res.json(sources);
    } catch (err) {
      console.error(`[${slug}] /sources error:`, err.message);
      res.status(500).json({ error: 'Failed to load sources' });
    }
  });

  // GET /api/:slug/stats
  app.get(`/api/${slug}/stats`, async (req, res) => {
    if (!csvAvailable(csvPath)) {
      return res.status(503).json({ error: `Data for "${label}" is not yet available.` });
    }
    try {
      const stats = await csvService.getStats(csvPath);
      res.json(stats);
    } catch (err) {
      console.error(`[${slug}] /stats error:`, err.message);
      res.status(500).json({ error: 'Failed to load stats' });
    }
  });
}

Object.entries(CATEGORIES).forEach(([slug, category]) => {
  registerCategoryRoutes(slug, category);
});

// ── Live India news proxy ─────────────────────────────────────────────────────
// Proxies NewsData.io so the API key stays server-side.
// Query params accepted: q (search), page (nextPage token from NewsData.io)
// ─────────────────────────────────────────────────────────────────────────────
app.get('/api/india/live', async (req, res) => {
  const nd = apiConfig.newsdata;
  if (!nd || !nd.apiKey) {
    return res.status(503).json({ error: 'Live news API is not configured (NEWSDATA_API_KEY missing from environment).' });
  }

  // Build query string manually — URLSearchParams is not available in Node 8
  const params = {
    apikey:         nd.apiKey,
    country:        nd.country        || 'in',
    timezone:       nd.timezone       || 'Asia/Kolkata',
    prioritydomain: nd.priorityDomain || 'top',
  };

  if (req.query.q && req.query.q.trim())  params.q         = req.query.q.trim();
  if (req.query.category)                 params.category  = req.query.category;
  if (req.query.domainurl)                params.domainurl = req.query.domainurl;
  if (req.query.page)                     params.page      = req.query.page;

  const url = nd.baseUrl + '?' + qs.stringify(params);

  try {
    const data = await fetchJson(url);
    res.json(data);
  } catch (err) {
    console.error('[india/live]', err.message);
    res.status(502).json({ error: 'Failed to fetch live news from NewsData.io.' });
  }
});

// Simple HTTPS GET → JSON helper (no extra deps needed on Node 8+)
// rejectUnauthorized:false is needed on Node 8 which cannot verify
// modern CA chains from the system keychain.
function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const opts = require('url').parse(url);
    opts.rejectUnauthorized = false;
    https.get(opts, (resp) => {
      let raw = '';
      resp.on('data', (chunk) => { raw += chunk; });
      resp.on('end', () => {
        try { resolve(JSON.parse(raw)); }
        catch (e) { reject(new Error('Invalid JSON from upstream')); }
      });
    }).on('error', reject);
  });
}

// ── Aggregated summary stats ──────────────────────────────────────────────────
// Sums articles + unique sources across every category whose CSV is present.
app.get('/api/summary/stats', async (req, res) => {
  let totalArticles = 0;
  const allSources = new Set();
  let availableCategories = 0;

  await Promise.all(
    Object.entries(CATEGORIES).map(async ([slug, cat]) => {
      if (!csvAvailable(cat.csvPath)) return;
      try {
        const [stats, sources] = await Promise.all([
          csvService.getStats(cat.csvPath),
          csvService.getSources(cat.csvPath),
        ]);
        totalArticles += stats.total;
        availableCategories += 1;
        sources.forEach((s) => allSources.add(s));
      } catch (err) {
        console.error(`[summary] skipping ${slug}:`, err.message);
      }
    })
  );

  res.json({
    totalArticles,
    totalSources: allSources.size,
    availableCategories,
  });
});

// ── Category listing endpoint ─────────────────────────────────────────────────
// Returns which categories have a CSV available right now.
app.get('/api/categories', (req, res) => {
  const result = Object.entries(CATEGORIES).map(([slug, cat]) => ({
    slug,
    label:     cat.label,
    available: csvAvailable(cat.csvPath),
  }));
  res.json(result);
});

// ── Serve static frontend files ───────────────────────────────────────────────
app.use(express.static(path.join(__dirname, '..', 'public')));

// Fallback: serve index.html for any unknown route
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`News Dashboard running at http://localhost:${PORT}`);
  console.log('Registered category routes:');
  Object.entries(CATEGORIES).forEach(([slug, cat]) => {
    const status = csvAvailable(cat.csvPath) ? '✓ CSV found' : '✗ CSV missing (503 until added)';
    console.log(`  /api/${slug}/* — ${cat.label} — ${status}`);
  });
});
