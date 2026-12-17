# Stage 1: Build React SPA
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

ARG REACT_APP_API_URL=/api
ARG REACT_APP_API_IMAGE_URL=/uploads
ARG REACT_APP_PUBLIC_URL=

ENV REACT_APP_API_URL=$REACT_APP_API_URL
ENV REACT_APP_API_IMAGE_URL=$REACT_APP_API_IMAGE_URL
ENV REACT_APP_PUBLIC_URL=$REACT_APP_PUBLIC_URL

COPY . .
RUN npm run build

# Stage 2: Serve with Nginx
FROM nginx:1.27-alpine

COPY --from=builder /app/build /usr/share/nginx/html
COPY nginx/default.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
