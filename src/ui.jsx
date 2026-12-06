import { createContext, isValidElement, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, Building2, Calculator, CircleAlert, Eye, RefreshCw, FileUp, Inbox, Info, Loader2, Paperclip, Search, ShieldCheck, UserRound, X } from 'lucide-react'
import { api, getToken } from './api'

export const AppCtx = createContext(null)
export const useApp = () => useContext(AppCtx)

/* ---------- 데이터 ---------- */
// path가 null이면 요청하지 않는다. params가 바뀌면 다시 불러온다.
// 결과는 요청한 key와 함께 저장하고, 지금 key와 다르면(범위를 바꾼 직후) 이전 목록을 보여 주지 않는다.
// 이전 범위의 행을 눌러 엉뚱한 건을 처리하는 일을 막는다. 늦게 온 이전 응답은 버린다. 같은 key의 다시 불러오기는 기존 목록을 둔 채 갱신한다.
export function useApi(path, params) {
  const key = path ? path + JSON.stringify(params || {}) : null
  const [state, setState] = useState({ key: null, data: null, error: null, loading: false })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!path) return setState({ key: null, data: null, error: null, loading: false })
    let alive = true
    setState((s) => (s.key === key ? { ...s, loading: true, error: null } : { key, data: null, error: null, loading: true }))
    api.get(path, params).then(
      (data) => alive && setState({ key, data, error: null, loading: false }),
      (error) => alive && setState({ key, data: null, error, loading: false }),
    )
    return () => { alive = false }
  }, [key, tick]) // eslint-disable-line react-hooks/exhaustive-deps
  const fresh = state.key === key
  return {
    data: fresh ? state.data : null,
    error: fresh ? state.error : null,
    loading: !!path && (!fresh || state.loading),
    reload: useCallback(() => setTick((t) => t + 1), []),
  }
}

/* ---------- 포맷 ---------- */
// 값이 없거나 숫자·날짜로 읽을 수 없으면 '-'로 둔다 ('NaN원'·'Invalid Date'가 화면에 나오지 않게).
// 서버 금액은 Decimal 문자열("10030.00")로 오고, 화면에서는 '1,234,000원'처럼 쓴 값도 들어올 수 있다
export const toNum = (v) => {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return null
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[,\s원]/g, ''))
  return Number.isFinite(n) ? n : null
}
export const num = (v) => { const n = toNum(v); return n === null ? '-' : n.toLocaleString('ko-KR') }
export const won = (v) => { const n = toNum(v); return n === null ? '-' : `${n.toLocaleString('ko-KR')}원` }
export const date = (v) => (v && /^\d{4}-\d{2}-\d{2}/.test(String(v)) ? String(v).slice(0, 10) : '-')
// 날짜·시각은 모든 화면에서 '2026-11-30 13:12' 한 가지로 표기한다
export const dt = (v) => {
  const d = v ? new Date(v) : null
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleString('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-'
}
export const today = () => new Date().toLocaleDateString('sv-SE')
export const thisMonth = () => today().slice(0, 7)
// 월초에는 지난달 마감(제출·검증·계산·지급)이 진행 중이므로, 이 날짜까지는 지난달을 기본 업무월로 쓴다.
// 기준일은 마감 일정의 지급일(매월 15일)에 맞췄다.
const CLOSING_DAY = 15
const prevMonth = (m) => {
  const [y, mo] = m.split('-').map(Number)
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`
}
export const defaultWorkMonth = () => (Number(today().slice(8, 10)) <= CLOSING_DAY ? prevMonth(thisMonth()) : thisMonth())

export const LABEL = {
  active: ['재직', 'green'], exited: ['퇴사', ''], waiting: ['대기', 'yellow'],
  draft: ['임시저장', ''], submitted: ['제출', 'blue'], approved: ['승인', 'green'], rejected: ['반려', 'red'],
  not_submitted: ['미제출', 'yellow'], overdue: ['기한 초과', 'red'],
  confirmed: ['확정', 'green'], needs_review: ['확인 필요', 'yellow'], other_project: ['다른 사업분', ''],
  awaiting_integration: ['외부 처리 대기', 'yellow'], pending: ['처리 대기', 'blue'], completed: ['완료', 'green'], duplicate_resolved: ['중복 종결', ''],
  calculated: ['계산 완료', 'blue'], payment_blocked: ['지급 차단', 'red'], paid: ['지급 완료', 'green'],
  present: ['출근', 'green'], early_leave: ['조퇴', 'yellow'], annual_leave: ['연차', 'blue'], absent: ['결근', 'red'],
  unsigned: ['미서명', 'yellow'], signed: ['서명 완료', 'green'], resign_required: ['재서명 필요', 'red'], unmatched: ['명단에 없음', 'red'],
  stale: ['재계산 필요', 'red'], join: ['입사 정산', 'blue'], exit: ['퇴사 정산', ''],
}
export const ROLE = {
  system_admin: '시스템 관리자', payroll_officer: '인건비 담당자', department_head: '부서장', department_staff: '부서 담당자', viewer: '조회자',
}
// 역할마다 정해진 프로필(아이콘·색). 사람 사진 대신 역할이 한눈에 보이게 한다
const ROLE_FACE = {
  system_admin: [ShieldCheck, 'admin'], payroll_officer: [Calculator, 'payroll'], department_head: [Building2, 'head'],
  department_staff: [UserRound, 'staff'], viewer: [Eye, 'viewer'],
}
export function RoleAvatar({ role, size = 18 }) {
  const [Icon, tone] = ROLE_FACE[role] ?? [UserRound, 'staff']
  return <span className={`avatar role-av ${tone}`} aria-hidden="true"><Icon size={size} strokeWidth={2} /></span>
}
export const INSURANCE = { national_pension: '국민연금', health: '건강보험', long_term_care: '장기요양', employment: '고용보험', industrial_accident: '산재보험' }
// 탭·필터·검색을 주소(?tab=…)에 담아 새로고침·뒤로가기·링크 공유 때도 그대로 보이게 한다
export function useUrlState(key, fallback = '') {
  const [sp, setSp] = useSearchParams()
  const value = sp.get(key) ?? fallback
  const set = (v) => setSp((p) => {
    const n = new URLSearchParams(p)
    if (v === fallback) n.delete(key); else n.set(key, v)
    if (key === 'tab') n.delete('q') // 탭을 바꾸면 다른 목록이므로 검색어는 비운다
    return n
  }, { replace: true })
  return [value, set]
}

// 서버가 영어 코드로 주는 값의 한글 이름
export const RECALC_REASON = {
  attendance_changed: '출결 변경', participation_changed: '참여 정보 변경', placement_changed: '부서 배치 변경',
  payroll_rule_changed: '계산 규칙 변경', insurance_changed: '보험료 변경', attendance_check_period_changed: '출결 확인 기간 변경',
  previous_annual_leave_changed: '전월 연차 변경', previous_payroll_needs_recalculation: '전월 계산 재계산 필요',
}
export const label = (map, code) => map[code] || code

export const WORK_KIND = { calculation: '급여 계산', file_generation: '파일 생성', salary_payment: '급여 지급', insurance_payment: '보험료 납부', external_report: '외부 신고', refund: '환급' }

// tone을 직접 주려면 v에 없는 값 + tone
export function Badge({ v, tone, children }) {
  const [text, t] = LABEL[v] || [children ?? v ?? '-', '']
  return <span className={`badge ${tone ?? t}`}>{children ?? text}</span>
}

// role을 주면 계정이므로 역할별 정해진 프로필을, 없으면(참여자) 이름 첫 글자를 보여 준다
// 이름·주민번호(마스킹값)는 개인정보 가림 대상이다 (첫 글자 아바타 포함)
export const Person = ({ name, sub, role }) => (
  <span className="name">{role ? <RoleAvatar role={role} size={15} /> : <span className="avatar">{name?.[0] || '?'}</span>}<span>{name}{sub && <div className="rrn">{sub}</div>}</span></span>
)
// 주민번호(마스킹값 포함) 한 칸
export const Rrn = ({ v }) => <span className="rrn">{v || '-'}</span>

/* ---------- 모션 ---------- */
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// "1,234" 같은 숫자 문자열을 이전 값에서 새 값까지 굴려 보여준다. 숫자가 아니면 그대로.
export function CountUp({ value }) {
  const target = typeof value === 'number' ? value : /^-?[\d,]+(\.\d+)?$/.test(String(value ?? '')) ? Number(String(value).replaceAll(',', '')) : null
  const [shown, setShown] = useState(target ?? 0)
  const [bump, setBump] = useState(0)
  const from = useRef(0)
  useEffect(() => {
    if (target === null) return
    const start = from.current
    if (start !== target && from.current !== 0) setBump((b) => b + 1)
    from.current = target
    if (reduced()) return setShown(target)
    let raf, t0
    const step = (t) => {
      t0 ??= t
      const k = Math.min((t - t0) / 700, 1)
      setShown(start + (target - start) * (1 - (1 - k) ** 3))
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target])
  if (target === null) return value ?? '-'
  const dec = String(target).includes('.') ? 1 : 0
  return <span key={bump} className={bump ? 'bump' : undefined}>{shown.toLocaleString('ko-KR', { maximumFractionDigits: dec, minimumFractionDigits: dec })}</span>
}

// 실시간 표시: 마지막 갱신 후 몇 초 지났는지 + 새로고침 버튼
export function Live({ at, onRefresh, busy }) {
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t) }, [])
  const sec = Math.max(0, Math.round((Date.now() - at) / 1000))
  return (
    <span className="live" aria-live="off">
      <span className="live-dot" />실시간 · {sec < 5 ? '방금' : sec < 60 ? `${sec}초 전` : `${Math.floor(sec / 60)}분 전`}
      {onRefresh && <button onClick={onRefresh} aria-label="지금 새로고침" title="지금 새로고침"><RefreshCw size={13} className={busy ? 'spin' : ''} /></button>}
    </span>
  )
}

// n밀리초마다 fn 실행 (탭이 안 보이면 쉼)
export function useInterval(fn, ms) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === 'visible' && ref.current(), ms)
    return () => clearInterval(t)
  }, [ms])
}

/* ---------- 로고 ---------- */
// 서류 + 검증 체크: 취합·검증이라는 핵심 기능을 그대로 표현한다. 파란 타일은 .brand-mark 가 그린다.
export function Logo({ className = '' }) {
  return (
    <div className={`brand-mark ${className}`} role="img" aria-label="행정 구조대">
      <svg viewBox="0 0 40 40" width="100%" height="100%" aria-hidden="true">
        <rect x="13" y="8" width="15" height="19" rx="2.5" fill="none" stroke="#fff" strokeWidth="1.6" opacity=".5" />
        <rect x="10" y="11" width="15" height="20" rx="2.5" fill="#2f6fe8" stroke="#fff" strokeWidth="2.4" />
        <path d="M13.5 16.8H21.5M13.5 21H19" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="26.5" cy="27" r="6.3" fill="#fff" />
        <path d="M23.7 27l2.1 2.1 3.5-3.9" fill="none" stroke="#1f5fd8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  )
}

/* ---------- 레이아웃 조각 ---------- */
// tag(기능 번호 FN-·NFR-)는 개발 문서용이라 사용자 화면에는 보이지 않게 한다. 화면 코드에는 대조용으로 남겨 둔다.
export function PageHead({ title, desc, children }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {desc && <p>{desc}</p>}
      </div>
      {children && <div className="actions">{children}</div>}
    </div>
  )
}

export function Card({ title, count, actions, children, pad, style }) {
  return (
    <section className="card" style={style}>
      {(title || actions) && (
        <div className="card-head">
          <h2>{title}{count !== undefined && count !== null && <span className="count">{count}</span>}</h2>
          {actions && <div className="actions">{actions}</div>}
        </div>
      )}
      {pad ? <div className="card-body">{children}</div> : children}
    </section>
  )
}

// tone: blue|green|red|yellow|gray, to: 링크, bar: [[값, tone], ...]
export function Stat({ label, value, unit, hint, attn, icon: Icon, tone = 'blue', to, bar, loading, onClick, pressed }) {
  const body = (
    <>
      <div className="stat-top">
        <span className="label">{label}</span>
        {Icon && <span className={`stat-icon ${attn ? 'red' : tone}`}><Icon size={18} /></span>}
      </div>
      <div className="value">{loading && (value == null || value === '-') ? <div className="skel" style={{ width: 80, height: 28 }} /> : <><CountUp value={value} />{unit && <small>{unit}</small>}</>}</div>
      {bar && <Bar parts={bar} />}
      {hint && <div className="hint">{hint}</div>}
    </>
  )
  const cls = `card stat${attn ? ' attn' : ''}`
  // onClick 을 주면 누르는 필터 카드
  if (onClick) return <button type="button" className={`${cls} link`} aria-pressed={pressed} onClick={onClick}>{body}</button>
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>
}

export function Bar({ parts }) {
  const total = parts.reduce((s, [v]) => s + (Number(v) || 0), 0)
  return (
    <div className="bar" role="img" aria-label={parts.map(([v, , l]) => `${l || ''} ${v}`).join(', ')}>
      {total > 0 && parts.map(([v, t], i) => <i key={i} className={t} style={{ width: `${(100 * (Number(v) || 0)) / total}%` }} />)}
    </div>
  )
}

// 선택 표시(밑줄·바탕)가 고른 항목으로 미끄러져 가도록 위치를 잰다
function useInk(value) {
  const ref = useRef(null)
  const [ink, setInk] = useState(null)
  useLayoutEffect(() => {
    const on = ref.current?.querySelector(':scope > .on')
    if (!on) return setInk(null)
    const update = () => setInk({ x: on.offsetLeft, w: on.offsetWidth })
    update()
    const ro = new ResizeObserver(update)
    ro.observe(on)
    return () => ro.disconnect()
  }, [value])
  const style = ink && { transform: `translateX(${ink.x}px)`, width: ink.w }
  return [ref, style]
}

export function Tabs({ tabs, value, onChange }) {
  const [ref, ink] = useInk(value)
  return (
    <div className={`tabs${ink ? ' inked' : ''}`} role="tablist" ref={ref}>
      {ink && <i className="ink" style={ink} aria-hidden="true" />}
      {tabs.map(([k, label]) => (
        <button key={k} role="tab" aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{label}</button>
      ))}
    </div>
  )
}

export function Seg({ options, value, onChange, label }) {
  const [ref, ink] = useInk(value)
  return (
    <div className={`seg${ink ? ' inked' : ''}`} role="radiogroup" aria-label={label} ref={ref}>
      {ink && <i className="ink" style={ink} aria-hidden="true" />}
      {options.map(([k, l]) => <button key={k} role="radio" aria-checked={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{l}</button>)}
    </div>
  )
}

const ALERT_ICON = { error: CircleAlert, warn: AlertTriangle, info: Info, success: Info }
export function Alert({ type = 'info', children, style }) {
  const I = ALERT_ICON[type]
  return <div className={`alert ${type}`} style={style}><I size={17} /><div style={{ whiteSpace: 'pre-line' }}>{children}</div></div>
}
// 화면 숨김은 편의일 뿐이고 권한은 서버가 정한다. 서버가 403을 돌려주면 원문 대신 무엇을 하면 되는지 알린다
export const FORBIDDEN = '지금 계정의 역할로는 할 수 없는 작업입니다. 필요하면 시스템 관리자에게 권한을 요청하세요.'
export const errText = (error) => (error?.status === 403 ? FORBIDDEN : error?.message || String(error))
export const ErrorBox = ({ error }) => (error ? <Alert type={error.status === 403 ? 'warn' : 'error'}>{errText(error)}</Alert> : null)

export function Empty({ title = '표시할 내용이 없습니다.', hint, icon: I = Inbox }) {
  return <div className="empty"><div className="empty-icon"><I size={24} /></div><b>{title}</b>{hint && <span>{hint}</span>}</div>
}

/* ---------- 표 ---------- */
// columns: [{ key, label, render(row), num, sort?: false }]
// search: 검색창 표시 (행이 많으면 자동), tools: 검색창 옆 추가 요소
// 코드 → 이름 목록. 한 번만 불러와 모든 화면이 같이 쓴다
// shortcut: 부서는 코드만으로 찾으므로 사업이 달라도 코드가 같으면 같은 이름이 나온다. 겹치는 코드가 생기면 사업 코드까지 키로 쓸 것
const nameCache = {}
const toMap = (list, k, n) => Object.assign(new Map((list || []).map((d) => [d[k], d[n]])), { list: list || [] })
export const resetNames = () => { for (const k in nameCache) delete nameCache[k] }
export const resetDeptNames = resetNames
function useCached(key, load) {
  const [v, setV] = useState(null)
  const tok = getToken() || ''
  useEffect(() => {
    // 로그인한 사람이 바뀌면 이전 사람 권한으로 불러온 목록을 버린다
    if (nameCache.$tok !== tok) { resetNames(); nameCache.$tok = tok }
    nameCache[key] ||= load().catch(() => { delete nameCache[key]; return null })
    let live = true
    nameCache[key].then((x) => live && setV(x))
    return () => { live = false }
  }, [key, tok]) // eslint-disable-line react-hooks/exhaustive-deps
  return v
}
// 부서 이름 Map. 사업 이름은 .projects에 함께 담는다
export const useDeptNames = () => useCached('dept', () => Promise.all([api.get('/api/departments'), api.get('/api/projects').catch(() => [])])
  .then(([d, pr]) => Object.assign(toMap(d, 'department_code', 'department_name'), { projects: toMap(pr, 'project_code', 'project_name') })))
export const useAgencyNames = () => useCached('agency', () => api.get('/api/agencies').then((l) => toMap(l, 'agency_code', 'agency_name')))
export const projName = (depts, code) => depts?.projects?.get(code) ?? code

// 폼에서 코드를 직접 치지 않고 이름으로 고르게 한다. 목록을 아직 못 불러왔으면 입력칸으로 둔다
export function deptField(depts, project, f = {}) {
  const list = (depts?.list || []).filter((d) => !project || d.project_code === project)
  const base = { name: 'department_code', label: '부서', ...f }
  if (!list.length) return base
  return { ...base, type: 'select', options: list.map((d) => [d.department_code, project ? d.department_name : `${d.department_name} (${projName(depts, d.project_code)})`]) }
}
export function projectField(depts, f = {}) {
  const list = [...new Set([...(depts?.projects?.list || []).map((p) => p.project_code), ...(depts?.list || []).map((d) => d.project_code)])].sort()
  const base = { name: 'project_code', label: '사업', ...f }
  return list.length ? { ...base, type: 'select', options: list.map((p) => [p, projName(depts, p)]) } : base
}

// 부서 칸에 사업 코드(예: 'P01')만 들어 있으면 부서 없이 올린 자료이므로 코드 대신 '부서 미지정'으로 보여 준다
const deptName = (depts, code) => depts?.get(code) ?? (/^P\d+$/.test(code ?? '') ? '부서 미지정' : undefined)
// 이름을 못 찾아도 부서 코드는 화면에 내보내지 않는다 (목록을 불러오는 중이면 '…')
const deptLabel = (depts, code) => deptName(depts, code) ?? (depts ? '부서 정보 없음' : '…')
export function Dept({ code }) {
  const depts = useDeptNames()
  return code ? deptLabel(depts, code) : '-'
}

export function Table({ columns, rows, loading, error, onRow, empty = '표시할 내용이 없습니다.', emptyHint, emptyIcon, search, tools }) {
  const [urlQ, setUrlQ] = useUrlState('q')
  // 입력값은 컴포넌트가 들고 주소에는 따라 적기만 한다. 주소 값을 바로 입력칸에 묶으면 한 박자 늦게 다시 그려져 한글 조합이 깨진다
  const [q, setText] = useState(urlQ)
  const pushed = useRef(urlQ)
  useEffect(() => { if (urlQ !== pushed.current) { pushed.current = urlQ; setText(urlQ) } }, [urlQ]) // 탭 전환 등 밖에서 바뀐 경우만 반영
  const setQ = (v) => { setText(v); pushed.current = v; setUrlQ(v) }
  const [sort, setSort] = useState(null) // [key, dir]
  const showTools = search ?? (rows?.length > 8 || !!tools)
  const depts = useDeptNames()
  const agencies = useAgencyNames()
  // 코드 열은 이름으로 보이고, 검색·정렬도 이름 기준
  const nameOf = (k, code) => (k === 'department_code' ? deptName(depts, code) : k === 'project_code' ? depts?.projects?.get(code) : k === 'agency_code' ? agencies?.get(code) : undefined)

  const view = useMemo(() => {
    let r = rows || []
    if (q) {
      const needle = q.toLowerCase()
      r = r.filter((row) => columns.some((c) => c.key && `${row[c.key] ?? ''} ${nameOf(c.key, row[c.key]) ?? ''}`.toLowerCase().includes(needle)))
    }
    if (sort) {
      const [k, d] = sort
      r = [...r].sort((a, b) => {
        // 부서는 코드가 아니라 화면에 보이는 이름 순으로
        const name = (v) => nameOf(k, v) ?? v
        const x = name(a[k]), y = name(b[k])
        const nx = Number(x), ny = Number(y)
        const c = x !== null && y !== null && x !== '' && y !== '' && !isNaN(nx) && !isNaN(ny) ? nx - ny : String(x ?? '').localeCompare(String(y ?? ''), 'ko')
        return d * c
      })
    }
    return r
  }, [rows, q, sort, columns, depts, agencies]) // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <div className="card-body"><ErrorBox error={error} /></div>
  const toggle = (c) => {
    if (c.sort === false || !c.key || !rows?.length || !(c.key in rows[0])) return
    setSort((s) => (s?.[0] !== c.key ? [c.key, 1] : s[1] === 1 ? [c.key, -1] : null))
  }

  return (
    <>
      {showTools && (
        <div className="table-tools">
          <div className="search"><Search size={15} /><input className="input sm" placeholder="표 안에서 검색" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { setQ(''); e.currentTarget.blur() } }} aria-label="표 검색 (단축키 /)" /><kbd className="slash" aria-hidden="true">/</kbd></div>
          {tools}
          <span className="muted">{q ? `${view.length} / ${rows?.length ?? 0}건` : `${rows?.length ?? 0}건`}</span>
        </div>
      )}
      {loading && !rows ? (
        <div className="card-body" style={{ display: 'grid', gap: 14 }}>
          {[80, 65, 90, 70, 55].map((w, i) => <div key={i} className="skel" style={{ width: `${w}%` }} />)}
        </div>
      ) : !view.length ? (
        <Empty title={q ? '검색 결과가 없습니다.' : empty} hint={q ? null : emptyHint} icon={emptyIcon} />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {columns.map((c) => {
                  const sortable = c.sort !== false && c.key && rows?.length && c.key in rows[0]
                  const on = sort?.[0] === c.key
                  const A = on ? (sort[1] === 1 ? ArrowUp : ArrowDown) : ArrowUpDown
                  return (
                    <th key={c.key || c.label} className={`${c.num ? 'num' : ''}${sortable ? ' sortable' : ''}${on ? ' sorted' : ''}`} onClick={() => toggle(c)}
                      aria-sort={on ? (sort[1] === 1 ? 'ascending' : 'descending') : undefined}>
                      {c.label}{sortable && c.label && <span className="arrow"><A size={13} /></span>}
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {view.map((r, i) => (
                <tr key={r.id || r.participation_id || i} style={{ '--i': i }} className={onRow ? 'click' : ''} onClick={onRow ? () => onRow(r) : undefined}
                  tabIndex={onRow ? 0 : undefined} onKeyDown={onRow ? (e) => e.key === 'Enter' && onRow(r) : undefined}>
                  {columns.map((c) => (
                    <td key={c.key || c.label} className={c.num ? 'num' : ''}>{c.render ? c.render(r) : c.key === 'department_code' && r[c.key] ? deptLabel(depts, r[c.key]) : nameOf(c.key, r[c.key]) ? <span title={r[c.key]}>{nameOf(c.key, r[c.key])}</span> : (r[c.key] ?? '-')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

// 행 안의 버튼 묶음: 클릭이 행 클릭으로 번지지 않게
export const RowActions = ({ children }) => <div className="actions row-actions" onClick={(e) => e.stopPropagation()}>{children}</div>

/* ---------- 모달·드로어 ---------- */
// wide면 오른쪽에서 열리는 드로어
export function Modal({ title, sub, onClose, children, footer, wide }) {
  const box = useRef(null)
  const titleId = useId()
  // 열리면 포커스를 창 안으로(입력칸이 먼저 잡았으면 그대로), 닫히면 연 버튼으로 돌려준다
  useEffect(() => {
    const prev = document.activeElement
    const t = requestAnimationFrame(() => { if (!box.current?.contains(document.activeElement)) box.current?.focus() })
    return () => { cancelAnimationFrame(t); if (prev?.isConnected) prev.focus?.() }
  }, [])
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    // 스크롤바가 사라진 만큼 오른쪽을 채워 뒤 화면이 옆으로 밀리지 않게 한다
    const sb = window.innerWidth - document.documentElement.clientWidth
    document.body.style.overflow = 'hidden'
    if (sb > 0) document.body.style.paddingRight = `${sb}px`
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; document.body.style.paddingRight = '' }
  }, [onClose])
  // 화면 진입 애니메이션(transform)이 걸린 부모 안에서는 position:fixed가 부모 기준이 되므로 body에 그린다
  return createPortal(
    <div className={`overlay${wide ? ' drawer' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} ref={box}>
        <div className="modal-head">
          <div><h2 id={titleId}>{title}</h2>{sub && <div className="muted" style={{ fontSize: 13.5, marginTop: 2 }}>{sub}</div>}</div>
          <button className="icon-btn" onClick={onClose} aria-label="닫기"><X size={18} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  , document.body)
}

/* ---------- 폼 ---------- */
// 받을 수 있는 확장자(accept: '.xlsx,.xls')인지 본다. 파일 고르기 창의 제한은 끌어다 놓기에는 적용되지 않아 직접 확인한다
const acceptsFile = (accept, name) => !accept || accept.split(',').some((a) => name.toLowerCase().endsWith(a.trim().toLowerCase()))
// 1 KB보다 작은 파일이 '0 KB'로 보이지 않게
const fileSize = (n) => (n < 1024 ? '1 KB 미만' : `${(n / 1024).toFixed(0)} KB`)
export function Dropzone({ value, onChange, accept, required, id }) {
  const [over, setOver] = useState(false)
  const [bad, setBad] = useState(null)
  const pick = (f) => {
    if (!f) return
    if (!acceptsFile(accept, f.name)) { setBad(f.name); return }
    setBad(null)
    onChange(f)
  }
  return (
    <>
      <label className={`drop${over ? ' over' : ''}${value ? ' has' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]) }}>
        <input id={id} type="file" accept={accept} required={required && !value} onChange={(e) => pick(e.target.files[0])} />
        {value ? (
          <><Paperclip size={20} /><b>{value.name}</b><small>{fileSize(value.size)} · 눌러서 바꾸기</small></>
        ) : (
          <><FileUp size={22} /><span><b>파일을 끌어다 놓거나</b> 눌러서 선택</span>{accept && <small>{accept.replaceAll(',', ' · ')}</small>}</>
        )}
      </label>
      {bad && <small className="drop-bad" role="alert">{bad}: {accept.replaceAll(',', ' · ')} 파일만 올릴 수 있습니다.</small>}
    </>
  )
}

// field: { name, label, type?, required?, options?: [[value,label]], hint?, full?, placeholder?,
//   maxLength?, pattern?(RegExp), patternMsg?, min?, max?, step?, integer?, maxMB?(파일), normalize?(v)=>v, validate?(v, values)=>오류문구 }
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
// 달력에 없는 날(2월 30일 등)을 거른다. 시간대에 따라 날짜가 밀리지 않게 UTC 기준으로 비교한다
const validDate = (v) => { if (!DATE_RE.test(v)) return false; const d = new Date(`${v}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v }
const extOk = (name, accept) => !accept || accept.split(',').map((x) => x.trim().toLowerCase()).some((x) => name.toLowerCase().endsWith(x))
// 서버에 보내기 전에 화면에서 먼저 확인한다. 서버 검증이 최종이고, 이건 헛걸음을 줄이는 안내다
export function checkField(f, v, values = {}) {
  const empty = v === undefined || v === null || (typeof v === 'string' && !v.trim()) || (f.type === 'checkbox' && !v)
  if (empty) return f.required && f.type !== 'checkbox' ? (typeof v === 'string' && v.length ? '공백만 입력할 수 없습니다.' : `${f.label}을(를) 입력하세요.`) : null
  if (f.type === 'file') {
    if (!extOk(v.name, f.accept)) return `${f.accept} 파일만 올릴 수 있습니다.`
    const mb = f.maxMB ?? 20
    if (v.size > mb * 1024 * 1024) return `파일이 너무 큽니다 (${mb}MB 이하).`
    if (v.size === 0) return '빈 파일입니다.'
    return f.validate?.(v, values) ?? null
  }
  const t = typeof v === 'string' ? v.trim() : v
  if (f.type === 'number') {
    const n = Number(t)
    if (!Number.isFinite(n)) return '숫자만 입력하세요.'
    if ((f.integer || f.step === 1) && !Number.isInteger(n)) return '소수점 없이 입력하세요.'
    if (f.min !== undefined && n < f.min) return `${f.min} 이상이어야 합니다.`
    if (f.max !== undefined && n > f.max) return `${f.max} 이하여야 합니다.`
  }
  if (f.type === 'date' && !validDate(t)) return '날짜 형식이 올바르지 않습니다.'
  if (f.type === 'month' && !MONTH_RE.test(t)) return '업무월 형식이 올바르지 않습니다 (YYYY-MM).'
  if (f.maxLength && String(t).length > f.maxLength) return `${f.maxLength}자 이하로 입력하세요. (지금 ${String(t).length}자)`
  if (f.pattern && !f.pattern.test(String(t))) return f.patternMsg || '형식이 올바르지 않습니다.'
  return f.validate?.(t, values) ?? null
}

export function Field({ f, value, onChange, error }) {
  const errId = useId()
  const common = {
    id: f.name, name: f.name, required: f.required, disabled: f.disabled, placeholder: f.placeholder,
    className: `input${error ? ' invalid' : ''}`,
    'aria-invalid': error ? true : undefined, 'aria-describedby': error ? errId : undefined,
  }
  const set = (v) => onChange(f.normalize ? f.normalize(v) : v)
  let input
  if (f.type === 'select') {
    input = (
      <select {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        {!f.required && <option value="">선택 안 함</option>}
        {f.required && (value ?? '') === '' && <option value="">선택하세요</option>}
        {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    )
  } else if (f.type === 'textarea') {
    input = <textarea {...common} maxLength={f.maxLength} value={value ?? ''} onChange={(e) => set(e.target.value)} />
  } else if (f.type === 'file') {
    return (
      <div className={`field${f.full !== false ? ' full' : ''}`}>
        <span>{f.label}{f.required && <em>*</em>}</span>
        <Dropzone id={f.name} value={value} onChange={onChange} accept={f.accept} required={f.required} />
        {error ? <small id={errId} className="field-err" role="alert">{error}</small> : <small>{f.hint || `${f.accept ? `${f.accept.replaceAll(',', ' · ')} · ` : ''}${f.maxMB ?? 20}MB 이하`}</small>}
      </div>
    )
  } else if (f.type === 'checkbox') {
    return <label className={`check${f.full ? ' full' : ''}`}><input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />{f.label}</label>
  } else {
    input = <input {...common} type={f.type || 'text'} step={f.step ?? (f.type === 'number' ? 'any' : undefined)} min={f.min} max={f.max} maxLength={f.maxLength}
      inputMode={f.inputMode} value={value ?? ''} onChange={(e) => set(e.target.value)} autoComplete={f.type === 'password' ? 'new-password' : 'off'} />
  }
  return (
    <label className={`field${f.full ? ' full' : ''}`}>
      <span>{f.label}{f.required && <em>*</em>}</span>
      {input}
      {error ? <small id={errId} className="field-err" role="alert">{error}</small> : f.hint && <small>{f.hint}</small>}
    </label>
  )
}

// 서버 422의 위치(loc)를 칸 이름으로 바꾼다: ['body','reason'] → { reason: '...' }
export const fieldErrors = (err) => Object.fromEntries((Array.isArray(err?.detail) ? err.detail : []).filter((d) => Array.isArray(d.loc)).map((d) => [d.loc.filter((x) => x !== 'body').join('.'), d.msg]))
// 한글 입력기로 글자를 조합하는 중에 누른 Enter는 제출로 보지 않는다
export const composing = (e) => e.key === 'Enter' && (e.nativeEvent?.isComposing || e.isComposing || e.keyCode === 229)

// onSubmit(values) 가 성공하면 닫고, 반환 문자열을 토스트로 띄운다(false면 띄우지 않음 — 화면이 직접 알릴 때). fields가 비면 확인 대화상자.
// 칸마다 화면 검증 → 통과하면 글자 칸은 앞뒤 공백을 지워 보낸다. 진행 중에는 다시 누를 수 없다. 서버 422는 해당 칸 아래에 표시한다
export function FormModal({ title, fields = [], initial = {}, onSubmit, onClose, submitLabel = '저장', intro, cols, danger }) {
  const { toast } = useApp()
  const formRef = useRef(null)
  const running = useRef(false)
  // 창이 열릴 때 한 번만 첫 입력칸에 커서를 둔다. (예전에는 입력할 때마다 다시 그려지며 커서가 첫 칸으로 튀었다)
  useEffect(() => { formRef.current?.querySelector('.form input:not([type=file]):not([disabled]), .form select, .form textarea')?.focus() }, [])
  const [values, setValues] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [errs, setErrs] = useState({})
  const list = fields.filter(Boolean)
  const focusFirst = (bad) => requestAnimationFrame(() => formRef.current?.querySelector(`[name="${CSS.escape(list.find((f) => bad[f.name])?.name || '')}"]`)?.focus())
  const submit = async (e) => {
    e.preventDefault()
    if (running.current) return
    const bad = Object.fromEntries(list.map((f) => [f.name, checkField(f, values[f.name], values)]).filter(([, m]) => m))
    setErrs(bad)
    if (Object.keys(bad).length) { setError(null); focusFirst(bad); return }
    const clean = Object.fromEntries(Object.entries(values).map(([k, v]) => {
      const f = list.find((x) => x.name === k)
      return [k, typeof v === 'string' && f && f.type !== 'password' ? v.trim() : v]
    }))
    running.current = true
    setBusy(true)
    setError(null)
    try {
      const msg = await onSubmit(clean)
      if (msg !== false) toast(typeof msg === 'string' || isValidElement(msg) ? msg : '처리했습니다.')
      onClose()
    } catch (err) {
      const fe = fieldErrors(err)
      const known = Object.fromEntries(Object.entries(fe).filter(([k]) => list.some((f) => f.name === k)))
      setErrs(known)
      if (Object.keys(known).length) focusFirst(known)
      setError(err)
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} ref={formRef} noValidate onKeyDown={(e) => { if (composing(e)) e.preventDefault() }}>
        {intro && <Alert type={danger ? 'warn' : 'info'}>{intro}</Alert>}
        <ErrorBox error={error} />
        {list.length > 0 && (
          <div className={`form${cols ? ' cols' : ''}`}>
            {list.map((f) => (
              <Field key={f.name} f={f} value={values[f.name]} error={errs[f.name]} onChange={(v) => { setValues((s) => ({ ...s, [f.name]: v })); if (errs[f.name]) setErrs((x) => ({ ...x, [f.name]: null })) }} />
            ))}
          </div>
        )}
        <div className="modal-foot" style={{ margin: '20px -24px -20px' }}>
          <button type="button" className="btn" onClick={onClose}>취소</button>
          <button className={`btn ${danger ? 'danger-solid' : 'primary'}`} disabled={busy} aria-busy={busy || undefined}>
            {busy && <Loader2 size={15} className="spin" />}{busy ? '처리 중…' : submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  )
}

// 모달 하나를 상태로 들고 다니는 훅: open({title, fields, onSubmit})
export function useModal() {
  const [m, setM] = useState(null)
  const el = m && <FormModal {...m} onClose={() => setM(null)} />
  return [el, setM]
}

export const REASON = { name: 'reason', label: '사유', required: true, type: 'textarea', full: true, maxLength: 1000, hint: '감사 로그에 남습니다.' }
// 개인정보 칸 공통 규칙 (서버 스키마와 같은 형식). 붙여넣은 공백은 지운다
const noSpace = (v) => v.replace(/\s+/g, '')
export const PII_FIELD = {
  name: { maxLength: 50 },
  resident_num: { normalize: noSpace, pattern: /^\d{6}-?\d{7}$/, patternMsg: '주민등록번호는 숫자 13자리(000000-0000000)로 입력하세요.', placeholder: '000000-0000000', inputMode: 'numeric' },
  phone: { normalize: noSpace, pattern: /^[0-9-]{1,20}$/, patternMsg: '숫자와 -만 20자 이내로 입력하세요.', inputMode: 'tel' },
  bank_account: { normalize: noSpace, pattern: /^[0-9-]{1,50}$/, patternMsg: '계좌번호는 숫자와 -만 입력하세요.', inputMode: 'numeric' },
}
export const monthField = (name = 'work_month', label = '업무월') => ({ name, label, type: 'month', required: true })
export const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== undefined))
