// Booru batch download, URL resolver, rating normalization, queue and SSRF protection tests.
import assert from 'node:assert/strict';
import {
  BOORU_SITES, BOORU_DEFAULT_SITE, BOORU_MAX_LIMIT, isSafeBooruRating, normalizeBooruRating,
  parseBooruPosts, parseBooruUrl, cleanBooruPackLabel, authHeaderForSite, booruPostKey,
  resolveImageUrl, lookupBooruMd5, createDownloadJob, restoreJobs, runDownloadJob, runTagJob,
  searchBooruPage, importBooruPost, BooruQueue, parseBooruCredentials,
} from '../src/shared/booru.js';
import { boardReferer } from '../src/shared/booru.js';
import { sanitizeRoll, rollQuery, fitsRoll, rollPost } from '../src/shared/board-roll.js';
import { isPublicHttpUrl, isPrivateIp } from '../src/main/safe-fetch.js';

let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ✓', name); } catch (e) { console.error('  ✗', name); throw e; }
}
const MD5 = '0123456789abcdef0123456789abcdef';
const post = (over = {}) => ({ id: 1, rating: 's', file_url: 'https://static1.e621.net/data/01/23/a.jpg', md5: MD5, tags: 'sky clouds', ...over });

console.log('Booru downloads & SSRF safety');

await test('all major booru sites and open-access museums supported', () => {
  const ids = BOORU_SITES.map((s) => s.id);
  for (const want of ['e621', 'gelbooru', 'danbooru', 'rule34', 'safebooru', 'e926', 'yandere', 'konachan', 'cma', 'met', 'nasa', 'wikimedia']) {
    assert.ok(ids.includes(want), `missing ${want}`);
  }
  assert.equal(BOORU_DEFAULT_SITE, 'e621');
  assert.equal(BOORU_MAX_LIMIT, 1000);
});

await test('museum downloaders (Cleveland Museum, The Met v1.1, NASA, Wikimedia Commons) parse art tags and run queue', async () => {
  // 1. Cleveland Museum of Art (Open Access CC0)
  const cmaPosts = parseBooruPosts('cma', {
    data: [{
      id: 135382, title: 'Water Lilies (Agapanthus)', creators: [{ description: 'Claude Monet (French, 1840-1926)' }],
      technique: 'Oil on canvas', type: 'Painting', culture: ['France'], department: 'Impressionism',
      url: 'https://clevelandart.org/art/1958.39',
      images: { print: { url: 'https://openaccess-cdn.clevelandart.org/1958.39/1958.39_print.jpg' } },
    }],
  });
  assert.equal(cmaPosts.length, 1);
  assert.equal(cmaPosts[0].imageUrl, 'https://openaccess-cdn.clevelandart.org/1958.39/1958.39_print.jpg');
  assert.equal(cmaPosts[0].rating, 'sfw');
  assert.ok(cmaPosts[0].tags.includes('claude_monet'));
  assert.ok(cmaPosts[0].tags.includes('water_lilies'));
  assert.ok(cmaPosts[0].tags.includes('oil_painting_(medium)'));
  assert.ok(cmaPosts[0].tags.includes('impressionism'));

  // 2. Metropolitan Museum of Art v1.1 (two-step paginated search + object fetch in queue)
  const metGot = [];
  const metIo = {
    stale: () => false,
    fetchJson: async (u) => {
      if (u.includes('/v1.1/search?')) return { total: 2, objectIDs: [101, 102] };
      if (u.endsWith('/101')) return { objectID: 101, isPublicDomain: false, primaryImage: 'https://met.test/private.jpg' };
      if (u.endsWith('/102')) return {
        objectID: 102, isPublicDomain: true, primaryImage: 'https://images.metmuseum.org/CRDImages/as/original/wave.jpg',
        title: 'Under the Wave off Kanagawa', artistDisplayName: 'Katsushika Hokusai',
        medium: 'Polychrome woodblock print', department: 'Asian Art', tags: [{ term: 'Ocean' }, { term: 'Mountains' }],
      };
      return null;
    },
    fetchBytes: async (u) => Buffer.from(u),
    knownMd5: () => new Set(), packFor: (j) => j.packId, save: () => {}, saveJobs: () => {}, emit: () => {},
    add: async (b, meta) => { metGot.push({ url: String(b), ...meta }); return { status: 'added', item: { md5: String(b) } }; },
  };
  const metJob = createDownloadJob('j_met', { site: 'met', tags: 'Hokusai', limit: 5 });
  await runDownloadJob(metJob, metIo);
  assert.equal(metGot.length, 1);
  assert.ok(metGot[0].sidecar.tags.includes('katsushika_hokusai'));
  assert.ok(metGot[0].sidecar.tags.includes('ukiyo-e'));
  assert.ok(metGot[0].sidecar.tags.includes('ocean'));

  // 3. NASA Image Library
  const nasaPosts = parseBooruPosts('nasa', {
    collection: {
      items: [{
        data: [{ nasa_id: 'PIA14417', title: 'Dumbbell Nebula', keywords: ['Nebula', 'Galaxy'], center: 'JPL' }],
        links: [{ rel: 'canonical', render: 'image', href: 'https://images-assets.nasa.gov/image/PIA14417/PIA14417~orig.jpg' }],
      }],
    },
  });
  assert.equal(nasaPosts.length, 1);
  assert.equal(nasaPosts[0].imageUrl, 'https://images-assets.nasa.gov/image/PIA14417/PIA14417~orig.jpg');
  assert.ok(nasaPosts[0].tags.includes('space'));

  // 4. Wikimedia Commons
  const wikiPosts = parseBooruPosts('wikimedia', {
    query: {
      pages: {
        555: {
          pageid: 555, title: 'File:Ivan Aivazovsky - The Ninth Wave.jpg',
          imageinfo: [{
            url: 'https://upload.wikimedia.org/wikipedia/commons/a/a1/Ninth_Wave.jpg',
            thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Ninth_Wave.jpg/2200px-Ninth_Wave.jpg',
            mime: 'image/jpeg',
            extmetadata: {
              Artist: { value: '<b>Ivan Aivazovsky</b>' },
              Categories: { value: 'Oil paintings by Ivan Aivazovsky|Seascapes|Romanticism' },
            },
          }],
        },
      },
    },
  });
  assert.equal(wikiPosts.length, 1);
  assert.ok(wikiPosts[0].tags.includes('ivan_aivazovsky'));
  assert.ok(wikiPosts[0].tags.includes('ocean'));
  assert.ok(wikiPosts[0].tags.includes('romanticism'));
});

await test('per-site rating normalization distinguishes sfw / nsfw / nsfl', () => {
  assert.ok(isSafeBooruRating('safebooru', 'general') && isSafeBooruRating('gelbooru', 'general'));
  assert.ok(isSafeBooruRating('danbooru', 'g') && !isSafeBooruRating('danbooru', 's'));
  assert.ok(isSafeBooruRating('e621', 's') && !isSafeBooruRating('e621', 'e'));
  assert.equal(normalizeBooruRating('e621', 's', ['forest']), 'sfw');
  assert.equal(normalizeBooruRating('e621', 'e', ['forest']), 'nsfw');
  assert.equal(normalizeBooruRating('e621', 'q', ['forest']), 'nsfw');
  assert.equal(normalizeBooruRating('danbooru', 's', ['forest']), 'nsfw');
  assert.equal(normalizeBooruRating('e621', 'e', ['gore']), 'nsfl');
});

await test('parses nested tags, arrays, video extensions and sources', () => {
  const [p] = parseBooruPosts('e621', {
    posts: [{
      id: 5, rating: 'e',
      file: { url: 'https://static1.e621.net/a.webm', md5: MD5, ext: 'webm' },
      tags: { general: ['forest'], species: ['wolf'], meta: ['animated', 'highres'] },
      sources: ['https://example.com/src'],
    }],
  });
  assert.equal(p.rating, 'nsfw');
  assert.ok(p.isVideo && p.tags.includes('wolf') && p.tags.includes('meta:highres') && p.tags.includes('meta:animated'));
  assert.equal(p.source, 'https://example.com/src');
  assert.equal(parseBooruPosts('danbooru', { id: 7, rating: 'g', tag_string_general: 'river', large_file_url: 'https://x.test/1.png' })[0].tags[0], 'river');
  assert.deepEqual(parseBooruPosts('unknown', [post()]), []);
});

await test('URL parsing recognizes all supported booru hosts, post IDs, search tags and MD5', () => {
  assert.deepEqual([parseBooruUrl('https://e621.net/posts/77?q=x').site, parseBooruUrl('https://e621.net/posts/77?q=x').postId], ['e621', '77']);
  assert.deepEqual([parseBooruUrl('https://gelbooru.com/index.php?page=post&s=view&id=42').site, parseBooruUrl('https://gelbooru.com/index.php?page=post&s=view&id=42').postId], ['gelbooru', '42']);
  assert.equal(parseBooruUrl('https://danbooru.donmai.us/posts/9').site, 'danbooru');
  assert.equal(parseBooruUrl('https://rule34.xxx/index.php?page=post&s=view&id=123').site, 'rule34');
  assert.equal(parseBooruUrl('https://safebooru.org.evil.test/index.php?id=1').site, null);
  assert.equal(parseBooruUrl('javascript:alert(1)'), null);
  assert.equal(parseBooruUrl(`https://pics.test/${MD5}.jpg`).md5, MD5);
  assert.equal(cleanBooruPackLabel('https://e621.net/posts?tags=seraziel+-male'), 'seraziel');
  assert.equal(cleanBooruPackLabel('wolf forest -monochrome rating:s order:score'), 'wolf forest');
});

await test('resolveImageUrl resolves booru posts and direct URLs cleanly', async () => {
  const api = (answer) => async () => answer;
  const r = await resolveImageUrl(api(null), 'https://pics.test/cat.jpg');
  assert.deepEqual([r.imageUrl, r.post], ['https://pics.test/cat.jpg', null]);
  const e6link = 'https://e621.net/posts/1';
  const r2 = await resolveImageUrl(api({ post: post({ rating: 'e' }) }), e6link);
  assert.equal(r2.imageUrl, post().file_url);
  assert.equal(r2.post.rating, 'nsfw');
  // Direct image link on a booru host falls back to downloading the image directly even if API returns null
  const r3 = await resolveImageUrl(api(null), 'https://img3.gelbooru.com/images/aa/x.jpg');
  assert.equal(r3.imageUrl, 'https://img3.gelbooru.com/images/aa/x.jpg');
  await assert.rejects(resolveImageUrl(api(null), 'not a url'), /link/);
});

await test('MD5 lookup verifies returned hash matches', async () => {
  assert.equal(await lookupBooruMd5(async () => [post({ md5: 'f'.repeat(32) })], MD5), null);
  assert.equal((await lookupBooruMd5(async () => [post()], MD5, 'e621')).site, 'e621');
  assert.equal(await lookupBooruMd5(async () => { throw new Error('should not query'); }, 'badhash'), null);
});

const fakeIo = (pages, extra = {}) => {
  const got = [];
  return {
    got, stale: () => false, fetchJson: async (u) => pages[(/(?:page|pid)=(\d+)/.exec(u) || [])[1] ?? 1] ?? [],
    fetchBytes: async (u) => Buffer.from(u), knownMd5: () => new Set(), packFor: (j) => j.packId, save: () => {}, saveJobs: () => {}, emit: () => {},
    add: async (b, meta) => { got.push({ url: String(b), ...meta }); return { status: 'added', item: { md5: String(b) } }; }, ...extra,
  };
};

await test('queue respects ratingFilter: any / sfw / nsfw and tag exclusions', async () => {
  const page = [
    post({ id: 1, rating: 's', md5: '1'.repeat(32), file_url: 'https://x.test/1.jpg' }),
    post({ id: 2, rating: 'e', md5: '2'.repeat(32), file_url: 'https://x.test/2.jpg' }),
    post({ id: 3, rating: 'e', tags: 'sky dark', md5: '3'.repeat(32), file_url: 'https://x.test/3.jpg' }),
  ];
  // any -> downloads both sfw and nsfw, still excludes -dark
  const ioAny = fakeIo({ 1: page });
  const jAny = createDownloadJob('j1', { site: 'e621', tags: 'sky -dark', ratingFilter: 'any', limit: 50 });
  await runDownloadJob(jAny, ioAny);
  assert.deepEqual(ioAny.got.map((x) => [x.url, x.sidecar.rating]), [
    ['https://x.test/1.jpg', 'sfw'],
    ['https://x.test/2.jpg', 'nsfw'],
  ]);
  // nsfw -> downloads only explicit
  const ioNsfw = fakeIo({ 1: page });
  const jNsfw = createDownloadJob('j2', { site: 'e621', tags: 'sky -dark', ratingFilter: 'nsfw', limit: 50 });
  await runDownloadJob(jNsfw, ioNsfw);
  assert.deepEqual(ioNsfw.got.map((x) => x.url), ['https://x.test/2.jpg']);
  // sfw -> downloads only safe
  const ioSfw = fakeIo({ 1: page });
  const jSfw = createDownloadJob('j3', { site: 'e621', tags: 'sky -dark', ratingFilter: 'sfw', limit: 50 });
  await runDownloadJob(jSfw, ioSfw);
  assert.deepEqual(ioSfw.got.map((x) => x.url), ['https://x.test/1.jpg']);
});

await test('createDownloadJob parses search URLs, preserves rating tags and credentials never hit disk', () => {
  const j = createDownloadJob('j', { tags: 'https://e621.net/posts?tags=seraziel+-male', limit: 5000 });
  assert.deepEqual([j.site, j.tags, j.excludeTags, j.limit], ['e621', 'seraziel', 'male', 1000]);
  assert.ok(authHeaderForSite('e621', { login: 'u', apiKey: 'k' }).startsWith('Basic '));
  const restored = restoreJobs([{ id: 'a', kind: 'download', site: 'rule34', tags: 'x', status: 'queued', ratingFilter: 'nsfw', credentials: { apiKey: 'secret' } }]);
  assert.equal(restored[0].status, 'paused');
  assert.equal(restored[0].ratingFilter, 'nsfw');
  assert.ok(!('credentials' in restored[0]));
});

await test('queue runs one job at a time, pauses, resumes and closes cleanly on profile switch', async () => {
  let stored = null; const events = [];
  let release; const gate = new Promise((r) => { release = r; });
  const io = fakeIo({ 1: [post()] }, { fetchBytes: async (u) => { await gate; return Buffer.from(u); }, item: () => null, storeJobs: (j) => { stored = j; }, onChange: (m) => { if (m.event) events.push(m.event.type); } });
  const q = new BooruQueue(io);
  const a = q.addDownload({ site: 'e621', tags: 'sky', limit: 1 }), b = q.addDownload({ site: 'e621', tags: 'sea', limit: 1 });
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(q.state().jobs.map((j) => j.status), ['running', 'queued']);
  assert.ok(q.pause(b.id));
  release();
  await new Promise((r) => setTimeout(r, 800));
  assert.deepEqual(q.state().jobs.map((j) => j.status), ['done', 'paused']);
  assert.deepEqual(events, ['item_added', 'job_done']);
  assert.equal(stored.length, 2);
  assert.equal(q.find(a.id).downloaded, 1);
  q.close();
  assert.equal(q.find(b.id).status, 'paused');
});

await test('preview browser searchBooruPage extracts thumbs, titles, dimensions and filters cleanly', async () => {
  // 1. Booru site with preview/sample/full URLs + rating/exclude filters + pasted URL
  const res = await searchBooruPage(async (u) => {
    assert.ok(u.includes('e621.net/posts.json'));
    return {
      posts: [
        {
          id: 10, rating: 's',
          file: { url: 'https://static1.e621.net/full10.jpg', ext: 'jpg', md5: 'a'.repeat(32), width: 2000, height: 1500 },
          sample: { url: 'https://static1.e621.net/sample10.jpg' },
          preview: { url: 'https://static1.e621.net/prev10.jpg' },
          tags: { general: ['landscape'], artist: ['great_artist'] },
        },
        {
          id: 11, rating: 'e',
          file: { url: 'https://static1.e621.net/full11.jpg', ext: 'jpg', md5: 'b'.repeat(32) },
          tags: { general: ['landscape', 'excluded_tag'] },
        },
      ],
    };
  }, { tags: 'https://e621.net/posts?tags=landscape+-excluded_tag', limit: 2, ratingFilter: 'any' });
  assert.equal(res.site, 'e621');
  assert.equal(res.posts.length, 1);
  assert.equal(res.posts[0].thumbUrl, 'https://static1.e621.net/prev10.jpg');
  assert.equal(res.posts[0].previewUrl, 'https://static1.e621.net/sample10.jpg');
  assert.equal(res.posts[0].imageUrl, 'https://static1.e621.net/full10.jpg');
  assert.equal(res.posts[0].width, 2000);
  assert.equal(res.posts[0].artist, 'great artist');

  // 2. Two-step museum (The Met) parallel batch fetch + titles/thumbs
  const metRes = await searchBooruPage(async (u) => {
    if (u.includes('/v1.1/search?')) return { objectIDs: [1, 2] };
    if (u.endsWith('/1')) return {
      objectID: 1, isPublicDomain: true, title: 'Irises', artistDisplayName: 'Vincent van Gogh',
      primaryImage: 'https://images.metmuseum.org/orig.jpg', primaryImageSmall: 'https://images.metmuseum.org/small.jpg',
      medium: 'Oil on canvas',
    };
    return { objectID: 2, isPublicDomain: false, primaryImage: 'https://images.metmuseum.org/no.jpg' };
  }, { site: 'met', tags: 'Van Gogh', limit: 2, page: 1 });
  assert.equal(metRes.posts.length, 1);
  assert.equal(metRes.hasMore, true);
  assert.equal(metRes.posts[0].title, 'Irises');
  assert.equal(metRes.posts[0].artist, 'Vincent van Gogh');
  assert.equal(metRes.posts[0].thumbUrl, 'https://images.metmuseum.org/small.jpg');
  assert.equal(metRes.posts[0].imageUrl, 'https://images.metmuseum.org/orig.jpg');

  // 3. Wikimedia thumbnail rewrite (2200px -> 480px)
  const [wk] = parseBooruPosts('wikimedia', {
    query: {
      pages: {
        7: {
          pageid: 7, title: 'File:Mona_Lisa.jpg',
          imageinfo: [{
            url: 'https://upload.wikimedia.org/wikipedia/commons/e/ec/Mona_Lisa.jpg',
            thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/ec/Mona_Lisa.jpg/2200px-Mona_Lisa.jpg',
            width: 3000, height: 4500, mime: 'image/jpeg',
            extmetadata: { Artist: { value: 'Leonardo da Vinci' } },
          }],
        },
      },
    },
  });
  assert.equal(wk.thumbUrl, 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/ec/Mona_Lisa.jpg/480px-Mona_Lisa.jpg');
  assert.equal(wk.title, 'Mona Lisa');
  assert.equal(wk.artist, 'Leonardo da Vinci');
});

await test('importBooruPost and BooruQueue.addSelectedDownload save verified metadata individually and in batches', async () => {
  const samplePosts = [
    {
      site: 'cma', id: '9001', title: 'Water Lilies', ext: 'jpg', rating: 'sfw',
      imageUrl: 'https://openaccess-cdn.clevelandart.org/1.jpg',
      source: 'https://clevelandart.org/art/1',
      tags: ['claude_monet', 'water_lilies'],
    },
    {
      site: 'cma', id: '9002', title: 'Sunset', ext: 'jpg', rating: 'sfw',
      imageUrl: 'https://openaccess-cdn.clevelandart.org/2.jpg',
      source: 'https://clevelandart.org/art/2',
      tags: ['claude_monet', 'sunset'],
    },
  ];
  // Single direct import
  const singleSaved = [];
  const rSingle = await importBooruPost(samplePosts[0], {
    stale: () => false,
    fetchBytes: async (u) => Buffer.from(u),
    packFor: () => 'pk_art',
    add: async (b, meta) => {
      const item = { id: 'g_1', md5: 'm1', ...meta };
      singleSaved.push(item);
      return { status: 'added', item };
    },
    save: () => {},
  }, { packId: 'pk_art' });
  assert.equal(rSingle.status, 'added');
  assert.equal(rSingle.postKey, booruPostKey(samplePosts[0]));
  assert.equal(singleSaved[0].booruSource, 'cma');
  assert.ok(singleSaved[0].booruTags.includes('claude_monet'));
  assert.ok(singleSaved[0].filename.startsWith('Water Lilies'));

  // Batch selected download job in BooruQueue
  const batchSaved = [];
  const addedKeys = [];
  const io = {
    fetchJson: async () => null,
    fetchBytes: async (u) => Buffer.from(u),
    knownMd5: () => new Set(),
    item: () => null,
    packFor: (j) => j.packId || 'pk_inbox',
    add: async (b, meta) => {
      const item = { id: 'g_' + (batchSaved.length + 1), md5: String(b), ...meta };
      batchSaved.push(item);
      return { status: 'added', item };
    },
    save: () => {},
    storeJobs: () => {},
    onChange: (m) => { if (m.event?.type === 'item_added' && m.event.postKey) addedKeys.push(m.event.postKey); },
  };
  const q = new BooruQueue(io);
  const job = q.addSelectedDownload(samplePosts, { useInbox: true, tags: 'Monet', credentials: { apiKey: 'secret' } });
  assert.equal(job.kind, 'download_posts');
  await new Promise((r) => setTimeout(r, 450));
  assert.equal(q.find(job.id).status, 'done');
  assert.equal(q.find(job.id).downloaded, 2);
  assert.equal(batchSaved.length, 2);
  assert.equal(batchSaved[1].booruSource, 'cma');
  assert.deepEqual(addedKeys, [booruPostKey(samplePosts[0]), booruPostKey(samplePosts[1])]);

  // restoreJobs handles download_posts and strips credentials
  const rest = restoreJobs([{ id: 'bs1', kind: 'download_posts', site: 'cma', status: 'running', pendingPosts: [samplePosts[0]], credentials: { apiKey: 'x' } }]);
  assert.equal(rest[0].status, 'paused');
  assert.equal(rest[0].pendingPosts.length, 1);
  assert.ok(!('credentials' in rest[0]));
});

const quietIo = (fetchJson) => ({
  stale: () => false, fetchJson, fetchBytes: async () => new Uint8Array([1]), knownMd5: () => new Set(),
  packFor: () => null, add: async () => ({ status: 'added', item: {} }), save: async () => {}, saveJobs: async () => {}, emit: () => {},
});

await test('a board that refuses to answer is an error, not "0 downloaded"', async () => {
  const run = async (fetchJson, cred = null, site = 'rule34') => {
    const job = createDownloadJob('j', { site, tags: 'sky sort:score' });
    await runDownloadJob(job, quietIo(fetchJson), cred);
    return job;
  };
  const refusal = async () => 'Missing authentication. Go to api.rule34.xxx for more information'; // sent with HTTP 200
  const http = (status) => async () => { throw Object.assign(new Error('x'), { status }); };
  let job = await run(refusal);
  assert.equal(job.status, 'error');
  assert.equal(job.statusText, 'Rule34 now needs a free API key. Add it in Settings -> General.');
  job = await run(refusal, { userId: '1', apiKey: 'k' });
  assert.match(job.statusText, /did not accept the API key/);
  assert.match((await run(http(401), null, 'gelbooru')).statusText, /^Gelbooru now needs a free API key/);
  assert.match((await run(http(429), null, 'e621')).statusText, /slow down/);
  assert.match((await run(http(500), null, 'e621')).statusText, /\(500\)/);
  assert.match((await run(async () => ({ success: false, message: 'Too many tags' }), null, 'danbooru')).statusText, /Too many tags/);
  assert.equal((await run(async () => null, null, 'e621')).statusText, 'e621 did not answer');
  await assert.rejects(searchBooruPage(refusal, { site: 'rule34', tags: 'sky' }), /needs a free API key/);
});

await test('the key line copied from the site is split into the key and the user id', () => {
  const want = { apiKey: 'abc123', userId: '42' };
  assert.deepEqual(parseBooruCredentials('&api_key=abc123&user_id=42'), want);
  assert.deepEqual(parseBooruCredentials(' ?user_id=42&api_key=abc123 '), want);
  assert.deepEqual(parseBooruCredentials('https://api.rule34.xxx/index.php?page=dapi&api_key=abc123&user_id=42'), want);
  assert.equal(parseBooruCredentials('abc123'), null);
});

await test('sorting is written the way each board understands it', async () => {
  const sent = async (site, tags) => {
    let url = '';
    await searchBooruPage(async (u) => { url ||= u; return []; }, { site, tags });
    return new URL(url).searchParams.get('tags');
  };
  assert.equal(await sent('e621', 'sky sort:score'), 'sky order:score');
  assert.equal(await sent('e621', 'sky sort:score:asc'), 'sky order:score_asc');
  assert.equal(await sent('yandere', 'sky sort:score:desc'), 'sky order:score');
  assert.equal(await sent('rule34', 'sky order:score_asc'), 'sky sort:score:asc');
  assert.equal(await sent('rule34', 'sky sort:score -sea'), 'sky sort:score -sea');
  assert.equal(await sent('e621', 'sky order:random rating:s'), 'sky order:random rating:s');
});

await test('an empty result names the tag the board does not know', async () => {
  const board = async (u) => {
    const tags = new URL(u).searchParams.get('tags');
    return tags === 'sky' || tags === 'sea' ? [post()] : [];
  };
  const job = createDownloadJob('j', { site: 'e621', tags: 'sky skyy sort:score' });
  await runDownloadJob(job, quietIo(board));
  assert.equal(job.status, 'done');
  assert.equal(job.note, 'No posts with this tag on e621: skyy');
  assert.equal((await searchBooruPage(board, { site: 'e621', tags: 'sky sea' })).note, 'No posts match all of these tags together');
});

await test('the e621 answer with a "files" object gives a small thumbnail and dimensions', () => {
  const [p] = parseBooruPosts('e621', [{
    id: 5, rating: 's', tags: ['sky'],
    files: {
      meta: { md5: MD5, ext: 'jpg' },
      original: { width: 763, height: 1080, url: 'https://static1.e621.net/data/a.jpg' },
      preview: { jpg: 'https://static1.e621.net/data/preview/a.jpg' },
      sample: { jpg: 'https://static1.e621.net/data/sample/a.jpg' },
    },
  }]);
  assert.equal(p.imageUrl, 'https://static1.e621.net/data/a.jpg');
  assert.equal(p.thumbUrl, 'https://static1.e621.net/data/preview/a.jpg');
  assert.deepEqual([p.width, p.height], [763, 1080]);
});

await test('tags cut by an older version are filled in from the board the picture came from', async () => {
  const all = Array.from({ length: 150 }, (_, i) => 'tag_' + i);
  const item = { id: 'g_1', md5: MD5, tags: all.slice(0, 60), rating: 'sfw', booruSource: 'yandere', booruTags: all.slice(0, 60), booruRating: 'sfw' };
  const asked = [];
  const job = { id: 'bt1', kind: 'tag', hintUrl: '', pendingIds: ['g_1'], total: 1, done: 0, matched: 0 };
  await runTagJob(job, {
    stale: () => false, emit() {}, save() {}, saveJobs() {}, item: () => item,
    fetchJson: async (url) => { asked.push(new URL(url).hostname); return [post({ file_url: 'https://files.yande.re/a.jpg', tags: all.join(' ') })]; },
  });
  assert.deepEqual([asked.length, asked[0], job.matched], [1, 'yande.re', 1]);
  assert.equal(item.booruTags.length, 150);
  assert.equal(item.booruFull, true);
  assert.equal(item.tags.length, 60, 'the list shown in the gallery stays short');
});

await test('a re-saved picture gets its tags by the link kept with it', async () => {
  const item = { id: 'g_1', md5: 'f'.repeat(32), tags: [], rating: 'sfw', source: 'https://danbooru.donmai.us/posts/123?q=some+tag_%28name%29+' };
  const job = { id: 'bt1', kind: 'tag', hintUrl: '', pendingIds: ['g_1'], total: 1, done: 0, matched: 0 };
  await runTagJob(job, {
    stale: () => false, emit() {}, save() {}, saveJobs() {}, item: () => item,
    fetchJson: async (url) => (url === 'https://danbooru.donmai.us/posts/123.json' ? post({ id: 123, tags: undefined, tag_string_general: 'sky clouds' }) : []),
  });
  assert.equal(job.matched, 1);
  assert.deepEqual([item.booruSource, item.booruTags.includes('clouds')], ['danbooru', true]);
});

await test('files are asked from the board itself, not from the source of the picture', async () => {
  assert.equal(boardReferer('yandere'), 'https://yande.re/');
  assert.equal(boardReferer('nowhere'), '');
  let ref = null;
  const post = { site: 'yandere', id: '1', imageUrl: 'https://files.yande.re/image/1.jpg', ext: 'jpg', tags: ['tree'], rating: 'sfw', source: 'https://www.pixiv.net/artworks/1' };
  await importBooruPost(post, { fetchBytes: async (_u, o) => { ref = o.referer; return new Uint8Array(4); }, packFor: () => null, add: async () => ({ status: 'added', item: null }), save: async () => {} });
  assert.equal(ref, 'https://yande.re/');
});

await test('board roll: queries, wishes and boards that cannot be used', async () => {
  const base = sanitizeRoll({ sites: ['danbooru'], quality: 'good' });
  assert.equal(rollQuery('danbooru', base).tags, 'random:100 score:>=20');
  assert.match(rollQuery('konachan', { ...base, tags: 'landscape' }).tags, /^landscape order:random score:30\.\. rating:s$/);
  assert.equal(rollQuery('nasa', { ...base, tags: 'night_sky' }).tags, 'night sky');
  const post = (o) => ({ site: 'danbooru', id: '1', imageUrl: 'https://x.test/1.jpg', ext: 'jpg', tags: ['scenery'], rating: 'sfw', score: 50, width: 1600, height: 900, ...o });
  const fits = (o, cfg = {}) => fitsRoll(post(o), sanitizeRoll({ ...base, ...cfg }));
  assert.ok(fits({}));
  assert.ok(!fits({ score: 3 }), 'a low score');
  assert.ok(!fits({ width: 600, height: 400 }), 'too small');
  assert.ok(!fits({}, { shape: 'tall' }));
  assert.ok(!fits({ tags: ['comic'] }) && fits({ tags: ['comic'] }, { skips: [] }));
  assert.ok(!fits({ tags: ['cat'] }, { exclude: '-cat' }));
  assert.ok(!fits({ rating: 'nsfw' }) && fits({ rating: 'nsfw' }, { rating: 'any' }));
  assert.ok(!fits({ isVideo: true }));

  let calls = 0;
  const search = async (o) => { calls++; return { posts: [1, 2, 3].map((i) => post({ site: o.site, id: String(i) })) }; };
  const seen = new Set(), pools = new Map();
  for (let i = 0; i < 3; i++) assert.ok((await rollPost(search, base, { seen, pools })).post);
  assert.equal(seen.size, 3);
  assert.equal(calls, 1, 'the rest of an answer is used before asking again');
  const none = await rollPost(search, base, { seen, pools, tries: 2 });
  assert.equal(none.post, null);
  assert.ok(none.note);
  assert.match((await rollPost(search, { ...base, sites: ['rule34'] })).note, /API key/);
  assert.match((await rollPost(search, { ...base, sites: [] })).note, /at least one/);
  assert.equal((await rollPost(async () => { throw new Error('board is down'); }, base, { tries: 2 })).note, 'board is down');
});

await test('SSRF protection blocks localhost and private/LAN addresses', () => {
  for (const u of ['http://localhost/x', 'http://127.0.0.1/', 'http://[::1]/', 'http://10.1.2.3/', 'http://192.168.0.1/', 'http://172.20.0.1/', 'http://169.254.169.254/', 'http://100.100.1.1/', 'http://router.lan/', 'http://router/', 'http://0x7f.1/', 'file:///etc/passwd', 'ftp://x.test/', 'not a link']) assert.equal(isPublicHttpUrl(u), false, u);
  for (const u of ['https://example.com/a.jpg', 'http://8.8.8.8/', 'https://[2606:4700::1111]/']) assert.equal(isPublicHttpUrl(u), true, u);
  assert.ok(isPrivateIp('::ffff:127.0.0.1') && !isPrivateIp('1.1.1.1'));
});

console.log(`\nAll tests passed: ${passed}`);
