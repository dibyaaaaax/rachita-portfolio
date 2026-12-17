#!/usr/bin/env bash
# Build a copy of the site that works from any folder (relative paths), used for the Claude preview.
set -euo pipefail
cd "$(dirname "$0")/.."
PUBLIC_MEDIA_BASE_URL=./media npx astro build --outDir preview >/dev/null
sed -i 's#href="/_astro/#href="./_astro/#g; s#src="/_astro/#src="./_astro/#g; s#href="/favicon.svg"#href="./favicon.svg"#g' preview/index.html
sed -i 's#</title>#</title><meta name="claude:search" content="Landing page preview for a videographer portfolio. Full-screen muted video loops play behind large titles and switch to the next film as you scroll past the middle of each scene, followed by a selected work list, about section and contact footer. Dark cinematic layout, like a film studio showreel site.">#' preview/index.html
mv preview/_astro preview/assets && sed -i "s#\./_astro/#./assets/#g" preview/index.html
echo "preview/ ready"
