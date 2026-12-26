# TODO

## Add a blog
- [ ] Add a blog section: posts as Markdown in `posts/`, built to static pages at build time (match the glass look; a "Writing" entry in the menu bar and dock).
- [ ] Decide the format (plain Markdown + frontmatter is enough) and an RSS feed.
- [ ] Dew should react on the blog index (idea: curls up to read while you scroll a post).
- [ ] Possible first posts: how Dew's glass and frost shaders work; building chasm from layout generator to CAD.

## Find a domain name
- [ ] Pick and buy a domain (candidates to check: benpham.dev, benpham.me, benpham.site, or something playful tied to Dew).
- [ ] Point it at GitHub Pages: add `public/CNAME`, create the DNS records, set the custom domain in repo Settings → Pages, then enable "Enforce HTTPS".
- [ ] Update `<title>`/meta URLs and the Open Graph tags once the domain is chosen.

## Polish
- [ ] Add an Open Graph image (a still of Dew) and a real favicon set.
- [x] Code-split the bundle: three.js (~550 kB minified) loads after the page is drawn.
- [ ] Safari/Firefox pass: liquid-glass refraction is Chromium-only and falls back to frosted CSS elsewhere.
