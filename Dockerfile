# Stage 1 — Build
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json .npmrc ./
RUN npm ci
COPY . .
# URL de l'API, compilée dans le bundle (voir .env.example)
ARG VITE_API_URL=http://localhost:3000
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

# Stage 2 — Serve
FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
# Exécuté par le point d'entrée de nginx:alpine au démarrage du conteneur.
COPY nginx/40-version.sh /docker-entrypoint.d/40-version.sh
RUN chmod +x /docker-entrypoint.d/40-version.sh
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
