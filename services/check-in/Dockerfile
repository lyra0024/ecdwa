FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY shared ./shared
COPY services/check-in ./services/check-in
RUN npm install --workspace=@aerolink/shared --workspace=@aerolink/check-in
RUN npm run build --workspace=@aerolink/shared --workspace=@aerolink/check-in

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/shared ./shared
COPY --from=builder /app/services/check-in ./services/check-in
EXPOSE 3002
CMD ["node", "services/check-in/dist/index.js"]
