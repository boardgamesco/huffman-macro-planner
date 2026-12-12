export default async function handler(req, res) {
  try {
    const rawDate = typeof req.query?.date === 'string' ? req.query.date.trim() : '';
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : '';
    const baseUrl = 'https://denison.nmcfood.com/locations/the-table-at-huffman/';
    const targetUrl = validDate ? `${baseUrl}?date=${encodeURIComponent(validDate)}` : baseUrl;

    const response = await fetch(targetUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });

    if (!response.ok) {
      return res.status(502).json({
        ok: false,
        error: `Denison dining site returned HTTP ${response.status}`
      });
    }

    const html = await response.text();

    // Cache at Vercel's edge for 30 minutes so it's instant for all students
    res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
    return res.status(200).json({
      ok: true,
      date: validDate || 'today',
      fetchedAt: Date.now(),
      html
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Failed to fetch Huffman menu'
    });
  }
}


