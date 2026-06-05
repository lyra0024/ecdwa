FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY services/gateway ./services/gateway
RUN npm install --workspace=@aerolink/gateway
RUN npm run build --workspace=@aerolink/gateway

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/services/gateway ./services/gateway
COPY services/gateway/public ./services/gateway/public
EXPOSE 8080
CMD ["node", "services/gateway/dist/index.js"]
