import { describe, expect, it } from 'vitest'
import { buildCsv, escapeCsvCell } from '../../src/lib/csvExport.ts'
import { computeSkillMatch } from '../../src/lib/skillMatch.ts'

describe('v1.5 helpers: skillMatch & csvExport', () => {
  it('matches skills case-insensitively and handles empty stacks', () => {
    expect(computeSkillMatch([], ['React'])).toEqual({ matched: 0, total: 0, matchedSkills: [] })
    expect(computeSkillMatch(['React', 'Postgres', 'Go'], ['react', 'POSTGRES'])).toEqual({
      matched: 2,
      total: 3,
      matchedSkills: ['React', 'Postgres'],
    })
  })

  it('neutralizes CSV formula injection and quotes commas/newlines', () => {
    expect(escapeCsvCell('=cmd|calc')).toBe("'=cmd|calc")
    expect(escapeCsvCell('+1+2')).toBe("'+1+2")
    expect(escapeCsvCell('-SUM(A1)')).toBe("'-SUM(A1)")
    expect(escapeCsvCell('@evil')).toBe("'@evil")
    expect(escapeCsvCell('hello, "world"')).toBe('"hello, ""world"""')

    const csv = buildCsv(['Name', 'Note'], [['Alice', '=HYPERLINK("http://evil")']])
    expect(csv).toBe('Name,Note\r\nAlice,"\'=HYPERLINK(""http://evil"")"\r\n')
  })
})
