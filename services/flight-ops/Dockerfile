FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY shared ./shared
COPY services/flight-ops ./services/flight-ops
RUN npm install --workspace=@aerolink/shared --workspace=@aerolink/flight-ops
RUN npm run build --workspace=@aerolink/shared --workspace=@aerolink/flight-ops

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/shared ./shared
COPY --from=builder /app/services/flight-ops ./services/flight-ops
EXPOSE 3004
CMD ["node", "services/flight-ops/dist/index.js"]
