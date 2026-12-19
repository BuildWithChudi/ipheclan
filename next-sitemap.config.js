/** @type {import('next-sitemap').IConfig} */
module.exports = {
  siteUrl: "https://ipheclan.com",
  generateRobotsTxt: false,
  generateIndexSitemap: false,
  sitemapSize: 5000,
  changefreq: "weekly",
  priority: 0.7,
  trailingSlash: false,
  exclude: [
    "/404",
    "/500",
    "/admin",
    "/admin/*",
    "/checkout",
    "/live",
    "/shop",
    "/shop/*",
    "/mock-pay/*",
    "/t/*",
    "/o/*",
  ],
  // /events is rendered per request (live stock), so next-sitemap cannot see
  // it in the build output. List it by hand.
  additionalPaths: async (config) => [
    await config.transform(config, "/events"),
  ],
  transform: async (config, path) => {
    const priorityMap = {
      "/": 1.0,
      "/work": 0.9,
      "/clan": 0.8,
      "/about": 0.7,
      "/events": 0.9,
      "/privacy": 0.2,
    };
    return {
      loc: path,
      changefreq: config.changefreq,
      priority: priorityMap[path] ?? config.priority,
      lastmod: new Date().toISOString(),
    };
  },
};
