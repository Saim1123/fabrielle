// Webpack loaders use CommonJS.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const ts = require("typescript");

module.exports = function transpileMts(source) {
  const result = ts.transpileModule(source, {
    fileName: this.resourcePath,
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      sourceMap: true,
      inlineSources: true,
    },
  });
  this.callback(null, result.outputText, result.sourceMapText && JSON.parse(result.sourceMapText));
};
