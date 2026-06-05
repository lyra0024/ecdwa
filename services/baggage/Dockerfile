FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY shared ./shared
COPY services/baggage ./services/baggage
RUN npm install --workspace=@aerolink/shared --workspace=@aerolink/baggage
RUN npm run build --workspace=@aerolink/shared --workspace=@aerolink/baggage

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/shared ./shared
COPY --from=builder /app/services/baggage ./services/baggage
EXPOSE 3003
CMD ["node", "services/baggage/dist/index.js"]
