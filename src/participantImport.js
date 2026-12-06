// 참여자 엑셀 일괄등록: 파일(.xlsx·.csv)을 읽어 행마다 참여자 등록 요청 본문(POST /api/participants)으로 바꾼다.
// 파일 읽기는 Front 리포 src/web/data/roster/read.ts(별도 라이브러리 없이 DecompressionStream·DOMParser 사용)를 옮겨 왔다.
// 서버에 일괄등록 API가 없어 화면이 한 명씩 등록한다. 여기서는 읽기·열 인식·행 검사만 하고 서버 호출은 하지 않는다.

export const MAX_ROWS = 5000
export const MAX_BYTES = 10 * 1024 * 1024

export class ImportError extends Error {}

/* ---------- 파일 읽기 ---------- */

// CSV를 행으로 나눈다. 구분자는 첫 줄에서 가장 많이 나온 것(탭·세미콜론·쉼표). 큰따옴표 안의 구분자·줄바꿈·""를 처리한다
export function parseCsv(input) {
  const text = input.replace(/^﻿/, '')
  const first = text.split(/\r?\n/, 1)[0] ?? ''
  const count = (ch) => first.split(ch).length - 1
  const delimiter = ['\t', ';', ','].map((c) => [c, count(c)]).sort((a, b) => b[1] - a[1])[0][0]
  const rows = []
  let row = [], part = '', quoted = false, n = 1, start = 1
  const endRow = () => {
    row.push(part)
    if (row.some((v) => v.trim())) rows.push({ n: start, cells: row })
    row = []
    part = ''
  }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') { part += '"'; i++ } else quoted = !quoted
    } else if (ch === delimiter && !quoted) {
      row.push(part)
      part = ''
    } else if ((ch === '\n' || ch === '\r') && !quoted) {
      if (ch === '\r' && text[i + 1] === '\n') i++
      endRow()
      start = ++n
    } else {
      if (ch === '\n') n++
      part += ch
    }
  }
  endRow()
  return rows
}

// 한국어 윈도우 엑셀의 'CSV(쉼표로 분리)'는 CP949로 저장된다. UTF-8로 읽히지 않으면 EUC-KR(CP949)로 다시 읽는다
export function decodeCsv(buffer) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer) } catch { return new TextDecoder('euc-kr').decode(buffer) }
}

const u32 = (v, at) => v.getUint32(at, true)
const u16 = (v, at) => v.getUint16(at, true)

// XLSX(ZIP) 안의 한 부분을 문자열로 꺼낸다. 없으면 null. 저장(0)·deflate(8) 방식만 지원한다
async function zipPart(data, path) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  let end = -1
  for (let p = data.length - 22; p >= Math.max(0, data.length - 66000); p--) {
    if (u32(view, p) === 0x06054b50) { end = p; break }
  }
  if (end < 0) throw new ImportError('엑셀(.xlsx) 파일 구조를 읽을 수 없습니다. 엑셀에서 .xlsx로 다시 저장해 올려 주세요.')
  let pos = u32(view, end + 16)
  const total = u16(view, end + 10)
  const dec = new TextDecoder()
  for (let i = 0; i < total; i++) {
    if (u32(view, pos) !== 0x02014b50) throw new ImportError('엑셀(.xlsx) 파일이 손상되었습니다.')
    const method = u16(view, pos + 10)
    const size = u32(view, pos + 20)
    const nameLen = u16(view, pos + 28)
    const extraLen = u16(view, pos + 30)
    const commentLen = u16(view, pos + 32)
    const offset = u32(view, pos + 42)
    const name = dec.decode(data.subarray(pos + 46, pos + 46 + nameLen))
    if (name === path) {
      if (u32(view, offset) !== 0x04034b50) throw new ImportError('엑셀(.xlsx) 파일이 손상되었습니다.')
      const start = offset + 30 + u16(view, offset + 26) + u16(view, offset + 28)
      const blob = data.subarray(start, start + size)
      if (method === 0) return dec.decode(blob)
      if (method === 8) {
        try {
          const stream = new Blob([blob]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
          return dec.decode(await new Response(stream).arrayBuffer())
        } catch {
          throw new ImportError('이 브라우저에서는 엑셀 파일을 풀 수 없습니다. Chrome·Edge 최신 버전에서 다시 시도하세요.')
        }
      }
      throw new ImportError('지원하지 않는 엑셀 압축 방식입니다. 엑셀에서 .xlsx로 다시 저장해 올려 주세요.')
    }
    pos += 46 + nameLen + extraLen + commentLen
  }
  return null
}

const xml = (text) => new DOMParser().parseFromString(text ?? '', 'application/xml')
const colIndex = (ref) => { let i = 0; for (const ch of ref.match(/^[A-Z]+/)?.[0] ?? 'A') i = i * 26 + ch.charCodeAt(0) - 64; return i - 1 }

// 통합 문서의 모든 시트를 행으로 읽는다: [{ name, rows: [{ n(엑셀 행 번호), cells }] }]
async function readXlsx(buffer) {
  const bytes = new Uint8Array(buffer)
  const book = xml(await zipPart(bytes, 'xl/workbook.xml'))
  const rels = xml(await zipPart(bytes, 'xl/_rels/workbook.xml.rels'))
  const targets = new Map([...rels.getElementsByTagNameNS('*', 'Relationship')].map((r) => [r.getAttribute('Id'), r.getAttribute('Target')]))
  const shared = await zipPart(bytes, 'xl/sharedStrings.xml')
  const strings = shared ? [...xml(shared).getElementsByTagNameNS('*', 'si')].map((si) => [...si.getElementsByTagNameNS('*', 't')].map((t) => t.textContent ?? '').join('')) : []
  const sheets = []
  for (const s of book.getElementsByTagNameNS('*', 'sheet')) {
    const target = targets.get(s.getAttribute('r:id')) ?? ''
    const path = new URL(target, 'https://local/xl/workbook.xml').pathname.slice(1)
    const doc = xml(await zipPart(bytes, path))
    const rowEls = [...doc.getElementsByTagNameNS('*', 'row')]
    if (rowEls.length > MAX_ROWS + 10) throw new ImportError(`한 번에 ${MAX_ROWS.toLocaleString('ko-KR')}행까지 올릴 수 있습니다. 파일을 나눠 올려 주세요.`)
    const rows = []
    rowEls.forEach((r, i) => {
      const cells = []
      for (const c of r.getElementsByTagNameNS('*', 'c')) {
        const at = colIndex(c.getAttribute('r') ?? '')
        if (at < 0 || at > 80) continue
        const raw = c.getElementsByTagNameNS('*', 'v')[0]?.textContent ?? ''
        const kind = c.getAttribute('t')
        cells[at] = kind === 's' ? (strings[Number(raw)] ?? '') : kind === 'inlineStr' ? (c.getElementsByTagNameNS('*', 'is')[0]?.textContent ?? '') : raw
      }
      const line = Array.from(cells, (v) => v ?? '')
      if (line.some((v) => String(v).trim())) rows.push({ n: Number(r.getAttribute('r')) || i + 1, cells: line })
    })
    sheets.push({ name: s.getAttribute('name') ?? '', rows })
  }
  return sheets
}

// 파일을 시트 목록으로 읽는다. CSV는 시트 하나로 본다
export async function readSheets(file) {
  if (!file.size) throw new ImportError('빈 파일입니다.')
  if (file.size > MAX_BYTES) throw new ImportError('파일이 너무 큽니다 (10MB 이하).')
  const buffer = await file.arrayBuffer()
  if (/\.csv$/i.test(file.name)) return [{ name: '', rows: parseCsv(decodeCsv(buffer)) }]
  if (/\.xlsx$/i.test(file.name)) return readXlsx(buffer)
  throw new ImportError('.xlsx 또는 .csv 파일만 올릴 수 있습니다. 예전 형식(.xls)은 엑셀에서 .xlsx로 다시 저장해 주세요.')
}

/* ---------- 열 인식 ---------- */

// 열 이름 → 항목. 공백·괄호 안 설명·줄바꿈·하이픈·밑줄은 무시하고 같은 글자인지 본다(일부만 같으면 인식하지 않는다)
export const FIELDS = [
  ['name', '성명', ['성명', '이름', '참여자명', '참여자성명', '근로자성명', '대상자명']],
  ['resident_num', '주민등록번호', ['주민등록번호', '주민번호']],
  ['department', '부서', ['부서', '부서명', '사업부서', '참여부서', '근무부서', '배치부서', '소속부서', '소속', '소속과']],
  ['start_date', '참여 시작일', ['참여시작일', '시작일', '근무시작일', '현부서고용일', '배치일', '입사일', '채용일']],
  ['end_date', '참여 종료일', ['참여종료일', '종료일', '근무종료일', '마지막근무일', '계약종료일', '퇴사일']],
  ['contract_hours', '1일 계약시간', ['1일계약시간', '계약시간', '1일근로시간', '근로시간', '일일계약시간', '1일근무시간', '계약근무시간']],
  ['unit_wage', '시급', ['시급', '계약시급']],
  ['bank_account', '계좌번호', ['계좌번호', '계좌']],
  ['mobile', '휴대전화', ['휴대전화', '휴대폰', '핸드폰', '휴대전화번호']],
  ['phone', '전화번호', ['전화번호', '전화']],
  ['first_hire_date', '최초 채용일', ['최초채용일', '최초고용일']],
  ['year_end_tax_target', '연말정산 대상', ['연말정산대상여부', '연말정산대상']],
]
export const FIELD_LABEL = Object.fromEntries(FIELDS.map(([k, l]) => [k, l]))
const REQUIRED = ['name', 'resident_num', 'start_date', 'contract_hours', 'unit_wage']
const key = (v) => String(v ?? '').normalize('NFKC').replace(/\([^)]*\)/g, '').replace(/[\s\-_()·.]/g, '').toLowerCase()
const ALIAS = new Map(FIELDS.flatMap(([f, , names]) => names.map((n) => [key(n), f])))
const fieldOf = (cell) => ALIAS.get(key(cell)) ?? null

// 빈 양식(머리글만): 화면에서 CSV로 내려받는다
export const TEMPLATE_HEADER = ['성명', '주민등록번호', '부서', '참여 시작일', '참여 종료일', '1일 계약시간', '시급', '계좌번호', '휴대전화', '최초 채용일']

// 시트에서 머리글 행을 찾는다. 위 10행 중 인식한 열이 가장 많은 행이고, 바로 아랫행도 머리글(두 줄 머리글)이면 합친다
function findHeader(rows) {
  let best = null
  rows.slice(0, 10).forEach((r, i) => {
    const cols = {}
    r.cells.forEach((c, at) => { const f = fieldOf(c); if (f && !(f in cols)) cols[f] = { at, title: String(c).replace(/\s+/g, ' ').trim() } })
    const score = Object.keys(cols).length
    if (score >= 2 && (!best || score > best.score)) best = { i, cols, score }
  })
  if (!best) return null
  let last = best.i
  const next = rows[best.i + 1]
  if (next) {
    const more = {}
    next.cells.forEach((c, at) => { const f = fieldOf(c); if (f && !(f in best.cols) && !(f in more)) more[f] = { at, title: String(c).replace(/\s+/g, ' ').trim() } })
    if (Object.keys(more).length) { Object.assign(best.cols, more); last = best.i + 1 }
  }
  return { cols: best.cols, dataFrom: last + 1, score: Object.keys(best.cols).length }
}

// 여러 시트 중 참여자 명단으로 쓸 시트: 성명·주민번호를 모두 알아본 시트 중 인식한 열이 가장 많은 것
export function pickSheet(sheets) {
  let best = null
  for (const s of sheets) {
    const h = findHeader(s.rows)
    if (h && 'name' in h.cols && 'resident_num' in h.cols && (!best || h.score > best.header.score)) best = { sheet: s, header: h }
  }
  return best
}

/* ---------- 값 정리 ---------- */

const pad = (n) => String(n).padStart(2, '0')
const realDate = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null }
// 2026-02-02 · 2026.2.2 · 2026/02/02 · 20260202 · 엑셀 날짜 숫자(46055)를 YYYY-MM-DD로. 알아볼 수 없으면 null
export function toDate(v) {
  const s = String(v ?? '').trim().replace(/\.$/, '')
  let m = s.match(/^(\d{4})[-./]\s*(\d{1,2})[-./]\s*(\d{1,2})$/)
  if (m) return realDate(+m[1], +m[2], +m[3])
  m = s.match(/^(\d{4})(\d{2})(\d{2})$/)
  if (m) return realDate(+m[1], +m[2], +m[3])
  if (/^\d{5}(\.0+)?$/.test(s)) {
    const t = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 86400000)
    return t.getUTCFullYear() >= 1990 && t.getUTCFullYear() <= 2100 ? t.toISOString().slice(0, 10) : null
  }
  return null
}
const toNumber = (v) => { const s = String(v ?? '').replace(/[,\s원]/g, ''); return s === '' ? null : Number(s) }
const toBool = (v) => { const s = String(v ?? '').trim().toUpperCase(); return ['Y', '예', 'O', '대상', 'TRUE', '1'].includes(s) ? true : ['N', '아니오', 'X', '비대상', 'FALSE', '0'].includes(s) ? false : undefined }
const squash = (v) => String(v ?? '').replace(/\s+/g, '')
// 화면에 보일 때는 주민번호 뒷자리 첫 숫자까지만
export const maskRrn = (d) => (/^\d{13}$/.test(d) ? `${d.slice(0, 6)}-${d[6]}******` : d ? '(형식 오류)' : '-')
const SUMMARY = /^(계|합계|소계|총계|누계)$/

/*
 * 시트의 행을 등록 후보로 바꾼다.
 * depts: 이 사업의 부서 목록 [{ department_code, department_name }], project: 등록할 사업 코드,
 * fallbackDept: 부서 칸이 비었거나 이 사업에 없는 부서일 때 쓸 부서 코드(상단에서 고른 부서). useFallback이 거짓이면 없는 부서는 오류로 둔다.
 * 돌려주는 행: { n, name, rrn, dept, deptRaw, deptNote, body, errors[] }
 */
export function buildRows({ sheet, header, depts, project, fallbackDept, useFallback }) {
  const at = (r, f) => (f in header.cols ? String(r.cells[header.cols[f].at] ?? '').trim() : '')
  const byName = new Map(depts.map((d) => [squash(d.department_name), d.department_code]))
  const codes = new Set(depts.map((d) => d.department_code))
  const nameOfDept = new Map(depts.map((d) => [d.department_code, d.department_name]))
  const seen = new Map()
  const out = []
  let skipped = 0
  for (const r of sheet.rows.slice(header.dataFrom)) {
    const name = at(r, 'name')
    const rrnRaw = at(r, 'resident_num')
    // 합계 행(계·9명)·예시 행·빈 행은 건너뛴다
    if ((!name && !rrnRaw) || SUMMARY.test(squash(r.cells.find((c) => String(c).trim()))) || /^\d+명$/.test(squash(name)) || r.cells.some((c) => /^예시/.test(String(c).trim()))) { skipped++; continue }
    const errors = []
    const rrn = rrnRaw.replace(/[\s-]/g, '')
    if (!name) errors.push('성명이 없습니다')
    else if (name.length > 50) errors.push('성명은 50자 이하')
    if (!rrnRaw) errors.push('주민등록번호가 없습니다')
    else if (/\*/.test(rrnRaw)) errors.push('주민등록번호가 가려져 있습니다(13자리 전체 필요)')
    else if (!/^\d{13}$/.test(rrn)) errors.push('주민등록번호는 숫자 13자리')
    else if (seen.has(rrn)) errors.push(`파일 안 ${seen.get(rrn)}행과 같은 주민등록번호`)
    if (/^\d{13}$/.test(rrn) && !seen.has(rrn)) seen.set(rrn, r.n)

    // 부서: 이름(공백 무시) 또는 코드로 이 사업의 부서를 찾는다. 서버는 부서가 있는지 확인하지 않으므로 여기서 꼭 맞춘다
    const deptRaw = at(r, 'department')
    let dept = deptRaw ? (byName.get(squash(deptRaw)) ?? (codes.has(deptRaw) ? deptRaw : null)) : null
    let deptNote = null
    if (!dept) {
      if (deptRaw && !useFallback) errors.push(`이 사업에 없는 부서: ${deptRaw}`)
      else if (fallbackDept) { dept = fallbackDept; deptNote = deptRaw ? `${deptRaw} → ${nameOfDept.get(fallbackDept) ?? fallbackDept}` : null }
      else errors.push(deptRaw ? `이 사업에 없는 부서: ${deptRaw}` : '부서가 없습니다(상단에서 부서를 고르거나 부서 열을 채우세요)')
    }

    const start = toDate(at(r, 'start_date'))
    if (!at(r, 'start_date')) errors.push('참여 시작일이 없습니다')
    else if (!start) errors.push(`참여 시작일 형식 오류: ${at(r, 'start_date')}`)
    const endRaw = at(r, 'end_date')
    const end = endRaw ? toDate(endRaw) : null
    if (endRaw && !end) errors.push(`참여 종료일 형식 오류: ${endRaw}`)
    else if (start && end && end < start) errors.push('종료일이 시작일보다 빠릅니다')

    const hours = toNumber(at(r, 'contract_hours'))
    if (hours === null) errors.push('1일 계약시간이 없습니다')
    else if (!Number.isInteger(hours) || hours < 1 || hours > 8) errors.push(`1일 계약시간은 1~8 정수: ${at(r, 'contract_hours')}`)
    const wage = toNumber(at(r, 'unit_wage'))
    if (wage === null) errors.push('시급이 없습니다')
    else if (!Number.isFinite(wage) || wage < 0 || wage > 1000000 || !Number.isInteger(wage)) errors.push(`시급은 0 이상 정수(원): ${at(r, 'unit_wage')}`)

    const opt = {}
    const bank = at(r, 'bank_account').replace(/\s+/g, '')
    if (bank) { if (/^[0-9-]{1,50}$/.test(bank)) opt.bank_account = bank; else errors.push('계좌번호는 숫자와 -만') }
    for (const f of ['mobile', 'phone']) {
      const v = at(r, f).replace(/\s+/g, '')
      if (v) { if (/^[0-9-]{1,20}$/.test(v)) opt[f] = v; else errors.push(`${FIELD_LABEL[f]}는 숫자와 -만 20자 이내`) }
    }
    const hireRaw = at(r, 'first_hire_date')
    if (hireRaw) { const d = toDate(hireRaw); if (d) opt.first_hire_date = d; else errors.push(`최초 채용일 형식 오류: ${hireRaw}`) }
    const tax = toBool(at(r, 'year_end_tax_target'))
    if (tax !== undefined) opt.year_end_tax_target = tax

    const body = errors.length ? null : { name, resident_num: rrn, project_code: project, department_code: dept, start_date: start, ...(end ? { end_date: end } : {}), contract_hours: hours, unit_wage: wage, ...opt }
    out.push({ n: r.n, name, rrn, dept, deptRaw, deptNote, start, end, hours, wage, body, errors })
  }
  return { rows: out, skipped }
}

export const missingRequired = (header) => REQUIRED.filter((f) => !(f in header.cols))
