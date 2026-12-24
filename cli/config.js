import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
// Keep existing local settings and encrypted credentials accessible in place.
const legacy=path.join(os.homedir(),'.novyx-preview')
export const dataDir=fs.existsSync(legacy)?legacy:path.join(os.homedir(),'.novyxai')
