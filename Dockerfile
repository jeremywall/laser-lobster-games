FROM node:26.15.1-slim
WORKDIR /app
# Node 25 and newer don't ship corepack, so pnpm comes from npm: the version in the root
# package.json's packageManager.
RUN npm install -g pnpm@12.29.0
COPY . .
# Railway passes these to the build only when they're declared here. The website build bakes
# them in, and writes build.json beside the site for the server's /version.
ARG RAILWAY_GIT_COMMIT_SHA
ARG RAILWAY_ENVIRONMENT_NAME
RUN pnpm install --frozen-lockfile && pnpm build
ENV NODE_ENV=production \
    HOST=0.0.0.0
# Railway sets PORT; 8787 is the fallback for plain `docker run`.
EXPOSE 8787
WORKDIR /app/apps/server
CMD ["node", "src/index.ts"]
