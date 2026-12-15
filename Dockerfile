FROM node:24-slim
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@12.29.0 --activate
COPY . .
RUN pnpm install --frozen-lockfile && pnpm build
ENV NODE_ENV=production \
    HOST=0.0.0.0
# Railway sets PORT; 8787 is the fallback for plain `docker run`.
EXPOSE 8787
WORKDIR /app/apps/server
CMD ["node", "src/index.ts"]
