import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Paměť studenta mezi sezeními: úroveň, cíle, probraná témata a slabá místa.
 * Začínáme jednoduchým JSON souborem; až bude potřeba dotazovat historii,
 * přejde se na SQLite (node:sqlite) se stejným rozhraním.
 */
export interface LearnerProfile {
  level: 'beginner' | 'intermediate' | 'advanced' | null
  goals: string[]
  topics: { name: string; confidence: number; lastSeen: string }[]
  notes: string[]
}

const empty: LearnerProfile = { level: null, goals: [], topics: [], notes: [] }

export class LearnerStore {
  private dir = join(app.getPath('userData'), 'learner')
  private file = join(this.dir, 'profile.json')

  load(): LearnerProfile {
    if (!existsSync(this.file)) return structuredClone(empty)
    return { ...empty, ...(JSON.parse(readFileSync(this.file, 'utf8')) as LearnerProfile) }
  }

  save(p: LearnerProfile): void {
    mkdirSync(this.dir, { recursive: true })
    writeFileSync(this.file, JSON.stringify(p, null, 2), 'utf8')
  }

  /** Krátké shrnutí do systémového promptu. */
  summary(): string {
    const p = this.load()
    const parts: string[] = []
    if (p.level) parts.push(`Úroveň: ${p.level}`)
    if (p.goals.length) parts.push(`Cíle: ${p.goals.join('; ')}`)
    if (p.topics.length) {
      parts.push('Témata: ' + p.topics.map((t) => `${t.name} (${Math.round(t.confidence * 100)} %)`).join(', '))
    }
    if (p.notes.length) parts.push('Poznámky: ' + p.notes.slice(-5).join(' | '))
    return parts.join('\n')
  }
}
