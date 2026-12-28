FROM node:22-alpine AS build
WORKDIR /app
RUN npm install -g pnpm@10
COPY . .
RUN pnpm install --no-frozen-lockfile && pnpm run build
RUN sed -i 's/ روی LiteLLM//g' dist/index.html \
 && mkdir -p dist/fonts \
 && node -e "fetch('https://static.figma.com/font/Vazirmatn_wght__2').then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.arrayBuffer()}).then(b=>require('fs').writeFileSync('dist/fonts/Vazirmatn.ttf',Buffer.from(b)))" \
 && sed -i 's#https://static.figma.com/font/Vazirmatn_wght__2#/fonts/Vazirmatn.ttf#g; s#format("woff2")#format("truetype")#g' dist/assets/*.css \
 || echo "font copy skipped"

FROM nginx:1.27-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
