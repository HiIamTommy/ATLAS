/**
 * Skládá streamovaný text od Clauda do celých vět pro TTS.
 * Text za značkou ---NOTES--- se nečte nahlas, patří do pracovního panelu.
 */
export class SentenceSplitter {
  private buffer = ''
  private inNotes = false

  push(chunk: string): { speak: string[]; notes: string } {
    if (this.inNotes) return { speak: [], notes: chunk }
    this.buffer += chunk
    let notes = ''
    const marker = this.buffer.indexOf('---NOTES---')
    if (marker !== -1) {
      notes = this.buffer.slice(marker + '---NOTES---'.length)
      this.buffer = this.buffer.slice(0, marker)
      this.inNotes = true
    }
    const speak: string[] = []
    const re = /[^.!?…]+[.!?…]+(\s+|$)/g
    let last = 0
    for (let m = re.exec(this.buffer); m; m = re.exec(this.buffer)) {
      speak.push(m[0].trim())
      last = re.lastIndex
    }
    this.buffer = this.buffer.slice(last)
    if (this.inNotes && this.buffer.trim()) {
      speak.push(this.buffer.trim())
      this.buffer = ''
    }
    return { speak, notes }
  }

  flush(): string[] {
    const rest = this.buffer.trim()
    this.buffer = ''
    this.inNotes = false
    return rest ? [rest] : []
  }
}
