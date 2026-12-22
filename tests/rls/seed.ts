// `npm run seed:dev`: put the fake personas into local Supabase so Studio has data.
import { createPersonas, PERSONAS, TEST_EMAIL_DOMAIN, TEST_PASSWORD } from './setup.ts'

const { ids } = await createPersonas()

console.log(`Seeded ${PERSONAS.length} personas (password: ${TEST_PASSWORD})`)
for (const persona of PERSONAS) {
  console.log(`  ${persona}${TEST_EMAIL_DOMAIN}  ${ids[persona]}`)
}
