if (-not (Get-Command cloudflared -ErrorAction SilentlyContinue)) { throw 'Pasang cloudflared terlebih dahulu: winget install --id Cloudflare.cloudflared --exact' }
cloudflared tunnel --url http://127.0.0.1:8787
