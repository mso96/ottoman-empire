# The palace for visitors (npm run demo): GitHub empires and a made-up court, recorded voices, files light enough for a phone.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run demo
RUN find dist-demo -type f \( -name '*.js' -o -name '*.css' -o -name '*.json' -o -name '*.glb' -o -name '*.gltf' -o -name '*.bin' -o -name '*.hdr' \) -exec gzip -9 -k {} +

FROM nginx:alpine
COPY --from=build /app/dist-demo /usr/share/nginx/html
COPY tools/site.conf /etc/nginx/templates/default.conf.template
ENV PORT=8080
EXPOSE 8080
