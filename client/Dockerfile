# Dev-oriented image: runs the Vite dev server with hot reload.
# For production the client is built and served by Vercel, not this image.
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

EXPOSE 5173

CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
