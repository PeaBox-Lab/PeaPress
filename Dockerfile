# Demo site image: builds the starter site and serves it with nginx.
# Build:  docker build -t peapress-demo .
# Run:    docker run --rm -p 8080:80 peapress-demo
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
RUN node peapress.js build

FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
