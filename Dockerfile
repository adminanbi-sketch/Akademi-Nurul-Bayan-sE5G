# SiAkad ANBI - server Node.js (tanpa dependensi). Data disimpan di /app/storage (pasang sebagai volume!).
FROM node:20-alpine
WORKDIR /app
COPY . .
RUN mkdir -p /app/storage && chown -R node:node /app
ENV HOST=0.0.0.0 PORT=8080 DATA_DIR=/app/storage APP_TZ=Asia/Jakarta
# Di belakang proxy HTTPS (Caddy/Nginx/Cloudflare): set TRUST_PROXY=1 agar IP & cookie Secure benar.
EXPOSE 8080
USER node
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:8080/api/time >/dev/null || exit 1
CMD ["node", "server.js"]
