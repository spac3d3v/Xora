import { describe, expect, it } from 'vitest'
import { crumbs, isImage, mediaKind, runsCode, select, sortFiles, visibleRange , dateGroup, layoutRows, iconKey } from './files'

const file = (name: string, size = 1, isDir = false) => ({ name, size, isDir, path: name, modified: 0, hidden: false })

describe('files', () => {
  it('builds breadcrumbs', () => {
    expect(crumbs('C:\\Users\\me').map(c => c.path)).toEqual(['C:\\', 'C:\\Users', 'C:\\Users\\me'])
    expect(crumbs('C:\\')).toHaveLength(1)
  })
  it('keeps folders first and sorts numbers naturally', () => {
    const names = sortFiles([file('a10'), file('a2'), file('z', 0, true)], 'name').map(f => f.name)
    expect(names).toEqual(['z', 'a2', 'a10'])
  })
  it('renders only the rows near the view', () => {
    expect(visibleRange(0, 360, 36, 50000)).toEqual([0, 15])
    expect(visibleRange(36000, 360, 36, 50000)).toEqual([995, 1015])
    expect(visibleRange(99999, 360, 36, 3)).toEqual([3, 3])
  })
  it('selects like Explorer', () => {
    const order = ['a', 'b', 'c', 'd']
    const one = select(order, new Set(), undefined, 'b', false, false)
    expect([...select(order, one.selected, one.anchor, 'd', false, true).selected]).toEqual(['b', 'c', 'd'])
    expect([...select(order, one.selected, one.anchor, 'd', true, false).selected]).toEqual(['b', 'd'])
    expect([...select(order, one.selected, one.anchor, 'b', true, false).selected]).toEqual([])
    expect(mediaKind('A.MP4')).toBe('video')
    expect(mediaKind('a.txt')).toBeNull()
  })
  it('recognises images and runnable files', () => {
    expect(isImage('A.JPG')).toBe(true)
    expect(runsCode('x.pdf.exe ')).toBe(true)
    expect(runsCode('x.pdf')).toBe(false)
  })
})

describe('explorer layout', () => {
  it('names date groups', () => {
    const now = new Date(2027, 0, 15, 12)
    const at = (y: number, m: number, d: number) => new Date(y, m, d, 9).getTime() / 1000
    expect(dateGroup(at(2027, 0, 15), now)).toBe('Today')
    expect(dateGroup(at(2027, 0, 14), now)).toBe('Yesterday')
    expect(dateGroup(at(2027, 0, 11), now)).toBe('Earlier this week')
    expect(dateGroup(at(2027, 0, 2), now)).toBe('Earlier this month')
    expect(dateGroup(at(2025, 5, 1), now)).toBe('A long time ago')
  })
  it('starts a new row and heading for each group', () => {
    const rows = layoutRows(5, 2, 100, i => (i < 3 ? 'a' : 'b'))
    expect(rows.map(r => [r.title ?? '', r.start, r.end, r.top])).toEqual(
      [['a', 0, 0, 0], ['', 0, 2, 34], ['', 2, 3, 134], ['b', 3, 3, 234], ['', 3, 5, 268]])
  })
  it('shares one icon between files of a type', () => {
    expect(iconKey({ name: 'a.txt', path: 'C:\\a.txt', modified: 1 })).toBe('type:txt')
    expect(iconKey({ name: 'a.exe', path: 'C:\\a.exe', modified: 1 })).toBe('1:C:\\a.exe')
  })
})
