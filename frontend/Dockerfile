FROM node:22-alpine

WORKDIR /app

COPY frontend/package*.json ./
RUN npm install

COPY frontend/ ./

EXPOSE 5173

# Run the Vite dev server and bind to 0.0.0.0 so it can be accessed from outside the container
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]