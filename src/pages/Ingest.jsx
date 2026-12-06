import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, form } from '../api'
import { Check, CheckCircle2, Eye, Loader2, Upload } from 'lucide-react'
import { Alert, Badge, Card, Dept, Dropzone, LABEL, PageHead, REASON, RowActions, Stat, Table, dt, errText, num, useApi, useApp, useDeptNames, projName, useModal, checkField } from '../ui'
import { ISSUE_COLS } from './Submissions'
import { canOpen } from '../roles'

const SCAN_STEPS = ['시트 구조를 읽는 중', '머리글 행을 찾는 중', '참여자 행과 합계 행을 구분하는 중', '금액·주민번호 형식을 검증하는 중', '전월 자료와 대조하는 중']

// 서버가 응답할 때까지 진행 단계를 순서대로 보여준다 (실제 진행률이 아니라 대기 표시).
function Scanning({ commit }) {
  const [i, setI] = useState(0)
  useEffect(() => { const t = setInterval(() => setI((x) => Math.min(x + 1, SCAN_STEPS.length - 1)), 700); return () => clearInterval(t) }, [])
  return (
    <section className="card scan" style={{ marginTop: 16 }} aria-live="polite">
      <div className="scan-orb" />
      <b>{commit ? '검증한 자료를 저장하고 있습니다' : '엑셀을 분석하고 있습니다'}</b>
      <small key={i} style={{ animation: 'fadeUp .3s' }}>{commit ? '행·검증 결과를 저장하는 중' : `${SCAN_STEPS[i]}…`}</small>
      <div className="scan-bar"><i style={{ width: `${((i + 1) / SCAN_STEPS.length) * 92}%` }} /></div>
    </section>
  )
}

// 같은 부서·업무월을 부서 제출 포털과 엑셀 취합 양쪽에 올리면 중복 반영된다. 포털에서 제출·승인된 범위는 화면에서 막는다
const DONE = ['submitted', 'approved']
const UNVERIFIED = '제출 상태를 확인할 수 없어 반영하지 않았습니다.'
// 목록이 아니거나 모르는 상태면 '제출 없음'으로 보지 않는다
function judge(list, q) {
  if (!Array.isArray(list)) return { kind: 'unknown' }
  const mine = list.filter((s) => s.project_code === q.project_code && s.department_code === q.department_code && s.work_month === q.work_month)
  const done = mine.find((s) => DONE.includes(s.latest?.status))
  if (done) return { kind: 'blocked', s: done }
  if (mine.some((s) => !['draft', 'rejected'].includes(s.latest?.status))) return { kind: 'unknown' }
  return mine.length ? { kind: 'warn', s: mine[0] } : { kind: 'none' }
}
const statusText = (s) => `${LABEL[s.latest.status]?.[0] ?? s.latest.status}, ${s.latest.version}차`
const blockedText = (s) => `이 부서는 ${s.work_month} 자료를 부서 제출 포털로 제출했습니다(${statusText(s)}). 중복 반영을 막기 위해 엑셀 취합을 사용할 수 없습니다. 내용을 바꾸려면 부서장이 반려한 뒤 포털에서 다시 제출하세요.`

export default function Ingest() {
  const { scope, toast, user } = useApp()
  // 제출 포털이 없는 역할(인건비 담당)은 포털 대신 제출 현황판으로 안내한다
  const hasPortal = canOpen(user.role, '/submissions')
  const detail = (s) => (hasPortal ? <Link to={`/submissions?open=${s.id}`}>제출 상세 보기</Link> : <Link to="/board">제출 현황판 보기</Link>)
  const depts = useDeptNames()
  const opts = (depts?.list || []).filter((d) => d.project_code === scope.project_code)
  const [modal, open] = useModal()
  const [v, setV] = useState({})
  const [got, setGot] = useState(null) // { key, file, r }
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null) // { key, file, text, retry }
  const files = useApi('/api/ingest/files', { project_code: scope.project_code, department_code: scope.department_code, work_month: scope.work_month })

  // 범위나 파일을 바꾸면 이전 미리보기는 버린다 (미리본 범위와 다른 범위로 저장되지 않게)
  const dep = v.department_code ?? scope.department_code
  const key = [scope.project_code, dep, scope.work_month].join('|')
  const target = scope.project_code && dep ? { project_code: scope.project_code, department_code: dep, work_month: scope.work_month } : null
  const portal = useApi(target ? '/api/submissions' : null, target)
  const month = useApi(scope.project_code ? '/api/submissions' : null, { project_code: scope.project_code, work_month: scope.work_month })
  const sent = new Set((Array.isArray(month.data) ? month.data : []).filter((s) => s.work_month === scope.work_month && DONE.includes(s.latest?.status)).map((s) => `${s.project_code}|${s.department_code}`))
  const verdict = !target ? { kind: 'none' } : portal.loading ? { kind: 'checking' } : portal.error ? { kind: 'unknown', error: portal.error } : judge(portal.data, target)
  const locked = ['checking', 'unknown', 'blocked'].includes(verdict.kind)
  const now = useRef({})
  useLayoutEffect(() => { now.current = { key, file: v.file } })
  const error = failure && failure.key === key && failure.file === v.file ? failure : null
  const result = got && got.key === key && got.file === v.file ? got.r : null
  const setResult = (r) => setGot(r ? { key, file: v.file, r } : null)
  const running = useRef(false)
  const send = async (kind) => {
    if (running.current || locked || !target) return
    const fail = (text, retry) => setFailure({ key, file: v.file, text, retry })
    const bad = checkField({ type: 'file', label: '엑셀 파일', required: true, accept: '.xlsx,.xls' }, v.file)
    if (bad) return fail(bad)
    running.current = true
    setBusy(true)
    setFailure(null)
    try {
      if (kind === 'commit') {
        // 미리보기 뒤에 부서가 포털로 제출했을 수 있으므로 저장 직전에 다시 확인한다
        const check = judge(await api.get('/api/submissions', target).catch(() => null), target)
        if (now.current.key !== key || now.current.file !== v.file) return
        if (check.kind === 'unknown') return fail(UNVERIFIED, true)
        if (check.kind === 'blocked') {
          setResult(null)
          portal.reload()
          month.reload()
          return toast('그 사이 부서가 포털로 제출해 저장하지 않았습니다.', 'error')
        }
      }
      const r = await api.post(`/api/ingest/${kind}`, form({ ...target, file: v.file }))
      setResult(r)
      if (kind === 'commit') {
        toast(r.duplicate ? '이미 저장된 파일입니다.' : '저장했습니다.')
        files.reload()
      }
    } catch (e) { fail(errText(e)) } finally { running.current = false; setBusy(false) }
  }

  const cancel = (f) => open({
    title: `${f.filename} 저장 취소`, danger: true,
    intro: '이 파일로 저장한 행·검증 오류·원본을 지웁니다. 나중에 다시 저장할 수 있습니다.',
    fields: [REASON], submitLabel: '저장 취소',
    onSubmit: async (x) => { await api.post(`/api/ingest/files/${f.source_file_id}/cancel`, x); files.reload() },
  })

  const ready = target && v.file && !locked
  const step = result?.applied ? 3 : result ? 2 : 1
  const blocking = result?.issues.some((i) => i.blocking)
  const STEPS = ['파일 선택', '미리보기 확인', '저장 완료']
  return (
    <>
      <PageHead tag="FN-02" title="엑셀 취합" desc="부서별 산출내역 엑셀을 표준 형식으로 읽어 미리보고, 확인한 뒤 저장합니다." />
      {/* 엑셀을 올리는 곳이 두 군데라 어느 쪽을 써야 하는지 헷갈리지 않게 용도를 나눠 알린다 */}
      <Alert type="info">
        <b>이 화면은 인건비 담당자가 부서의 자체 엑셀을 대신 저장할 때 씁니다.</b> 부서가 표준 양식이 아닌 산출내역 엑셀을 보내 온 경우, 여기서 읽어 미리보고 저장합니다.{'\n'}
        부서가 표준 양식으로 직접 제출·승인까지 하는 경우는 {hasPortal ? <Link to="/submissions">부서 제출 포털</Link> : '부서 제출 포털'}을 씁니다. 같은 달·같은 부서 자료를 두 곳에 모두 올리면 중복 반영 오류가 날 수 있습니다.
      </Alert>
      <Card pad>
        <div className="stepper">
          {STEPS.map((t, i) => (
            <div key={t} className={`step${step === i + 1 ? ' on' : ''}${step > i + 1 || (i === 2 && step === 3) ? ' done' : ''}`}>
              <span className="no">{step > i + 1 || (i === 2 && step === 3) ? <Check size={14} /> : i + 1}</span>{t}
            </div>
          ))}
        </div>
        {!scope.project_code && <Alert type="warn">상단에서 사업을 먼저 선택하세요.</Alert>}
        {verdict.kind === 'blocked' && <Alert type="error"><b>{blockedText(verdict.s)}</b> {detail(verdict.s)}</Alert>}
        {verdict.kind === 'warn' && <Alert type="warn">이 부서는 {scope.work_month} 자료가 부서 제출 포털에서 {verdict.s.latest.status === 'draft' ? '작성 중' : '반려'} 상태입니다({statusText(verdict.s)}). 두 곳에 모두 올리면 중복 반영될 수 있으니 확인하세요. {detail(verdict.s)}</Alert>}
        {verdict.kind === 'checking' && <Alert type="info">부서 제출 상태를 확인하는 중입니다.</Alert>}
        {verdict.kind === 'unknown' && <Alert type="error">{UNVERIFIED}{verdict.error ? ` ${errText(verdict.error)}` : ''} <button type="button" className="btn sm" onClick={portal.reload}>다시 시도</button></Alert>}
        <div className="form cols" style={{ gridTemplateColumns: '220px 1fr', alignItems: 'start' }}>
          <label className="field"><span>부서<em>*</em></span>
            {opts.length
              ? <select className="input" value={dep} onChange={(e) => setV({ ...v, department_code: e.target.value })}>
                  <option value="">선택하세요</option>
                  {opts.map((d) => <option key={d.department_code} value={d.department_code}>{d.department_name}{sent.has(`${d.project_code}|${d.department_code}`) ? ' · 포털 제출 완료' : ''}</option>)}
                </select>
              : <input className="input" value={dep} onChange={(e) => setV({ ...v, department_code: e.target.value })} />}
            <small>사업 {scope.project_code ? projName(depts, scope.project_code) : '-'} · 업무월 {scope.work_month}</small>
            {sent.has(`${scope.project_code}|${dep}`) && <span><Badge v="x" tone="blue">포털 제출 완료</Badge></span>}</label>
          <div className={`field${locked ? ' locked' : ''}`} inert={locked}><span>엑셀 파일<em>*</em></span><Dropzone accept=".xlsx,.xls" value={v.file} onChange={(f) => { setV({ ...v, file: f }); setGot(null) }} /></div>
        </div>
        <div className="actions" style={{ marginTop: 16, justifyContent: 'flex-end' }}>
          <button className="btn" disabled={!ready || busy} onClick={() => send('preview')}>{busy && step === 1 ? <Loader2 size={15} className="spin" /> : <Eye size={15} />}미리보기</button>
          <button className="btn primary" disabled={!result || result.applied || busy || locked} onClick={() => send('commit')}>{busy && step === 2 ? <Loader2 size={15} className="spin" /> : <Upload size={15} />}저장</button>
        </div>
      </Card>
      {error && <Alert type="error" style={{ marginTop: 16 }}>{error.text}{error.retry && <> <button type="button" className="btn sm" onClick={() => send('commit')}>다시 시도</button></>}</Alert>}
      {busy && <Scanning commit={!!result} />}
      {result && !busy && (
        <>
          {result.applied
            ? <Alert type="success" style={{ marginTop: 16 }}>저장했습니다. 아래 저장된 파일 목록에서 확인하거나 취소할 수 있습니다.</Alert>
            : blocking && <Alert type="warn" style={{ marginTop: 16 }}>저장을 막는 오류가 있습니다. 원본 엑셀을 고친 뒤 다시 미리보기 하세요.</Alert>}
          <div className="grid grid-4" style={{ marginTop: 16 }}>
            <Stat icon={result.applied ? CheckCircle2 : Eye} tone={result.applied ? 'green' : 'blue'} label="읽은 인원" value={num(result.totals.count)} unit="명" hint={result.applied ? '저장됨' : '아직 저장하지 않음'} />
            <Stat label="청구 합계" value={num(result.totals.claim_total)} unit="원" />
            <Stat label="실지급 합계" value={num(result.totals.net_pay)} unit="원" />
            <Stat label="오류" value={result.issues.length} unit="건" attn={blocking} hint={blocking ? '반드시 수정할 오류 포함' : '반드시 수정할 오류 없음'} />
          </div>
          <div className="grid grid-2" style={{ marginTop: 16 }}>
            <Card title="시트 읽기 결과" count={result.sheets.length}>
              <Table rows={result.sheets} search={false} columns={[
                { key: 'name', label: '시트', render: (r) => <b>{r.name}</b> }, { key: 'header_row', label: '제목 줄', num: true },
                { key: 'rows', label: '참여자 줄', num: true }, { key: 'total_row', label: '합계 줄', num: true }, { key: 'skipped_rows', label: '읽지 않은 줄', num: true },
              ]} />
            </Card>
            <Card title="오류" count={result.issues.length}><Table rows={result.issues} columns={ISSUE_COLS} empty="오류가 없습니다." emptyIcon={CheckCircle2} /></Card>
          </div>
        </>
      )}
      <Card title="저장된 파일" count={files.data?.length}>
        <Table {...files} rows={files.data} empty="저장된 파일이 없습니다." columns={[
          { key: 'filename', label: '파일', render: (r) => <b>{r.filename}</b> }, { key: 'department_code', label: '부서', render: (r) => <><Dept code={r.department_code} />{sent.has(`${r.project_code}|${r.department_code}`) && <> <Badge v="x" tone="blue">포털 제출 완료</Badge></>}</> },
          { key: 'rows', label: '행', num: true }, { key: 'open_issues', label: '미해결 오류', num: true },
          { key: 'created_at', label: '저장 시각', render: (r) => dt(r.created_at) },
          { key: 'a', label: '', render: (r) => <RowActions><button className="btn sm danger" onClick={() => cancel(r)}>저장 취소</button></RowActions> },
        ]} />
      </Card>
      {modal}
    </>
  )
}
