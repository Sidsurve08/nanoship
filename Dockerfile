FROM node:20-slim
RUN apt-get update -qq && apt-get install -y ffmpeg python3 make g++ && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
RUN mkdir -p /data/uploads
ENV NODE_ENV=production
ENV PORT=8080
ENV DB_PATH=/data/nanoship.db
ENV MEDIA_DIR=/data/uploads
EXPOSE 8080
CMD ["node", "server.js"]
