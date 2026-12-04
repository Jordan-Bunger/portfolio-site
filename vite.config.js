function docsStaticIndexPlugin() {
  const rewriteDocs = (req, res, next) => {
    const url = req.url || '';
    if (/^\/docs(\?.*)?$/.test(url)) {
      const qs = url.slice('/docs'.length);
      res.statusCode = 302;
      res.setHeader('Location', `/docs/${qs}`);
      res.end();
      return;
    }
    if (/^\/docs\/(\?.*)?$/.test(url)) {
      req.url = `/docs/index.html${url.slice('/docs/'.length)}`;
    }
    next();
  };

  return {
    name: 'docs-static-index',
    configureServer(server) {
      server.middlewares.use(rewriteDocs);
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewriteDocs);
    },
  };
}

export default {
  base: './',
  plugins: [docsStaticIndexPlugin()],
};
