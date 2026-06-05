FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY shared ./shared
COPY services/payment ./services/payment
RUN npm install --workspace=@aerolink/shared --workspace=@aerolink/payment
RUN npm run build --workspace=@aerolink/shared --workspace=@aerolink/payment

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/shared ./shared
COPY --from=builder /app/services/payment ./services/payment
EXPOSE 3005
CMD ["node", "services/payment/dist/index.js"]
