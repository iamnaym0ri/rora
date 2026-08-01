FROM node:22-bookworm-slim AS runtime

ENV NODE_ENV=production
WORKDIR /app/backend-logic

COPY --chown=node:node backend-logic/package.json backend-logic/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY --chown=node:node backend-logic/ ./
COPY --chown=node:node shared/designStudio/logic/ /app/shared/designStudio/logic/
COPY --chown=node:node shared/designStudio/recipes/channelHub/ /app/shared/designStudio/recipes/channelHub/
COPY --chown=node:node shared/designStudio/registryCatalog.mjs /app/shared/designStudio/registryCatalog.mjs
COPY --chown=node:node shared/designStudio/registryDiagnostics.mjs /app/shared/designStudio/registryDiagnostics.mjs

RUN mkdir -p uploads && chown -R node:node uploads

USER node
EXPOSE 5000
CMD ["npm", "start"]
