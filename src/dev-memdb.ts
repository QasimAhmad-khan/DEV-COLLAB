/**
 * Dev launcher: spins up an in-memory MongoDB then starts the server.
 * No external MongoDB installation needed.
 * Usage: npx ts-node-dev --respawn --transpile-only src/dev-memdb.ts
 */
import 'dotenv/config'
import { MongoMemoryServer } from 'mongodb-memory-server'

async function main() {
  const mongod = await MongoMemoryServer.create({ instance: { port: 27888 } })
  const uri = mongod.getUri()
  process.env['MONGODB_URI'] = uri
  console.log(`[memdb] MongoDB in-memory running at ${uri}`)

  // Dynamically import index so it picks up the overridden MONGODB_URI
  await import('./index')

  process.on('SIGINT', async () => {
    await mongod.stop()
    process.exit(0)
  })
}

main().catch(err => { console.error(err); process.exit(1) })
