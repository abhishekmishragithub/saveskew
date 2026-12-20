import { scanYaml } from './yaml.ts'
self.onmessage = (event: MessageEvent<number>) => {
  try {
    self.postMessage({ result: scanYaml(event.data) })
  } catch (error) {
    self.postMessage({ error: String(error) })
  }
}
