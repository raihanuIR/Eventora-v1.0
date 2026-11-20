# ---- build the Expo web app ----
FROM node:22-slim AS build
WORKDIR /repo

COPY package.json package-lock.json ./
COPY apps/client/package.json apps/client/package.json
COPY apps/desktop/package.json apps/desktop/package.json
COPY packages/shared packages/shared
# install only what the web build needs (skips Electron)
RUN npm install --no-audit --no-fund -w @eventora/client -w @eventora/shared

COPY apps/client apps/client
# empty = same origin; nginx proxies /api and /socket.io to the API container
ENV EXPO_PUBLIC_API_URL=""
RUN cd apps/client && npx expo export -p web --output-dir /dist

# ---- serve it ----
FROM nginx:1.27-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /dist /usr/share/nginx/html
EXPOSE 80
