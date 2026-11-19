# Build from the repository root so the backend and independent Node jobs use
# the same immutable legal catalog and birthday policy as the frontend.
FROM node:22-bookworm-slim@sha256:83f487e0a63425e5b4d146fb5e5be574bcbe1b7b843d3ebafdd95eaf7767a7e5
WORKDIR /app/backend-logic
COPY backend-logic/package.json backend-logic/package-lock.json ./
RUN npm ci --omit=dev
# Release 2.2.19k S7: link-preview images are captured from the website's render pages in headless Chromium (the
# Chrome Headless Shell build pinned by playwright-core, with its system libraries and fonts).
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN npx --no-install playwright-core install --with-deps --only-shell chromium && rm -rf /var/lib/apt/lists/*
COPY backend-logic/ ./
COPY shared/legal/ /app/shared/legal/
COPY shared/auth/ /app/shared/auth/
# Publication/collection retain their runtime gates. The release manifest binds
# source outside the image; validate the selected document bodies inside it.
RUN node --input-type=module -e "import {assertLegalArtifactIntegrity} from '../shared/legal/releaseGuard.mjs'; assertLegalArtifactIntegrity({verifySources:false});"
ENV NODE_ENV=production
CMD ["node", "server.js"]
