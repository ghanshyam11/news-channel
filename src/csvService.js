const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse');

// Per-path in-memory cache so each CSV is only parsed once per process
const _caches = {};

function loadCSV(csvPath) {
  if (_caches[csvPath]) return Promise.resolve(_caches[csvPath]);

  return new Promise((resolve, reject) => {
    const records = [];

    fs.createReadStream(csvPath)
      .pipe(
        parse({
          columns: true,
          skip_empty_lines: true,
          relax_column_count: true,
          trim: true,
        })
      )
      .on('data', (row) => {
        records.push({
          title:       row.title       || '',
          link:        row.link        || '',
          keywords:    cleanArray(row.keywords),
          creator:     cleanArray(row.creator),
          video_url:   row.video_url   || '',
          description: row.description || '',
          pubDate:     row.pubDate     || '',
          image_url:   row.image_url   || '',
          source_id:   row.source_id   || '',
        });
      })
      .on('end', () => {
        _caches[csvPath] = records;
        resolve(records);
      })
      .on('error', reject);
  });
}

// Python-style list strings like "['foo','bar']" → ['foo','bar']
function cleanArray(str) {
  if (!str) return [];
  try {
    const inner = str.replace(/^\[|\]$/g, '').trim();
    if (!inner) return [];
    return inner
      .split(',')
      .map((s) => s.replace(/^['"\s]+|['"\s]+$/g, ''))
      .filter(Boolean);
  } catch (e) {
    return [];
  }
}

async function getNews(csvPath, { page, limit, search, source, sortBy, sortDir }) {
  let data = await loadCSV(csvPath);

  if (search) {
    const q = search.toLowerCase();
    data = data.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.source_id.toLowerCase().includes(q)
    );
  }

  if (source) {
    data = data.filter((r) => r.source_id === source);
  }

  data = data.slice().sort((a, b) => {
    let av = a[sortBy] || '';
    let bv = b[sortBy] || '';
    if (sortBy === 'pubDate') {
      av = av ? new Date(av).getTime() : 0;
      bv = bv ? new Date(bv).getTime() : 0;
    } else {
      av = av.toLowerCase();
      bv = bv.toLowerCase();
    }
    if (av < bv) return sortDir === 'asc' ? -1 : 1;
    if (av > bv) return sortDir === 'asc' ? 1 : -1;
    return 0;
  });

  const total      = data.length;
  const totalPages = Math.ceil(total / limit);
  const start      = (page - 1) * limit;
  const items      = data.slice(start, start + limit);

  return { items, total, page, totalPages, limit };
}

async function getSources(csvPath) {
  const data = await loadCSV(csvPath);
  const set = new Set();
  data.forEach((r) => { if (r.source_id) set.add(r.source_id); });
  return Array.from(set).sort();
}

async function getStats(csvPath) {
  const data = await loadCSV(csvPath);

  const sourceCounts = {};
  data.forEach((r) => {
    const s = r.source_id || 'unknown';
    sourceCounts[s] = (sourceCounts[s] || 0) + 1;
  });

  const topSources = Object.entries(sourceCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({ name, count }));

  return {
    total: data.length,
    sources: Object.keys(sourceCounts).length,
    topSources,
  };
}

module.exports = { getNews, getSources, getStats };
