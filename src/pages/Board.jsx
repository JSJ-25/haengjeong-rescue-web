import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { AlertOctagon, AlertTriangle, ArrowRight, CalendarCheck, CheckCircle2, CircleAlert, CircleCheck, CircleDashed, Clock3, FileCheck2, Info, ListChecks, PencilLine, Search, Send, Wallet, XCircle } from 'lucide-react'
import { Alert, Badge, Card, Empty, ErrorBox, Modal, PageHead, Stat, dt, num, today, useApi, useApp, useDeptNames, useUrlState } from '../ui'
import { canEdit, canOpen } from '../roles'

// 제출 현황판 (인건비 담당자·시스템 관리자·조회자). 현황 대시보드와 같은 모양(마감 진행 패널·숫자 카드·브리핑)을 그대로 쓴다.
// 부서 목록에 있는데 제출이 없으면 '미제출'로 본다. 제출 대상 부서 확정·독촉은 마감·독촉 화면에서 한다
// 상태: [이름, 배지 색, 아이콘, 아이콘 색, 활동 점 색]
const STATE = {
  none: ['미제출', 'yellow', CircleDashed, 'yellow', '#e9a91b'],
  draft: ['작성 중', '', PencilLine, 'gray', '#8a96a8'],
  submitted: ['승인 대기', 'blue', Clock3, 'blue', '#256ef4'],
  approved: ['승인 완료', 'green', CheckCircle2, 'green', '#2aa148'],
  rejected: ['반려', 'red', XCircle, 'gray', '#de3412'],
}
const FILTERS = ['none', 'draft', 'submitted', 'approved', 'rejected']
const ORDER = ['rejected', 'none', 'submitted', 'draft', 'approved'] // 조치가 필요한 부서가 앞에 온다
const DATES = [['request_date', '자료 요청', Send], ['due_date', '제출 마감', FileCheck2], ['final_reminder_date', '최종 독촉', CircleAlert], ['payment_date', '급여 지급', Wallet]]
const dayDiff = (d) => Math.round((new Date(d) - new Date(today())) / 86400000)
const dday = (n) => (!Number.isFinite(n) ? '-' : n > 0 ? `D-${n}` : n === 0 ? 'D-day' : `${-n}일 지남`)
const shortDay = (d) => {
  const x = new Date(`${d}T00:00:00`)
  return Number.isNaN(x.getTime()) ? '-' : `${x.getMonth() + 1}/${x.getDate()} (${'일월화수목금토'[x.getDay()]})`
}
const monthName = (m) => m.replace(/^(\d{4})-(\d{2})$/, (_, y, mo) => `${y}년 ${Number(mo)}월`)
const names3 = (list) => `${list.slice(0, 3).map((r) => r.name).join(', ')}${list.length > 3 ? ` 외 ${list.length - 3}곳` : ''}`

// 일정마다 제출 대상 부서 확정본을 불러온다. 일정이 바뀌지 않으면 다시 부르지 않고, 늦게 온 응답은 버린다
function useTargets(schedules) {
  const ids = schedules.map((s) => s.id).join(',')
  const [state, setState] = useState({ ids: null, map: {} })
  useEffect(() => {
    if (!ids) return
    let alive = true
    Promise.allSettled(schedules.map((s) => api.get(`/api/deadlines/${s.id}/submission-targets`))).then((res) => {
      if (!alive) return
      setState({ ids, map: Object.fromEntries(schedules.map((s, i) => [s.project_code, res[i].status === 'fulfilled' ? res[i].value : null])) })
    })
    return () => { alive = false }
  }, [ids]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!ids) return { map: {}, loading: false }
  return { map: state.ids === ids ? state.map : {}, loading: state.ids !== ids }
}

// 제출 일정 4단계를 대시보드의 단계 표시로. 날짜 기준이며, 제출 마감이 지났는데 승인 전 제출이 남아 있으면 '막힘'으로 보인다
function Steps({ schedule, unfinished }) {
  const days = DATES.map(([k]) => dayDiff(schedule[k]))
  const next = days.findIndex((n) => n >= 0)
  return (
    <ol className="close-steps four">
      {DATES.map(([k, label, Icon], i) => {
        const past = days[i] < 0
        const late = k === 'due_date' && past && unfinished > 0
        const I = late ? CircleAlert : past ? CalendarCheck : Icon
        const [badge, tone] = late ? ['마감 지남', 'red'] : past ? ['지남', 'gray'] : i === next ? ['다음', 'blue'] : []
        return (
          <li key={k} className={`close-step ${late ? 'blocked' : past ? 'active past' : i === next ? 'active now' : 'todo'}`} style={{ '--agent': '#8fbaff' }} aria-current={i === next ? 'step' : undefined}>
            <div className="close-node">
              <span className="close-no"><I size={17} aria-hidden="true" /></span>
              <span className="close-text">
                <span className="close-label">{i + 1}. {label}{badge && <span className={`badge ${tone}`}>{badge}</span>}</span>
                <span className="close-metric">{shortDay(schedule[k])} · {dday(days[i])}</span>
                {late && <span className="close-why">미제출·작성 중·반려 {unfinished}곳</span>}
              </span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

// 확인할 항목: 대시보드 브리핑 카드 모양. 불러온 수치에서 그대로 뽑는다
function Checks({ lines }) {
  const ICON = { red: [AlertOctagon, 'var(--danger)'], yellow: [AlertTriangle, 'var(--warning)'], green: [CircleCheck, 'var(--success)'], blue: [Info, 'var(--primary)'] }
  return (
    <section className="card ai-card">
      <div className="card-head"><h2><ListChecks size={17} aria-hidden="true" /><span className="ai-title">확인할 항목</span></h2></div>
      <div className="card-body ai-lines">
        {lines.map((l) => {
          const [I, color] = ICON[l.tone]
          return (
            <div key={l.key} className="ai-line">
              <I size={17} color={color} aria-hidden="true" />
              <div className="ai-body"><span>{l.text}{l.to && <> <Link to={l.to}>{l.cta} →</Link></>}</span></div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

// 대시보드의 활동 목록 모양: 점 색은 상태
function Feed({ items }) {
  return (
    <ol>
      {items.map((x) => (
        <li key={x.id} style={{ '--agent': STATE[x.state][4] }}><i /><span><b>{STATE[x.state][0]}</b>{x.text}</span><time>{x.time}</time></li>
      ))}
    </ol>
  )
}

// 부서 카드의 진행 표시: 미제출(빈 칸) → 작성 → 제출 → 승인. 반려는 셋째 칸이 빨간 '반려'
const REACHED = { none: 0, draft: 1, submitted: 2, approved: 3, rejected: 3 }

function DeptCard({ row, showProject, dense, onOpen }) {
  const Icon = STATE[row.state][2]
  const bad = row.issues > 0
  return (
    <li>
      <button type="button" className={`card dept-card st-${row.state}`} onClick={onOpen} aria-haspopup="dialog">
        <span className="dept-top">
          <span className="dept-name"><b>{row.name}</b>{showProject && <small>{row.project}</small>}</span>
          <span className="badge plain dept-pill"><Icon size={13} aria-hidden="true" />{row.label}</span>
        </span>
        <span className="dept-nums">
          <span><small>인원</small><b>{row.sub ? num(row.people) : '-'}{row.sub && <i>명</i>}</b></span>
          <span className={bad ? 'bad' : ''}><small>{bad && <AlertTriangle size={13} aria-hidden="true" />}미해결 오류</small><b>{row.sub ? num(row.issues) : '-'}{row.sub && <i>건</i>}</b></span>
        </span>
        <span className="dept-steps">
          {['작성', '제출', row.state === 'rejected' ? '반려' : '승인'].map((label, i) => <span key={label} className={i < REACHED[row.state] ? 'on' : ''}>{label}</span>)}
        </span>
        {!dense && <span className="dept-when">{!row.sub ? '접수된 제출이 없습니다' : `${row.v}차 · ${row.at ? `${dt(row.at)} 제출` : '아직 제출 전'}`}</span>}
      </button>
    </li>
  )
}

// 부서별 제출 현황: 카드 묶음. 순서는 조치 필요 순(rows 정렬 그대로), 상태 필터는 위 숫자 카드가 정한다
function DeptGrid({ rows, filter, onClearFilter, showProject, onOpen }) {
  const [q, setQ] = useState('')
  const [dense, setDense] = useState(false)
  const needle = q.trim().toLowerCase()
  const view = needle ? rows.filter((r) => `${r.name} ${showProject ? r.project : ''}`.toLowerCase().includes(needle)) : rows
  return (
    <Card title="부서별 제출 현황" count={view.length} style={{ marginTop: 16 }} actions={<>
      {STATE[filter] && <><span className="muted">{STATE[filter][0]}만 표시</span><button type="button" className="btn sm ghost" onClick={onClearFilter}>전체 보기</button></>}
      <div className="search"><Search size={15} aria-hidden="true" /><input className="input sm" type="search" placeholder="부서 이름 검색" aria-label="부서 이름 검색" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <button type="button" className="btn sm" aria-pressed={dense} onClick={() => setDense(!dense)}>조밀하게</button>
    </>}>
      {view.length ? (
        <ul className={`dept-grid${dense ? ' dense' : ''}`}>
          {view.map((r) => <DeptCard key={r.id} row={r} showProject={showProject} dense={dense} onOpen={() => onOpen(r.id)} />)}
        </ul>
      ) : <Empty title={needle ? '검색 결과가 없습니다.' : STATE[filter] ? '해당 상태의 부서가 없습니다.' : '이 범위에 부서가 없습니다.'} />}
    </Card>
  )
}

function DeptDrawer({ row, month, edit, onClose }) {
  const { user } = useApp()
  // 제출 포털이 없는 역할(인건비 담당)은 이 창에서 내용을 보고, 상세 화면으로 가는 버튼은 두지 않는다
  const portal = canOpen(user.role, '/submissions')
  const detail = useApi(row.sub ? `/api/submissions/${row.sub.id}` : null)
  const versions = [...(detail.data?.versions || [])].sort((a, b) => b.version - a.version)
  return (
    <Modal wide title={row.name} sub={`${row.project} · ${month}`} onClose={onClose} footer={<>
      <button type="button" className="btn" onClick={onClose}>닫기</button>
      {row.sub ? portal && <Link className="btn primary" to={`/submissions?open=${row.sub.id}`}>제출 상세 보기<ArrowRight size={15} /></Link>
        : edit && <Link className="btn primary" to="/deadlines">마감·독촉으로<ArrowRight size={15} /></Link>}
    </>}>
      <div className="board-drawer">
        <Badge v="x" tone={STATE[row.state][1]}>{row.label}</Badge>
        {!row.sub ? <p className="muted" style={{ marginTop: 12 }}>{month} 업무월에 접수된 제출이 없습니다.</p> : (
          <>
            <dl className="dl" style={{ margin: '16px 0 20px' }}>
              <dt>최신 차수</dt><dd>{row.v}차</dd>
              <dt>제출 시각</dt><dd>{dt(row.at)}</dd>
              <dt>인원</dt><dd>{num(row.people)}명</dd>
              <dt>미해결 오류</dt><dd style={row.issues ? { color: 'var(--danger)' } : undefined}>{num(row.issues)}건</dd>
            </dl>
            <Card title="제출 이력" count={detail.data ? versions.length : null}>
              <ErrorBox error={detail.error} />
              {detail.loading && <div className="card-body"><div className="skel" style={{ width: '60%' }} /></div>}
              <div className="agent-log">
                <Feed items={versions.map((v) => ({ id: v.id, state: STATE[v.status] ? v.status : 'draft', text: `${v.version}차${v.locked ? ' · 잠금' : ''}`, time: v.submitted_at ? `${dt(v.submitted_at)} 제출` : `${dt(v.created_at)} 작성` }))} />
              </div>
            </Card>
          </>
        )}
      </div>
    </Modal>
  )
}

export default function Board() {
  const { scope, user } = useApp()
  const edit = canEdit(user.role)
  const names = useDeptNames()
  const [filter, setFilter] = useUrlState('state')
  const [openId, setOpenId] = useState(null)
  const close = useCallback(() => setOpenId(null), [])
  const q = { project_code: scope.project_code, department_code: scope.department_code, work_month: scope.work_month }
  const subs = useApi('/api/submissions', q)
  const bank = useApi('/api/changes', { ...q, field: 'bank_account', confirmed: false })
  const depts = useApi('/api/departments')
  const sched = useApi('/api/deadlines', { project_code: scope.project_code || undefined, work_month: scope.work_month })
  const schedules = Array.isArray(sched.data) ? sched.data.filter((x) => x.work_month === scope.work_month) : []
  const targets = useTargets(schedules)

  // 승인 완료율의 분모: 사업마다 확정된 제출 대상 부서. 확정 전인 사업은 활성 부서 전체를 쓰고 그 사실을 화면에 적는다
  const byKey = new Map((subs.data || []).map((s) => [`${s.project_code}|${s.department_code}`, s]))
  const active = (depts.data || []).filter((d) => d.is_active !== false && (!scope.project_code || d.project_code === scope.project_code) && (!scope.department_code || d.department_code === scope.department_code))
  const projects = [...new Set([...active.map((d) => d.project_code), ...(subs.data || []).map((s) => s.project_code), ...schedules.map((s) => s.project_code)])]
  const basis = projects.map((pc) => {
    const t = targets.map[pc]
    const confirmed = t && t.confirmed_revision !== null && t.confirmed_revision !== undefined
    const list = confirmed
      ? t.departments.filter((d) => d.confirmed_included && (!scope.department_code || d.department_code === scope.department_code)).map((d) => d.department_code)
      : [...new Set([...active.filter((d) => d.project_code === pc).map((d) => d.department_code), ...(subs.data || []).filter((s) => s.project_code === pc).map((s) => s.department_code)])]
    return { pc, confirmed, list, changed: confirmed && t.has_unconfirmed_changes, schedule: schedules.some((s) => s.project_code === pc) }
  })
  // 화면에는 부서·사업 이름만 쓴다 (코드는 보이지 않는다)
  const nameBy = new Map((depts.data || []).map((d) => [`${d.project_code}|${d.department_code}`, d.department_name]))
  const projectName = (pc) => names?.projects?.get(pc) ?? '사업 정보 없음'
  const rows = basis.flatMap(({ pc, list }) => list.map((department_code) => {
    const id = `${pc}|${department_code}`
    const s = byKey.get(id)
    const target = targets.map[pc]?.departments?.find((d) => d.department_code === department_code)
    const name = nameBy.get(id) ?? target?.department_name ?? (department_code === pc ? '부서 미지정' : '부서 정보 없음')
    const state = s ? (STATE[s.latest.status] ? s.latest.status : 'draft') : 'none'
    return { id, name, project: projectName(pc), state, label: STATE[state][0], sub: s, v: s?.latest.version ?? null, people: s?.rows ?? null, issues: s?.open_issues ?? null, at: s?.latest.submitted_at ?? null }
  })).sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || a.name.localeCompare(b.name, 'ko'))
  // 확정 대상에서 빠졌지만 제출이 있는 부서는 분모에 넣지 않고 따로 알린다
  const outside = (subs.data || []).filter((s) => basis.some((b) => b.pc === s.project_code && b.confirmed) && !rows.some((r) => r.id === `${s.project_code}|${s.department_code}`))
  const count = (st) => rows.filter((r) => r.state === st).length
  const total = rows.length
  const rate = total ? Math.round((count('approved') / total) * 100) : 0
  const targetsFailed = !targets.loading && schedules.some((x) => targets.map[x.project_code] === null)
  const loading = subs.loading || depts.loading || sched.loading || targets.loading
  const allConfirmed = basis.length > 0 && basis.every((b) => b.confirmed)
  const someConfirmed = basis.some((b) => b.confirmed)
  const basisText = allConfirmed
    ? `분모: 마감·독촉에서 확정한 제출 대상 ${total}개 부서`
    : someConfirmed
      ? `분모: 확정한 사업은 제출 대상 부서, 확정 전인 사업(${basis.filter((b) => !b.confirmed).map((b) => projectName(b.pc)).join(', ')})은 활성 부서 전체 · 합계 ${total}개 부서`
      : `분모: 제출 대상 부서가 아직 확정되지 않아 활성 부서 전체 ${total}곳`

  const failed = subs.error || depts.error
  const of = (st) => rows.filter((r) => r.state === st)
  const unfinished = (pc) => rows.filter((r) => r.id.startsWith(`${pc}|`) && ['none', 'draft', 'rejected'].includes(r.state)).length
  const issueRows = (subs.data || []).filter((x) => x.open_issues > 0)
  const issues = issueRows.reduce((n, x) => n + x.open_issues, 0)
  const banks = Array.isArray(bank.data) ? bank.data.length : 0
  const shown = STATE[filter] ? of(filter) : rows
  const open = rows.find((r) => r.id === openId)
  // 일정 날짜가 같은 사업은 일정 하나로 묶는다
  const groups = [...schedules.reduce((m, x) => { const k = DATES.map(([d]) => x[d]).join(); return m.set(k, [...(m.get(k) || []), x]) }, new Map()).values()]
  // 지금 확인할 곳: 제출 마감이 지난 미제출 → 반려 → 미제출 → 승인 대기 → 작성 중
  const overdue = of('none').filter((r) => schedules.some((x) => r.id.startsWith(`${x.project_code}|`) && dayDiff(x.due_date) < 0))
  const urgent = overdue.length ? ['제출 마감이 지난 미제출', overdue]
    : ['rejected', 'none', 'submitted', 'draft'].map((st) => [STATE[st][0], of(st)]).find(([, l]) => l.length)

  const lines = [
    banks > 0 && { key: 'bank', tone: 'red', text: `계좌 변경을 확인하지 않은 참여자가 ${banks}명 있습니다. 확인 전까지 급여 지급이 차단됩니다.`, to: '/changes?field=bank_account&confirmed=false', cta: edit ? '확인하기' : '내용 보기' },
    bank.error && { key: 'bankfail', tone: 'yellow', text: '계좌 변경 확인 여부를 불러오지 못했습니다.' },
    issues > 0 && { key: 'issues', tone: 'red', text: `미해결 검증 오류가 ${issues}건 (${issueRows.length}개 부서) 남아 있습니다.`, to: edit ? '/validation' : null, cta: '오류 보기' },
    of('rejected').length > 0 && { key: 'rejected', tone: 'yellow', text: `반려 ${of('rejected').length}곳: ${names3(of('rejected'))}. 부서의 재제출을 확인하세요.` },
    of('submitted').length > 0 && { key: 'waiting', tone: 'yellow', text: `승인 대기 ${of('submitted').length}곳: ${names3(of('submitted'))}.`, to: canOpen(user.role, '/submissions') ? '/submissions' : null, cta: '제출 포털 보기' },
    of('none').length > 0 && { key: 'none', tone: 'blue', text: `미제출 ${of('none').length}곳: ${names3(of('none'))}.`, to: edit ? '/deadlines' : null, cta: '마감·독촉' },
  ].filter(Boolean)
  if (!lines.length) lines.push({ key: 'ok', tone: 'green', text: '지금 확인할 항목이 없습니다.' })
  const recent = (subs.data || []).filter((x) => x.latest.submitted_at).sort((a, b) => new Date(b.latest.submitted_at) - new Date(a.latest.submitted_at)).slice(0, 6)
    .map((x) => ({ id: x.id, state: STATE[x.latest.status] ? x.latest.status : 'draft', text: `${rows.find((r) => r.sub?.id === x.id)?.name ?? names?.get(x.department_code) ?? '부서 정보 없음'} · ${x.latest.version}차`, time: dt(x.latest.submitted_at) }))
  const bars = [[count('approved'), 'done'], [count('submitted'), 'active'], [count('rejected'), 'blocked'], [count('none') + count('draft'), '']].filter(([n]) => n)

  return (
    <>
      <PageHead title="제출 현황판" desc={`${scope.project_code ? projectName(scope.project_code) : '전체 사업'} · ${scope.work_month} 기준 (오늘 ${today()})`}>
        {edit && <Link to="/deadlines" className="btn">마감·독촉으로<ArrowRight size={15} /></Link>}
      </PageHead>
      {failed && <Alert type={failed.status === 403 ? 'warn' : 'error'}>{failed.status === 403 ? '지금 계정으로는 제출 현황을 볼 수 없습니다.' : failed.message}</Alert>}
      {!failed && (loading ? <div className="card card-body" aria-busy="true"><div className="skel" style={{ width: '70%' }} /></div> : (
        <>
          <section className="card close">
            <div className="close-head">
              <div className="close-title">
                <h2>{monthName(scope.work_month)} 부서 제출 진행</h2>
                <p>{!total ? '이 범위에 제출 대상 부서가 없습니다.' : !urgent ? '모든 대상 부서의 제출이 승인되었습니다.' : <>지금 확인할 곳: <b className="bad">{urgent[0]} {urgent[1].length}곳</b> · {names3(urgent[1])}</>}</p>
                <p className="close-metric">
                  {basisText}.{!allConfirmed && ' 마감·독촉에서 제출 대상 부서를 확정하면 확정 대상 기준으로 계산합니다.'}
                  {targetsFailed && ' 일부 사업은 제출 대상을 불러오지 못했습니다.'}
                  {basis.some((b) => b.changed) && ' 확정한 뒤 바뀐 대상이 있어 다시 확정이 필요합니다.'}
                  {outside.length > 0 && ` 제출 대상에서 제외된 부서의 제출 ${outside.length}건은 완료율에 넣지 않았습니다.`}
                </p>
              </div>
              <div className="close-score" role="img" aria-label={`승인 완료 ${count('approved')} / ${total} 부서, ${rate}%`}>
                <b>{count('approved')}<small>/ {total} 부서 승인 완료</small></b>
                <div className="seg5" style={{ gridTemplateColumns: bars.map(([n]) => `${n}fr`).join(' ') || '1fr' }}>{bars.length ? bars.map(([, c], i) => <i key={i} className={c} />) : <i />}</div>
              </div>
            </div>
            {sched.error ? <div className="close-head"><p>제출 일정을 불러오지 못했습니다. {sched.error.message}</p></div>
              : !schedules.length ? <div className="close-head"><p>{scope.work_month} 제출 일정이 등록되지 않았습니다.{edit && <> <Link to="/deadlines">마감·독촉에서 등록 →</Link></>}</p></div>
                : groups.map((g) => (
                  <div key={g[0].id}>
                    {(groups.length > 1 || g.length > 1) && <div className="close-head"><p><b>{g.map((x) => projectName(x.project_code)).join(' · ')}</b></p></div>}
                    <Steps schedule={g[0]} unfinished={g.reduce((n, x) => n + unfinished(x.project_code), 0)} />
                  </div>
                ))}
          </section>

          <div className="grid grid-2" style={{ marginTop: 16 }}>
            <Checks lines={lines} />
            <section className="card agent-log">
              <div className="card-head"><h2>최근 제출<span className="count">{recent.length}</span></h2></div>
              {recent.length ? <Feed items={recent} /> : <div className="card-body"><p className="muted">이 업무월에 접수된 제출이 없습니다.</p></div>}
            </section>
          </div>

          <div className="grid grid-4" style={{ marginTop: 16 }}>
            {FILTERS.map((st) => (
              <Stat key={st} icon={STATE[st][2]} tone={STATE[st][3]} label={STATE[st][0]} value={count(st)} unit="곳" attn={st === 'rejected' && count(st) > 0}
                pressed={filter === st} onClick={() => setFilter(filter === st ? '' : st)} hint={filter === st ? '전체 보기' : '눌러서 아래 카드만 보기'} />
            ))}
          </div>

          <DeptGrid rows={shown} filter={filter} onClearFilter={() => setFilter('')} showProject={!scope.project_code} onOpen={setOpenId} />
        </>
      ))}
      {open && <DeptDrawer row={open} month={scope.work_month} edit={edit} onClose={close} />}
    </>
  )
}
