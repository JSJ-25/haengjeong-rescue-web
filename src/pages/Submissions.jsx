import { useEffect, useRef, useState } from 'react'
import { Loader2, Lock, PencilLine, Plus, Trash2, Upload } from 'lucide-react'
import { api, form } from '../api'
import { Link } from 'react-router-dom'
import { Alert, Badge, Card, ErrorBox, LABEL, Modal, PageHead, REASON, Rrn, Stat, Table, Tabs, composing, dt, fieldErrors, num, useApi, useApp, useDeptNames, deptField, projectField, useModal, won, useUrlState } from '../ui'
import { ADMIN, HEAD, STAFF, canApprove, canSubmit } from '../roles'

// 검증 오류의 항목 이름은 엑셀 머리글 그대로 온다. 화면의 다른 곳과 같은 말로 보여 준다.
const FIELD_NAME = { '청구 계': '청구 합계', '공제 계': '공제 합계', 계좌입금액: '실지급액' }
// 금액을 비교하는 오류(금액 계산·합계 행·시스템 계산 차액)는 값이 모두 금액이라 천 단위 쉼표를 붙인다.
// 다른 오류의 값(주민번호·날짜·계좌번호 등)은 받은 그대로 둔다.
const MONEY_ISSUES = new Set(['amount_mismatch', 'total_mismatch', 'payroll_diff'])
const issueVal = (r, v) => (v === null || v === undefined ? '-' : MONEY_ISSUES.has(r.issue_type) && /^-?\d+(\.\d+)?$/.test(String(v)) ? num(v) : v)

export default function Submissions() {
  const { scope, toast, user } = useApp()
  const depts = useDeptNames()
  const [modal, open] = useModal()
  const [sel, setOpen] = useUrlState('open') // 주소의 ?open=제출ID: 현황판에서 상세로 바로 들어온다
  const setSel = (id) => setOpen(id || '')
  const [entry, setEntry] = useState(null) // 웹 입력 창: { source }
  const list = useApi('/api/submissions', { project_code: scope.project_code, department_code: scope.department_code, work_month: scope.work_month })
  const edit = canSubmit(user.role)
  // 지금 고른 사업·부서·업무월의 제출본. 승인을 기다리는 중이면 고칠 수 없다(서버도 409로 막는다)
  const mine = scope.project_code && scope.department_code
    ? (list.data || []).find((r) => r.project_code === scope.project_code && r.department_code === scope.department_code && r.work_month === scope.work_month)
    : null
  const waiting = mine?.latest.status === 'submitted'

  const upload = () => open({
    title: '표준 양식 업로드',
    intro: '표준 양식의 열 구조 그대로 채워 올립니다. 업로드하면 임시저장되고, 내용을 확인한 뒤 제출합니다.',
    initial: { project_code: scope.project_code, department_code: scope.department_code, work_month: scope.work_month },
    fields: [
      projectField(depts, { required: true }),
      deptField(depts, scope.project_code, { required: true }),
      { name: 'work_month', label: '업무월', type: 'month', required: true },
      { name: 'file', label: '엑셀 파일', type: 'file', accept: '.xlsx,.xls', required: true, full: true },
    ],
    submitLabel: '업로드',
    onSubmit: async (v) => {
      const r = await api.post('/api/submissions/draft/upload', form(v))
      list.reload()
      setSel(r.submission_id)
      return `${r.version.version}차 임시저장 완료 · 반드시 수정할 오류 ${r.blocking_issues}건`
    },
  })

  return (
    <>
      <PageHead title={user.role === STAFF || user.role === HEAD ? '부서 자료 제출' : '부서 제출 포털'} desc="부서 담당자가 월별 인건비 자료를 제출하고 부서장이 승인·반려합니다.">
        <button className="btn" onClick={() => api.download('/api/submissions/template').catch((e) => toast(e.message, 'error'))}>표준 양식 받기</button>
        {edit && <button className="btn" onClick={() => setEntry({ source: mine, target: mine ? pick(mine) : pick(scope) })} disabled={waiting || list.loading} title={waiting ? '승인을 기다리는 중에는 고칠 수 없습니다' : undefined}><PencilLine size={16} />웹으로 입력</button>}
        {edit && <button className="btn primary" onClick={upload} disabled={waiting || list.loading} title={waiting ? '승인을 기다리는 중에는 고칠 수 없습니다' : undefined}><Upload size={16} />양식 업로드</button>}
      </PageHead>
      {user.role === STAFF ? (
        <Alert type="info">
          <b>우리 부서의 월별 근무 자료를 제출하는 화면입니다.</b> <b>웹으로 입력</b>하거나 <b>표준 양식</b> 엑셀을 채워 올리면 임시저장되고, 내용을 확인한 뒤 <b>제출</b>합니다.{'\n'}
          제출하면 부서장이 승인·반려합니다. 반려되면 사유를 확인하고 고쳐서 다시 제출하세요.
        </Alert>
      ) : user.role === HEAD ? (
        <Alert type="info">
          <Lock size={14} style={{ verticalAlign: '-2px' }} /> <b>부서장은 이 화면에서 제출 내용을 볼 수만 있습니다.</b> 자료 입력·업로드·제출은 부서 담당자가 합니다.{'\n'}
          승인·반려는 <Link to="/approvals">부서장 승인함</Link>에서 합니다.
        </Alert>
      ) : (
        // 엑셀을 올리는 곳이 두 군데라 어느 쪽을 써야 하는지 헷갈리지 않게 용도를 나눠 알린다
        <Alert type="info">
          <b>이 화면은 부서가 직접 제출할 때 씁니다.</b> 부서 담당자가 <b>표준 양식</b>을 받아 채워 올리고 제출하면, 부서장이 승인·반려합니다.{'\n'}
          부서가 표준 양식이 아닌 <b>자체 산출내역 엑셀</b>을 보내 왔다면, 인건비 담당자가 <Link to="/ingest">엑셀 취합</Link>에서 읽어 반영합니다. 같은 달·같은 부서 자료를 두 곳에 모두 올리면 중복 반영 오류가 날 수 있습니다.
        </Alert>
      )}
      {edit && waiting && <Alert type="warn">{scope.work_month} 제출본이 부서장 승인을 기다리고 있어 지금은 고칠 수 없습니다. 반려되면 고쳐서 다시 제출할 수 있습니다.</Alert>}
      <Card title="제출 접수 현황">
        <Table
          {...list}
          rows={list.data}
          onRow={(r) => setSel(r.id)}
          empty="접수된 제출이 없습니다."
          emptyHint={edit ? '웹으로 입력하거나 표준 양식을 받아 채운 뒤 업로드하세요.' : '부서 담당자가 제출하면 여기에 나옵니다.'}
          columns={[
            { key: 'department_code', label: '부서' },
            { key: 'work_month', label: '업무월' },
            { key: 'v', label: '최신 차수', render: (r) => `${r.latest.version}차` },
            { key: 's', label: '상태', render: (r) => <Badge v={r.latest.status} /> },
            { key: 'rows', label: '인원', num: true, render: (r) => num(r.rows) },
            { key: 'open_issues', label: '미해결 오류', num: true, render: (r) => (r.open_issues ? <Badge v="x"><span style={{ color: 'var(--danger)' }}>{r.open_issues}</span></Badge> : 0) },
            { key: 'at', label: '제출 시각', render: (r) => dt(r.latest.submitted_at) },
          ]}
        />
      </Card>
      {sel && <SubmissionDetail id={sel} mode={edit ? 'edit' : 'view'} onClose={() => setSel(null)} onChanged={list.reload}
        onEdit={(source) => { setSel(null); setEntry({ source, target: pick(source) }) }} />}
      {entry && <WebEntry source={entry.source} target={entry.target} onClose={() => setEntry(null)} onSaved={(r) => { list.reload(); setEntry(null); setSel(r.submission_id) }} />}
      {modal}
    </>
  )
}

// 웹 입력에서 받는 항목. 서버가 `260101`, `1,234,000원` 같은 입력도 표준 형식으로 바꾼다
// [키, 이름, 칸 너비(em), 종류] 종류: text·pii·date·count·money
const ENTRY = [
  ['name', '성명', 7, 'pii'], ['resident_num', '주민등록번호', 10, 'rrn'], ['start_date', '시작일', 7, 'date'], ['last_work_date', '마지막근무일', 7, 'date'],
  ['month_note', '적요', 8, 'note'], ['full_days', '전일근무', 4, 'count'], ['contract_hours', '근로시간', 4, 'count'], ['hourly_wage', '시급', 6, 'money'],
  ['claim_total', '청구 합계', 7, 'money'], ['deduction_total', '공제 합계', 7, 'money'], ['net_pay', '실지급액', 7, 'money'],
  ['bank_name', '은행', 5, 'text'], ['bank_account', '계좌번호', 9, 'account'], ['account_holder', '예금주', 5, 'pii'],
]
// 원문을 다시 불러오지 않는 칸, 개인정보 가림 대상 칸
const SECRET = ['resident_num', 'bank_account']
export const PII_KEYS = ['name', 'resident_num', 'bank_account', 'account_holder', 'phone', 'mobile']
const blank = () => Object.fromEntries(ENTRY.map(([k]) => [k, '']))
const pick = (x) => ({ project_code: x.project_code, department_code: x.department_code, work_month: x.work_month })
// 칸 하나를 화면에서 먼저 확인한다 (형식 변환은 서버가 하므로 확실히 틀린 값만 막는다)
const cellError = (kind, raw) => {
  const v = String(raw ?? '').trim()
  if (!v) return null
  if (kind === 'rrn') return /^\d{6}-?\d{7}$/.test(v.replace(/\s/g, '')) ? null : '숫자 13자리(000000-0000000)'
  if (kind === 'account') return /^[0-9-]{1,50}$/.test(v.replace(/\s/g, '')) ? null : '숫자와 -만'
  if (kind === 'count' || kind === 'money') {
    const n = Number(v.replace(/[,\s원]/g, ''))
    if (!Number.isFinite(n)) return '숫자만'
    if (n < 0) return '0 이상'
    if (kind === 'count' && n > 1000) return '너무 큰 값'
    if (kind === 'money' && n > 1e11) return '너무 큰 금액'
    return null
  }
  if (kind === 'date') return /^[\d.\-/ ]{4,10}$/.test(v) ? null : '날짜 (예: 2026-01-02, 260102)'
  if (kind === 'note') return v.length > 200 ? '200자 이하' : null
  return v.length > 50 ? '50자 이하' : null
}

// 우리 부서 월별 근무 자료를 웹에서 직접 입력해 임시저장한다. 반려·승인된 뒤에 저장하면 새 차수가 된다(재제출)
// 저장 범위(사업·부서·업무월)는 창을 연 순간 고정한다: 원본 차수를 고칠 때는 원본의 범위, 새로 입력할 때는 그때 고른 범위.
// 창이 열려 있는 동안에는 상단 조회 범위를 바꿀 수 없다.
function WebEntry({ source, target, onClose, onSaved }) {
  const { toast, setScopeLock } = useApp()
  const depts = useDeptNames()
  const [rows, setRows] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [errs, setErrs] = useState({}) // 'i.key' → 문구
  const running = useRef(false)
  const box = useRef(null)
  const sub = useApi(source ? `/api/submissions/${source.id}/versions/${source.latest.version}` : null)
  useEffect(() => { setScopeLock?.('웹 입력 창을 닫은 뒤에 범위를 바꿀 수 있습니다'); return () => setScopeLock?.(null) }, [setScopeLock])
  // 지난 차수 내용을 불러와 고칠 수 있게 한다. 주민번호·계좌번호는 화면에 원문이 오지 않아 다시 입력해야 한다
  useEffect(() => {
    if (rows) return
    if (!source) return setRows([blank()])
    if (sub.data) setRows(sub.data.rows.length ? sub.data.rows.map((r) => Object.fromEntries(ENTRY.map(([k]) => [k, SECRET.includes(k) ? '' : r[k] ?? '']))) : [blank()])
  }, [source, sub.data]) // eslint-disable-line react-hooks/exhaustive-deps
  const ready = target.project_code && target.department_code && target.work_month
  const set = (i, k, v) => {
    setRows((l) => l.map((r, n) => (n === i ? { ...r, [k]: v } : r)))
    if (errs[`${i}.${k}`]) setErrs((x) => ({ ...x, [`${i}.${k}`]: null }))
  }
  const focusCell = (key) => requestAnimationFrame(() => box.current?.querySelector(`[data-cell="${key}"]`)?.focus())
  const save = async () => {
    if (running.current) return
    const filled = rows.map((r, i) => [r, i]).filter(([r]) => Object.values(r).some((v) => String(v).trim()))
    const bad = {}
    filled.forEach(([r, i]) => ENTRY.forEach(([k, , , kind]) => { const m = cellError(kind, r[k]); if (m) bad[`${i}.${k}`] = m }))
    if (!filled.length) bad['0.name'] = '한 줄 이상 입력하세요'
    setErrs(bad)
    if (Object.keys(bad).length) { setError(null); return focusCell(Object.keys(bad)[0]) }
    running.current = true
    setBusy(true)
    setError(null)
    try {
      const body = filled.map(([r]) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, (SECRET.includes(k) ? String(v).replace(/\s/g, '') : String(v).trim()) || null])))
      const r = await api.put('/api/submissions/draft', { project_code: target.project_code, department_code: target.department_code, work_month: target.work_month, rows: body })
      toast(`${r.version.version}차 임시저장 완료 · 반드시 수정할 오류 ${r.blocking_issues}건`)
      onSaved(r)
    } catch (e) {
      // 422의 위치(rows.0.resident_num)를 화면의 행·칸으로 옮긴다. 보낸 줄 번호를 화면 줄 번호로 되돌린다
      const fe = {}
      for (const [loc, msg] of Object.entries(fieldErrors(e))) {
        const m = loc.match(/^rows\.(\d+)\.(\w+)$/)
        if (m && filled[+m[1]] && ENTRY.some(([k]) => k === m[2])) fe[`${filled[+m[1]][1]}.${m[2]}`] = msg
      }
      setErrs(fe)
      if (Object.keys(fe).length) focusCell(Object.keys(fe)[0])
      setError(Object.keys(fe).length ? new Error(`입력값을 확인하세요. 빨간 칸 ${Object.keys(fe).length}곳에 문제가 있습니다.`) : e)
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  const status = source?.latest.status
  const errList = Object.entries(errs).filter(([, m]) => m)
  return (
    <Modal wide title="웹으로 입력" sub={ready ? `${depts?.get(target.department_code) ?? target.department_code} · ${target.work_month} (이 범위로 저장합니다)` : undefined} onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>취소</button>
        <button className="btn primary" onClick={save} disabled={busy || !ready || !rows} aria-busy={busy || undefined}>{busy && <Loader2 size={15} className="spin" />}{busy ? '저장 중…' : '임시저장'}</button>
      </>}>
      {!ready && <Alert type="warn">상단에서 사업과 부서를 먼저 고른 뒤 다시 여세요.</Alert>}
      <Alert type="info">
        {status === 'rejected' || status === 'approved' ? `${source.latest.version}차 내용을 불러왔습니다. 저장하면 ${source.latest.version + 1}차 임시저장본이 만들어지고, 확인한 뒤 다시 제출합니다.` : '저장하면 임시저장본 내용 전체가 이 표로 바뀝니다. 확인한 뒤 제출합니다.'}
        {source && '\n주민등록번호·계좌번호는 보안상 원문을 불러오지 않습니다. 다시 입력하지 않으면 빈 값으로 저장되어 오류로 표시됩니다.'}
      </Alert>
      <ErrorBox error={error || sub.error} />
      {!rows ? <div className="skel" style={{ width: '60%' }} /> : (
        <div className="table-wrap entry" ref={box}>
          <table>
            <thead><tr><th>#</th>{ENTRY.map(([k, l]) => <th key={k}>{l}</th>)}<th /></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className="muted">{i + 1}</td>
                  {ENTRY.map(([k, l, w]) => {
                    const er = errs[`${i}.${k}`]
                    return (
                      <td key={k}>
                        <input className={`input sm${er ? ' invalid' : ''}`} style={{ width: `${w}em` }} value={r[k]} data-cell={`${i}.${k}`}
                          onChange={(e) => set(i, k, e.target.value)} aria-label={`${i + 1}행 ${l}`} aria-invalid={er ? true : undefined} title={er || undefined} autoComplete="off"
                          maxLength={k === 'month_note' ? 200 : 60} onKeyDown={(e) => { if (composing(e)) e.preventDefault() }} />
                      </td>
                    )
                  })}
                  <td><button type="button" className="icon-btn" style={{ width: 30, height: 30 }} onClick={() => { setErrs({}); setRows((l) => (l.length > 1 ? l.filter((_, n) => n !== i) : [blank()])) }} aria-label={`${i + 1}행 지우기`}><Trash2 size={15} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {errList.length > 0 && (
        <ul className="field-err" role="alert" style={{ margin: '10px 0 0', paddingLeft: 18 }}>
          {errList.slice(0, 8).map(([key, m]) => {
            const [i, k] = key.split('.')
            return <li key={key}><button type="button" className="link-btn" onClick={() => focusCell(key)}>{+i + 1}행 {ENTRY.find(([x]) => x === k)?.[1]}</button>: {m}</li>
          })}
          {errList.length > 8 && <li>외 {errList.length - 8}곳</li>}
        </ul>
      )}
      {rows && <button type="button" className="btn sm" style={{ marginTop: 12 }} onClick={() => setRows((l) => [...l, blank()])} disabled={rows.length >= 2000}><Plus size={14} />행 추가</button>}
    </Modal>
  )
}

const ROW_COLS = [
  { key: 'name', label: '성명', render: (r) => r.name },
  { key: 'resident_num_masked', label: '주민번호', render: (r) => <Rrn v={r.resident_num_masked} /> },
  { key: 'full_days', label: '만근일', num: true, render: (r) => (r.full_days === null || r.full_days === undefined || r.full_days === '' ? '-' : `${num(r.full_days)}일`) },
  { key: 'claim_total', label: '청구액', num: true, render: (r) => won(r.claim_total) },
  { key: 'deduction_total', label: '공제액', num: true, render: (r) => won(r.deduction_total) },
  { key: 'net_pay', label: '실지급액', num: true, render: (r) => won(r.net_pay) },
  { key: 'acc', label: '계좌', render: (r) => (r.has_bank_account ? '등록' : <Badge v="unmatched">없음</Badge>) },
]

export const ISSUE_COLS = [
  { key: 'title', label: '오류', render: (r) => <><Badge v={r.blocking ? 'rejected' : 'needs_review'}>{r.blocking ? '반드시 수정' : '확인 후 진행'}</Badge> {r.title}</> },
  { key: 'person_name', label: '대상자', render: (r) => (r.person_name || '-') },
  { key: 'field_label', label: '항목', render: (r) => FIELD_NAME[r.field_label] ?? r.field_label ?? '-' },
  // 입력값·맞는 값에는 주민번호·계좌가 올 수 있어 가림 대상. 값이 없으면 '-', 금액 오류의 숫자 값에는 천 단위 쉼표
  { key: 'actual_val', label: '입력값', render: (r) => issueVal(r, r.actual_val) },
  { key: 'expected_val', label: '맞는 값', render: (r) => issueVal(r, r.expected_val) },
  { key: 'src', label: '엑셀 위치', render: (r) => (r.source.row_index ? `${r.source.sheet_name || ''} ${r.source.row_index}행` : '-') },
  { key: 'res', label: '상태', render: (r) => (r.is_resolved ? <Badge v="completed">해결</Badge> : <Badge v="needs_review">미해결</Badge>) },
]

// mode: edit = 부서 담당자(입력·제출), view = 조회만, approve = 부서장 승인함(승인·반려)
export function SubmissionDetail({ id, onClose, onChanged, onEdit, mode = 'view' }) {
  const depts = useDeptNames()
  const { user } = useApp()
  const [modal, open] = useModal()
  const [tab, setTab] = useState('rows')
  const [ver, setVer] = useState(null)
  const [error, setError] = useState(null)
  const sub = useApi(`/api/submissions/${id}`)
  const versions = sub.data?.versions || []
  const v = ver ?? versions.at(-1)?.version
  const detail = useApi(v ? `/api/submissions/${id}/versions/${v}` : null)
  const docs = useApi(tab === 'sign' && detail.data ? `/api/signatures/versions/${detail.data.version.id}/documents` : null)
  const d = detail.data
  const latest = v === versions.at(-1)?.version
  const status = d?.version.status
  const edit = mode === 'edit' && canSubmit(user.role)
  // 부서장은 승인함에서만 승인·반려한다. 시스템 관리자는 시연 설정(ADMIN_ALL_ROLES)으로 제출 화면에서도 승인할 수 있다
  const approveOk = canApprove(user.role) && (mode === 'approve' || (mode === 'edit' && user.role === ADMIN))
  const refresh = () => { sub.reload(); detail.reload(); onChanged() }

  // 제출 같은 상태 전이는 진행 중 다시 누를 수 없게 잠그고, 끝나면(성공·실패 모두) 최신 상태를 다시 불러온다
  const [busy, setBusy] = useState(false)
  const running = useRef(false)
  const act = async (fn) => {
    if (running.current) return
    running.current = true
    setBusy(true)
    setError(null)
    try { await fn() } catch (e) { setError(e) } finally { running.current = false; setBusy(false); refresh() }
  }
  const get = (path) => api.download(path).catch((e) => setError(e))

  // 같은 부서·업무월이 이미 엑셀 취합으로 저장돼 있으면 제출 전에 확인을 받는다. 취합 목록을 볼 권한이 없으면(403) 확인 없이 제출한다
  const ingestWarning = async () => {
    const q = { project_code: sub.data.project_code, department_code: sub.data.department_code, work_month: sub.data.work_month }
    try {
      const list = await api.get('/api/ingest/files', q)
      if (!Array.isArray(list)) throw new Error('목록 아님')
      const n = list.filter((f) => f.project_code === q.project_code && f.department_code === q.department_code && f.work_month === q.work_month).length
      return n ? `이 부서의 ${q.work_month} 자료는 이미 엑셀 취합으로 저장되어 있습니다(파일 ${n}건). 그대로 제출하면 중복 반영될 수 있습니다.` : null
    } catch (e) {
      return e.status === 403 ? null : '엑셀 취합으로 이미 저장했는지 확인하지 못했습니다. 중복 반영이 될 수 있습니다.'
    }
  }
  const post = () => api.post(`/api/submissions/${id}/submit`)
  const submit = async () => {
    const warning = await ingestWarning()
    if (!warning) return post()
    open({ title: '제출 전 확인', danger: true, intro: warning, submitLabel: '그래도 제출', onSubmit: async () => { try { await post() } finally { refresh() } } })
  }

  const approve = () => open({
    title: '승인',
    intro: '승인하면 제출이 확정되고 이 버전은 잠깁니다.',
    fields: [{ name: 'official_doc_no', label: '공문 번호', maxLength: 50, hint: '승인 공문 번호를 적으면 승인 기록에 함께 남습니다. 비워 두어도 승인됩니다.' }],
    submitLabel: '승인',
    onSubmit: async (x) => { await api.post(`/api/submissions/${id}/approve`, { official_doc_no: x.official_doc_no || null }); refresh(); return '승인했습니다.' },
  })
  const reject = () => open({
    title: '반려', danger: true, fields: [{ ...REASON, hint: '부서 담당자에게 전달됩니다.' }], submitLabel: '반려',
    onSubmit: async (x) => { await api.post(`/api/submissions/${id}/reject`, x); refresh(); return '반려했습니다.' },
  })
  const attach = () => open({
    title: '공문 첨부', fields: [{ name: 'file', label: '파일 (pdf·hwp·hwpx·jpg·png)', type: 'file', required: true, accept: '.pdf,.hwp,.hwpx,.jpg,.jpeg,.png' }], submitLabel: '첨부',
    onSubmit: async (x) => { await api.post(`/api/submissions/${id}/official-docs`, form(x)); refresh() },
  })
  const claimScan = () => open({
    title: '서명 청구서 스캔 업로드',
    intro: '서명을 모두 받은 부서 청구서 스캔본과 문서 아래의 확인 코드를 입력합니다.',
    fields: [{ name: 'content_code', label: '확인 코드', required: true, maxLength: 64 }, { name: 'file', label: '스캔 파일', type: 'file', required: true, accept: '.pdf,.jpg,.jpeg,.png' }],
    submitLabel: '업로드',
    onSubmit: async (x) => { await api.post(`/api/signatures/versions/${d.version.id}/payment_claim/scan`, form(x)); docs.reload() },
  })

  return (
    <Modal wide title={sub.data ? `${depts?.get(sub.data.department_code) ?? sub.data.department_code} · ${sub.data.work_month} 제출` : '제출'} onClose={onClose}
      footer={d && latest && <>
        {edit && status === 'draft' && <button className="btn" onClick={attach}>공문 첨부</button>}
        {edit && (status === 'draft' || status === 'rejected' || status === 'approved') && onEdit && <button className="btn" disabled={busy} onClick={() => onEdit({ id, latest: d.version, project_code: sub.data.project_code, department_code: sub.data.department_code, work_month: sub.data.work_month })}><PencilLine size={15} />{status === 'draft' ? '웹으로 고치기' : status === 'rejected' ? '고쳐서 다시 제출' : '수정본 만들기'}</button>}
        {/* 버튼 이름은 "제출"로 두고, 제출할 수 없는 이유는 버튼 옆 문구로 알린다 */}
        {edit && status === 'draft' && d.blocking_issues > 0 && <span className="muted">반드시 수정할 오류를 먼저 해결하세요</span>}
        {edit && status === 'draft' && <button className="btn primary" disabled={d.blocking_issues > 0 || busy} aria-busy={busy || undefined}
          onClick={() => act(submit)}>{busy ? '제출 중…' : '제출'}</button>}
        {!edit && !approveOk && status === 'draft' && <span className="muted"><Lock size={13} style={{ verticalAlign: '-2px' }} /> 조회 전용 · 입력·제출은 부서 담당자가 합니다</span>}
        {status === 'submitted' && approveOk && <><button className="btn danger" onClick={reject}>반려</button><button className="btn primary" onClick={approve}>승인</button></>}
      </>}>
      <ErrorBox error={error || sub.error || detail.error} />
      <div className="filters" style={{ marginBottom: 16 }}>
        <select className="input sm" value={v || ''} onChange={(e) => setVer(Number(e.target.value))} aria-label="제출 차수">
          {versions.map((x) => <option key={x.version} value={x.version}>{x.version}차 · {LABEL[x.status]?.[0] ?? x.status}</option>)}
        </select>
        {d && <Badge v={status} />}
        {d?.version.locked && <Badge v="x">잠김</Badge>}
        {d?.approval?.reason && <span className="muted">반려 사유: {d.approval.reason}</span>}
        {d?.approval?.official_doc_no && <span className="muted">공문 번호: {d.approval.official_doc_no}</span>}
      </div>
      {d && (
        <>
          {d.blocking_issues > 0 && status === 'draft' && <div className="alert warn">반드시 수정할 오류 {d.blocking_issues}건이 남아 있어 제출할 수 없습니다. {edit ? '웹으로 고치거나 양식을 고쳐 다시 업로드하세요.' : '부서 담당자가 고친 뒤 제출합니다.'}</div>}
          {status === 'rejected' && edit && <div className="alert warn">반려된 제출입니다. 사유를 확인하고 ‘고쳐서 다시 제출’로 새 차수를 만들거나 양식을 다시 올린 뒤 제출하세요.</div>}
          <div className="grid grid-4" style={{ marginBottom: 16 }}>
            <Stat label="인원" value={num(d.totals.count)} unit="명" />
            <Stat label="청구 합계" value={num(d.totals.claim_total)} unit="원" />
            <Stat label="공제 합계" value={num(d.totals.deduction_total)} unit="원" />
            <Stat label="실지급 합계" value={num(d.totals.net_pay)} unit="원" />
          </div>
          <Tabs value={tab} onChange={setTab} tabs={[['rows', `참여자 ${d.rows.length}`], ['issues', `오류 ${d.issues.length}`], ['docs', `공문 ${d.official_docs.length}`], ['sign', '서명']]} />
          <div className="card">
            {tab === 'rows' && <Table rows={d.rows} columns={ROW_COLS} />}
            {tab === 'issues' && <Table rows={d.issues} columns={ISSUE_COLS} empty="오류가 없습니다." />}
            {tab === 'docs' && <Table rows={d.official_docs} empty="첨부한 공문이 없습니다." columns={[
              { key: 'original_filename', label: '파일' }, { key: 'created_at', label: '첨부 시각', render: (r) => dt(r.created_at) },
              { key: 'a', label: '', render: (r) => <button className="btn sm" onClick={() => get(`/api/submissions/${id}/official-docs/${r.id}`)}>받기</button> },
            ]} />}
            {tab === 'sign' && (
              <>
                <div className="card-head"><span className="muted">확인서·청구서 서명 상태</span>
                  <div className="actions">
                    <button className="btn sm" onClick={() => get(`/api/signatures/versions/${d.version.id}/payment_claim/pdf`)}>부서 청구서 PDF</button>
                    {edit && <button className="btn sm primary" onClick={claimScan}>서명본 업로드</button>}
                  </div>
                </div>
                <Table {...docs} rows={docs.data} columns={[
                  { key: 'name', label: '성명', render: (r) => r.name },
                  { key: 'doc_type', label: '문서', render: (r) => (r.doc_type === 'payment_claim' ? '청구서' : '근무확인서') },
                  { key: 'status', label: '상태', render: (r) => <Badge v={r.status} /> },
                  { key: 'doc_version', label: '문서 차수' },
                  // 기준 명단에서 찾지 못한 사람(unmatched)은 서버가 문서를 만들 수 없어 PDF 버튼을 끈다
                  { key: 'a', label: '', render: (r) => <button className="btn sm" disabled={r.status === 'unmatched'} title={r.status === 'unmatched' ? '기준 명단에 없는 사람이라 문서를 만들 수 없습니다.' : undefined} onClick={() => get(`/api/signatures/versions/${d.version.id}/rows/${r.row_id}/${r.doc_type}/pdf`)}>PDF</button> },
                ]} />
              </>
            )}
          </div>
        </>
      )}
      {modal}
    </Modal>
  )
}
