'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

function fail(message) { throw new Error(message); }
function required(name) {
  const value = process.env[name];
  if (!value || !value.trim()) fail(name + ' is required');
  return value;
}
function bool(name, fallback) {
  const value = process.env[name];
  if (value === undefined || value === '') return fallback;
  if (/^(true|1)$/i.test(value)) return true;
  if (/^(false|0)$/i.test(value)) return false;
  fail(name + ' must be true or false');
}
function httpURL(name, value) {
  let parsed;
  try { parsed = new URL(value); } catch { fail(name + ' must be an absolute HTTP(S) URL'); }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash) {
    fail(name + ' must be an absolute HTTP(S) URL without credentials, query or fragment');
  }
  return value.replace(/\/+$/, '');
}

function main() {
  process.umask(0o077);
  required('PICGO_SERVER_SECRET');
  const mode = process.env.PICGO_S3_MODE || 'env';
  if (mode === 'manual') {
    console.log('[picgo] manual mode: keeping persisted uploader configuration');
    return;
  }
  if (mode !== 'env') fail('PICGO_S3_MODE must be env or manual');

  const endpoint = httpURL('S3_ENDPOINT', required('S3_ENDPOINT'));
  const name = (process.env.S3_CONFIG_NAME || 'default').trim();
  if (!name) fail('S3_CONFIG_NAME must not be blank');

  let outputURLPattern = process.env.S3_OUTPUT_URL_PATTERN || '';
  if (!outputURLPattern && process.env.S3_PUBLIC_BASE_URL) {
    outputURLPattern = httpURL('S3_PUBLIC_BASE_URL', process.env.S3_PUBLIC_BASE_URL) + '/{path}';
  }
  if (outputURLPattern && !/^https?:\/\//i.test(outputURLPattern)) {
    fail('S3_OUTPUT_URL_PATTERN must begin with http:// or https://');
  }

  const acl = process.env.S3_ACL || 'private';
  if (!['private','public-read','public-read-write','authenticated-read','aws-exec-read','bucket-owner-read','bucket-owner-full-control'].includes(acl)) {
    fail('S3_ACL must be a supported S3 canned ACL');
  }
  const patch = {
    accessKeyID: required('S3_ACCESS_KEY'),
    secretAccessKey: required('S3_SECRET_KEY'),
    bucketName: required('S3_BUCKET'),
    endpoint,
    region: process.env.S3_REGION || 'us-east-1',
    uploadPath: process.env.S3_UPLOAD_PATH || '{year}/{month}/{sha256}.{extName}',
    pathStyleAccess: bool('S3_PATH_STYLE', true),
    rejectUnauthorized: bool('S3_REJECT_UNAUTHORIZED', true),
    acl,
    proxy: process.env.S3_PROXY || '',
    outputURLPattern,
    // Prevent obsolete URL settings in a migrated profile from overriding environment settings.
    urlPrefix: '',
    urlSuffix: '',
    disableBucketPrefixToURL: false
  };

  const { PicGo } = require('/usr/local/lib/node_modules/picgo');
  const configPath = path.join(os.homedir(), '.picgo', 'config.json');
  const picgo = new PicGo(configPath);
  if (!picgo.helper.uploader.getIdList().includes('aws-s3')) {
    fail('S3 uploader is not loaded; check persistent volume/plugin installation');
  }
  picgo.uploaderConfig.createOrUpdate('aws-s3', name, patch);
  fs.chmodSync(configPath, 0o600);
  console.log('[picgo] S3 environment configuration applied');
}

try {
  main();
} catch (error) {
  // Do not dump configuration or credentials in logs.
  console.error('[picgo] configuration failed:', error.message);
  process.exitCode = 1;
}
