const fs = require("fs");
const path = require("path");
const Twig = require("twig");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const MiniCssExtractPlugin = require("mini-css-extract-plugin");
const CopyWebpackPlugin = require("copy-webpack-plugin");


// Unique build revision so every build produces new asset versions/filenames.
const BUILD_REVISION = process.env.BUILD_REVISION || String(Date.now());

// Source scripts must load in this dependency order (IIFE globals).
const SCRIPTS = [
  "./js/utils.js",
  "./js/icons.js",
  "./js/router.js",
  "./js/templates.js",
  "./js/viewTemplates.js",
  "./js/authManager.js",
  "./js/syncManager.js",
  "./js/calendarWeek.js",
  "./js/store.js",
  "./js/notificationManager.js",
  "./js/views/statsView.js",
  "./js/views/modal/core.js",
  "./js/views/modal/entities.js",
  "./js/views/modal/system.js",
  "./js/views/modal/categories.js",
  "./js/views/modal/boot.js",
  "./js/views/conflictModal.js",
  "./js/views/authModal.js",
  "./js/views/authGateView.js",
  "./js/views/changeLogModal.js",
  "./js/views/familyPanel.js",
  "./js/views/reminders.js",
  "./js/views/agendaView.js",
  "./js/views/kanbanView.js",
  "./js/views/clientsView.js",
  "./js/app/core.js",
  "./js/app/pwa.js",
  "./js/app/account.js",
  "./js/app/render.js",
  "./js/app/events.js",
  "./js/app/boot.js",
];

// Pages are Twig templates rendered at build time, so the output stays static and works offline.
// Every file in templates/pages becomes <name>.html.
const TEMPLATES_DIR = path.resolve(__dirname, "templates");
const PAGES = fs
  .readdirSync(path.join(TEMPLATES_DIR, "pages"))
  .filter((file) => file.endsWith(".twig"))
  .sort()
  .map((file) => path.basename(file, ".twig"));

Twig.cache(false);
const renderPage = (name) => Twig.twig({
  path: path.join(TEMPLATES_DIR, "pages", `${name}.twig`),
  base: TEMPLATES_DIR,
  async: false,
  rethrow: true,
}).render();

// Rebuild in watch mode when any template changes.
const watchTemplatesPlugin = {
  apply(compiler) {
    compiler.hooks.thisCompilation.tap("WatchTemplates", (compilation) => {
      compilation.contextDependencies.add(TEMPLATES_DIR);
    });
  },
};

// Writes sw.js with the exact list of built files, so the cache never goes stale.
const serviceWorkerPlugin = {
  apply(compiler) {
    const { Compilation, sources } = compiler.webpack;
    compiler.hooks.thisCompilation.tap("ServiceWorker", (compilation) => {
      compilation.hooks.processAssets.tap(
        { name: "ServiceWorker", stage: Compilation.PROCESS_ASSETS_STAGE_REPORT },
        () => {
          const assets = Object.keys(compilation.assets).filter((n) => !n.endsWith(".map")).sort();
          const source = fs.readFileSync(path.resolve(__dirname, "sw.js"), "utf8")
            .replace("__REVISION__", BUILD_REVISION)
            .replace("__ASSETS__", JSON.stringify(["./", ...assets.map((n) => "./" + n)]));
          compilation.emitAsset("sw.js", new sources.RawSource(source));
        }
      );
    });
  },
};

module.exports = (env, argv) => {
  const isProd = argv.mode === "production";
  const revisionSuffix = BUILD_REVISION;

  const plugins = [
    new MiniCssExtractPlugin({
      filename: `css/[name].[contenthash:12].${revisionSuffix}.css`,
      chunkFilename: `css/[id].[contenthash:12].${revisionSuffix}.css`,
    }),
    ...PAGES.map(
      (page) =>
        new HtmlWebpackPlugin({
          templateContent: () => renderPage(page),
          filename: `${page}.html`,
          inject: "body",
          chunks: ["main"],
          minify: isProd
            ? {
                collapseWhitespace: true,
                keepClosingSlash: true,
                removeComments: true,
                removeRedundantAttributes: true,
                removeScriptTypeAttributes: true,
                removeStyleLinkTypeAttributes: true,
                useShortDoctype: true,
              }
            : false,
        })
    ),
    new CopyWebpackPlugin({
      patterns: [
        { from: "manifest.json", to: "manifest.json" },
        { from: "icons", to: "icons" },
        ],
    }),
    watchTemplatesPlugin,
    serviceWorkerPlugin,
  ];

  return {
    mode: isProd ? "production" : "development",
    devServer: {
      static: { directory: path.resolve(__dirname, "dist") },
      historyApiFallback: {
        rewrites: [
          { from: /^\/$/, to: "/index.html" },
          { from: /^\/projects(?:\/)?$/, to: "/projects.html" },
          { from: /^\/kanban(?:\/)?$/, to: "/kanban.html" },
          { from: /^\/(?:entities|clients)(?:\/)?$/, to: "/entities.html" },
          { from: /^\/settings(?:\/)?$/, to: "/settings.html" },
          { from: /^\/guide(?:\/)?$/, to: "/guide.html" },
        ],
      },
      hot: false,
    },
    entry: {
      main: [...SCRIPTS, "./css/main.css"],
    },
    output: {
      path: path.resolve(__dirname, "dist"),
      filename: `js/[name].[contenthash:12].${revisionSuffix}.js`,
      chunkFilename: `js/[name].[contenthash:12].${revisionSuffix}.js`,
      assetModuleFilename: "assets/[hash][ext][query]",
      clean: {
        // HTML is generated only from templates/; stale build output is removed.
        keep: () => false,
      },
      publicPath: "./",
    },
    module: {
      rules: [
        {
          test: /\.css$/i,
          use: [MiniCssExtractPlugin.loader, "css-loader"],
        },
        {
          test: /\.(png|svg|jpe?g|gif|webp|ico)$/i,
          type: "asset/resource",
        },
        {
          test: /\.(woff2?|eot|ttf|otf)$/i,
          type: "asset/resource",
        },
      ],
    },
    optimization: {
      splitChunks: false, // keep everything in one bundle per entry
      runtimeChunk: false,
    },
    plugins,
    devtool: isProd ? false : "source-map",
    stats: "minimal",
  };
};
