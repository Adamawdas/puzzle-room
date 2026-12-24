#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const serverUrl = (process.env.GITHUB_SERVER_URL || '').replace(/\/$/, '');
const apiBase = (process.env.FORGEJO_API_URL || (serverUrl ? `${serverUrl}/api/v1` : '')).replace(/\/$/, '');
const repo = process.env.GITHUB_REPOSITORY || '';
const token = process.env.FORGEJO_TOKEN || '';
const tag = process.env.RELEASE_TAG || '';
const sha = process.env.RELEASE_SHA || '';
const assetsDir = process.env.ASSETS_DIR || 'release-assets';

if (!apiBase || !repo || !token || !tag) {
  console.error('Missing required env vars: FORGEJO_API_URL/GITHUB_SERVER_URL, GITHUB_REPOSITORY, FORGEJO_TOKEN, RELEASE_TAG');
  process.exit(1);
}

const authHeaders = {
  Authorization: `token ${token}`,
  Accept: 'application/json',
};

async function apiJson(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: { ...authHeaders, ...(opts.headers || {}) },
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch {}
  return { status: res.status, ok: res.ok, json, text };
}

async function ensureRelease() {
  const tagUrl = `${apiBase}/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`;
  const existing = await apiJson(tagUrl);
  if (existing.ok && existing.json?.id) {
    console.log(`Using existing release #${existing.json.id} for tag ${tag}`);
    return existing.json;
  }
  if (existing.status !== 404) {
    throw new Error(`Failed to check release for ${tag} (HTTP ${existing.status}): ${existing.text}`);
  }

  const createUrl = `${apiBase}/repos/${repo}/releases`;
  const payload = {
    tag_name: tag,
    name: `Puzzle Room ${tag}`,
    body: `Android APK release ${tag}.`,
    draft: false,
    prerelease: false,
  };
  if (sha) payload.target_commitish = sha;

  const created = await apiJson(createUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!created.ok || !created.json?.id) {
    throw new Error(`Failed to create release ${tag} (HTTP ${created.status}): ${created.text}`);
  }
  console.log(`Created release #${created.json.id} for tag ${tag}`);
  return created.json;
}

async function uploadAssets(releaseId) {
  const files = fs.readdirSync(assetsDir)
    .filter((name) => fs.statSync(path.join(assetsDir, name)).isFile())
    .sort();
  if (!files.length) {
    throw new Error(`No release assets found in ${assetsDir}`);
  }

  const assetsUrl = `${apiBase}/repos/${repo}/releases/${releaseId}/assets`;
  const listed = await apiJson(assetsUrl);
  const existingAssets = listed.ok && Array.isArray(listed.json) ? listed.json : [];

  for (const name of files) {
    const prev = existingAssets.find((a) => a.name === name);
    if (prev) {
      const del = await apiJson(`${assetsUrl}/${prev.id}`, { method: 'DELETE' });
      if (!del.ok && del.status !== 404) {
        throw new Error(`Failed to delete old asset ${name} (HTTP ${del.status}): ${del.text}`);
      }
      console.log(`Removed previous asset: ${name}`);
    }

    const filePath = path.join(assetsDir, name);
    const data = fs.readFileSync(filePath);
    const form = new FormData();
    form.append('attachment', new Blob([data]), name);

    const up = await fetch(`${assetsUrl}?name=${encodeURIComponent(name)}`, {
      method: 'POST',
      headers: authHeaders,
      body: form,
    });
    const upText = await up.text();
    if (!up.ok) {
      throw new Error(`Failed to upload asset ${name} (HTTP ${up.status}): ${upText}`);
    }
    console.log(`Uploaded ${name} (${data.length} bytes)`);
  }
}

const release = await ensureRelease();
await uploadAssets(release.id);
if (release.html_url) console.log(`Release URL: ${release.html_url}`);
