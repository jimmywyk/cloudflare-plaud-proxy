# Cloudflare Plaud Proxy

A Cloudflare Worker that acts as an authenticated pass-through proxy to the [Plaud AI Transcription API](https://github.com/Plaud-AI/plaud-sdk-public). Clients send requests with an API key; the worker forwards them to Plaud's regional endpoints with the correct auth headers.

## API Routes

| Method | Proxy Path | Plaud Target |
|---|---|---|
| `POST` | `/api/proxy/files/upload/generate-presigned-urls` | `/open/partner/files/upload/generate-presigned-urls` |
| `POST` | `/api/proxy/files/upload/complete-upload` | `/open/partner/files/upload/complete-upload` |
| `POST` | `/api/proxy/ai/transcriptions/` | `/open/partner/ai/transcriptions/` |
| `GET` | `/api/proxy/ai/transcriptions/:id` | `/open/partner/ai/transcriptions/{id}` |
| `GET` | `/api/health` | — |

## Authentication

All proxy routes (except `/api/health`) require the `X-API-Key` header:

```
X-API-Key: your-proxy-api-key
```

The worker validates this against the `PROXY_API_KEY` secret, then injects the correct Plaud auth headers (`Authorization: Bearer <token>` for file uploads, `X-Client-Id` + `X-Client-Api-Key` for transcription endpoints).

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Configure secrets

Set values in `.dev.vars` (local dev) or as `wrangler secret` (production):

| Secret | Purpose |
|---|---|
| `PROXY_API_KEY` | API key clients send in the `X-API-Key` header |
| `PLAUD_CLIENT_ID` | Your Plaud `client_id` (for `X-Client-Id` header) |
| `PLAUD_API_KEY` | Your Plaud API key (for `X-Client-Api-Key` header) |
| `PLAUD_USER_ACCESS_TOKEN` | Plaud user-level JWT (for file upload `Bearer` auth) |
| `PLAUD_BASE_URL` | Plaud regional base URL (defaults to `https://platform-us.plaud.ai/developer/api`) |

### 3. Run locally

```bash
npx wrangler dev
```

### 4. Deploy

```bash
npx wrangler deploy
```

## Usage Examples

### Upload a file (generate presigned URLs)

```bash
curl -X POST https://your-worker.workers.dev/api/proxy/files/upload/generate-presigned-urls \
  -H "X-API-Key: your-proxy-api-key" \
  -H "Content-Type: application/json" \
  -d '{"filesize": 10485760, "filetype": "mp3"}'
```

### Submit a transcription

```bash
curl -X POST https://your-worker.workers.dev/api/proxy/ai/transcriptions/ \
  -H "X-API-Key: your-proxy-api-key" \
  -H "Content-Type: application/json" \
  -d '{
    "file_url": "https://plaud-bucket.s3.amazonaws.com/your-file",
    "params": {
      "transcribe": { "language": "auto", "model": "plaud-fast-whisper" },
      "vad": { "decode_silence": false },
      "diarization": { "enabled": false }
    }
  }'
```

### Poll for transcription result

```bash
curl https://your-worker.workers.dev/api/proxy/ai/transcriptions/task_exec_xxx \
  -H "X-API-Key: your-proxy-api-key"
```

## Development

### Running tests

```bash
node test-runner.mjs
```

The test runner starts wrangler dev, runs 10 tests (health, auth, routing, CORS, and upstream connectivity), then cleans up.

### Project structure

```
src/
├── index.ts          # Router — path matching, method validation, error handling
├── auth.ts           # X-API-Key authentication + CORS headers
├── config.ts         # Plaud base URL and auth scheme detection
├── plaud-client.ts   # URL rewriting, auth injection, upstream fetch + relay
└── types.ts          # Env interface and shared types
```

## How it works

1. Client sends a request with `X-API-Key` to a `/api/proxy/...` path
2. The worker validates the API key
3. The worker rewrites `/api/proxy/*` to Plaud's `/open/partner/*` path
4. Plaud auth headers are injected based on the endpoint type
5. The request body (if any) is streamed to Plaud
6. Plaud's response is relayed back with CORS headers

## License

Apache 2.0
