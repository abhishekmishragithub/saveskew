declare module 'js-yaml-*/dist/js-yaml.js' {
  const yaml: {
    safeDump(value: unknown): string
    safeLoad(text: string): unknown
  }
  export default yaml
}
