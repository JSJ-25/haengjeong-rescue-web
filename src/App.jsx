import { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell, Building2, CircleHelp, CalendarClock, Calculator, CheckCircle2, ChevronDown, ChevronRight, ClipboardCheck, Command, Eye, EyeOff,
  FileDown, FileSpreadsheet, GitCompare, History, KeyRound, LayoutDashboard, ListChecks, Loader2, LogOut, PanelLeftClose, PanelLeftOpen,
  ScrollText, RotateCw, Search, Send, ShieldAlert, ShieldCheck, Trash2, TriangleAlert, Users as UsersIcon, UserCog, Wallet, XCircle,
} from 'lucide-react'
import { api, getToken, setToken } from './api'
import { Intro, Tour, tourSeen } from './agents'
import { JinjuScape } from './scape'
import { AppCtx, ErrorBox, Logo, FormModal, Modal, ROLE, RoleAvatar, composing, projName, defaultWorkMonth, useApi, useApp, useDeptNames } from './ui'
import { displayName } from './names'
import { HEAD, OFFICER, STAFF, ADMIN, LABEL_FOR, homeOf, isDeptRole, menuOf, ownScope } from './roles'
import Dashboard from './pages/Dashboard'
import Participants from './pages/Participants'
import Submissions from './pages/Submissions'
import Ingest from './pages/Ingest'
import Validation from './pages/Validation'
import Payroll from './pages/Payroll'
import Insurance from './pages/Insurance'
import Changes from './pages/Changes'
import Deadlines from './pages/Deadlines'
import Exports from './pages/Exports'
import Settlements from './pages/Settlements'
import Approvals from './pages/Approvals'
import ChangeHistory from './pages/History'
import Board from './pages/Board'
import Notifications from './pages/Notifications'
import { Users, AuditLogs, SystemErrors, Departments, Retention } from './pages/Admin'

// 모든 화면: 경로 → [이름, 기능 코드, 화면, 아이콘]. 역할마다 보이는 메뉴는 roles.js 의 MENU 가 정한다
const SCREENS = {
  '/': ['현황 대시보드', 'FN-08', Dashboard, LayoutDashboard],
  '/participants': ['참여자 관리', 'FN-01', Participants, UsersIcon],
  '/submissions': ['부서 제출 포털', 'FN-09', Submissions, Send],
  '/approvals': ['부서장 승인함', 'FN-10', Approvals, ClipboardCheck],
  '/ingest': ['엑셀 취합', 'FN-02', Ingest, FileSpreadsheet],
  '/validation': ['검증 오류', 'FN-05', Validation, TriangleAlert],
  '/changes': ['전월 대비 변경', 'FN-11', Changes, GitCompare],
  '/history': ['변경·감사 이력', 'FN-11', ChangeHistory, History],
  '/payroll': ['인건비 계산', 'FN-03', Payroll, Calculator],
  '/settlements': ['중도 입·퇴사 정산', 'FN-14', Settlements, Wallet],
  '/insurance': ['4대보험 귀속', 'FN-04', Insurance, ShieldCheck],
  '/board': ['제출 현황판', 'FN-15', Board, ListChecks],
  '/exports': ['제출 양식 출력', 'FN-07·16', Exports, FileDown],
  '/deadlines': ['마감·독촉', 'FN-15', Deadlines, CalendarClock],
  '/admin/users': ['계정·권한', 'NFR-09', Users, UserCog],
  '/admin/departments': ['부서 관리', '', Departments, Building2],
  '/admin/audit': ['감사 로그', 'NFR-10', AuditLogs, ScrollText],
  '/admin/errors': ['오류 이력', 'NFR-18', SystemErrors, ShieldAlert],
  '/admin/retention': ['개인정보 파기', 'NFR-08', Retention, Trash2],
}
// 역할의 사이드바 묶음: [묶음 이름, [[경로, 이름, 코드, 화면, 아이콘], ...]]
const navOf = (role) => menuOf(role).map(([g, paths]) => [g, paths.map((to) => {
  const [label, code, C, I] = SCREENS[to]
  return [to, LABEL_FOR[role]?.[to] ?? label, code, C, I]
})])

// 이 역할에 없는 화면 주소로 직접 들어오면 안내한 뒤 처음 화면으로 보낸다
function Denied({ home }) {
  return <Navigate to={home} replace state={{ denied: true }} />
}

// 화면 하나에서 오류가 나도 앱 전체가 하얗게 죽지 않도록 화면 단위로 막는다
class PageBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error) { console.error(error) }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="card" style={{ marginTop: 24 }}>
        <div className="empty">
          <div className="empty-icon"><TriangleAlert size={24} /></div>
          <b>이 화면을 표시하는 중 문제가 생겼습니다.</b>
          <span>서버 응답 형식이 예상과 다를 수 있습니다. 다른 메뉴는 그대로 쓸 수 있습니다.</span>
          <button className="btn" style={{ marginTop: 12 }} onClick={() => this.setState({ error: null })}>다시 시도</button>
        </div>
      </div>
    )
  }
}

const NARROW = '(max-width: 1279px)'

const STEPS = [
  ['취합', '부서별 엑셀 취합', '부서마다 올린 참여자 명부와 출근부를 하나의 표로 모읍니다.', ['부서 제출 파일 확인', '시트·열 이름 맞추기', '참여자별로 행 합치기']],
  ['검증', '오류 자동 검증', '주민번호·계좌·근무일이 맞지 않는 행을 찾아 담당자에게 알립니다.', ['주민번호 형식 확인', '계좌번호·예금주 대조', '근무일 범위 확인']],
  ['계산', '인건비 계산', '근무일과 단가로 인건비를 계산하고, 금액마다 계산 근거를 남깁니다.', ['근무일 × 일 단가', '주휴·초과근무 반영', '계산 근거 기록']],
  ['귀속', '4대보험 귀속', '사업별 4대보험 부담분을 나눠 예산 항목에 귀속합니다.', ['국민연금·건강보험 산정', '고용·산재보험 산정', '사업별 예산 항목 귀속']],
  ['출력', '지급·제출 양식', '지급 명세와 기관 제출 양식을 바로 내려받을 수 있게 만듭니다.', ['지급 명세서 만들기', '기관 제출 양식 만들기', '담당자 확인 요청']],
]
const STEP_MS = 3600
const CITY_HALL = '52789 경상남도 진주시 동진로 155 (상대동)'


// 남강유등축제처럼 강 위에 유등이 늘 몇 개 떠서 흘러가고, 마우스가 강 위를 지나가면 더 띄운다
const LANTERN_AMBIENT = 12 // 가만히 있을 때 떠 있는 개수
const LANTERN_MAX = 26
function Lanterns() {
  const box = useRef(null)
  const [list, setList] = useState([])
  useEffect(() => {
    const hero = box.current?.parentElement
    if (!hero || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let id = 0
    let last = { t: 0, x: -999 }
    // 물결(viewBox y 192~228) 위 화면 좌표. 그림이 안 보이면(낮은 화면) null
    const water = () => {
      const scape = hero.querySelector('.auth-scape')
      if (!scape || !scape.getClientRects().length) return null
      const s = scape.getBoundingClientRect()
      const h = hero.getBoundingClientRect()
      return { s, h, k: Math.min(s.width / 800, s.height / 230) }
    }
    // x는 hero 기준. delay(초, 음수)를 주면 이미 흘러가던 중인 유등으로 시작한다
    const add = (w, x, { cap = LANTERN_MAX, delay = 0 } = {}) => {
      const t = 9 + Math.random() * 5
      const l = { id: ++id, x, y: w.s.bottom - w.h.top - w.k * (8 + Math.random() * 28), z: 0.75 + Math.random() * 0.45, t, d: delay }
      setList((a) => (a.length >= cap ? (cap === LANTERN_MAX ? [...a.slice(1), l] : a) : [...a, l]))
    }
    const ambient = (delay) => { const w = water(); if (w) add(w, Math.random() * (w.h.width + 200), { cap: LANTERN_AMBIENT, delay }) }
    for (let n = 0; n < LANTERN_AMBIENT * 0.7; n++) ambient(-Math.random() * 8)
    const every = setInterval(() => ambient(0), 950)
    const move = (e) => {
      const w = water()
      if (!w || e.clientY < w.s.bottom - w.k * 80 || e.clientY > w.s.bottom) return
      const now = performance.now()
      if (now - last.t < 140 || Math.abs(e.clientX - last.x) < 22) return
      last = { t: now, x: e.clientX }
      add(w, e.clientX - w.h.left + (Math.random() - 0.5) * 16)
    }
    hero.addEventListener('pointermove', move)
    return () => { hero.removeEventListener('pointermove', move); clearInterval(every); setList([]) }
  }, [])
  return <div ref={box} className="lanterns" aria-hidden="true">{list.map((l) => <span key={l.id} onAnimationEnd={(e) => { if (e.target === e.currentTarget) setList((a) => a.filter((v) => v.id !== l.id)) }} style={{ left: l.x, top: l.y, '--z': l.z, animationDuration: `${l.t}s`, animationDelay: `${l.d}s` }}><i /></span>)}</div>
}

// 로그인 화면 왼쪽: 월 마감 5단계를 차례로 보여 주고, 마우스를 올리거나 누르면 그 단계에 멈춘다
function AuthSteps() {
  const [i, setI] = useState(0)
  const [hold, setHold] = useState(false)
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  useEffect(() => {
    if (hold || still) return
    const t = setTimeout(() => setI((n) => (n + 1) % STEPS.length), STEP_MS)
    return () => clearTimeout(t)
  }, [i, hold, still])
  const [k, title, text, todo] = STEPS[i]
  return (
    <div className={'auth-steps' + (hold || still ? ' hold' : '')} onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
      <ol>
        {STEPS.map(([k], n) => (
          <li key={k} className={n === i ? 'on' : n < i ? 'done' : ''}>
            <button type="button" aria-pressed={n === i} onClick={() => setI(n)} onPointerEnter={() => setI(n)}>
              <span className="bar" key={n === i ? `${i}-${hold}` : 'x'} aria-hidden="true" />
              <span className="num">{String(n + 1).padStart(2, '0')}</span>
              <span className="lbl">{k}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="auth-agent">
        <span className="dot" aria-hidden="true" />
        <div key={i}>
          <b>{k} 에이전트<span>{title}</span></b><p>{text}</p>
          <ul className="auth-todo">{todo.map((t, n) => <li key={t} style={{ '--d': `${0.35 + n * 0.75}s` }}><CheckCircle2 size={15} />{t}</li>)}</ul>
        </div>
      </div>
    </div>
  )
}

// 모든 화면 맨 아래 저작권·이용 안내
// 자리 비움 화면: 일정 시간 작동이 없거나 상단 버튼을 누르면 개인정보가 보이지 않게 화면을 가린다
const IDLE_MIN = 5
const ACTIVITY = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']

// 가린 상태는 이 탭 세션에 저장해 새로고침해도 풀리지 않는다. '업무로 돌아가기'를 눌러야만 풀린다 (로그아웃하면 지운다)
const LOCK_KEY = 'privacy-lock'
const readLock = () => { try { return JSON.parse(sessionStorage.getItem(LOCK_KEY)) || null } catch { return null } }
const clearLock = () => sessionStorage.removeItem(LOCK_KEY)
function usePrivacy() {
  const [lock, setLockState] = useState(readLock) // { at, idle }
  const setLock = useCallback((next) => setLockState((l) => {
    const v = typeof next === 'function' ? next(l) : next
    if (v) sessionStorage.setItem(LOCK_KEY, JSON.stringify(v))
    else clearLock()
    return v
  }), [])
  useEffect(() => {
    let last = Date.now()
    const on = () => { last = Date.now() }
    ACTIVITY.forEach((e) => window.addEventListener(e, on, { passive: true, capture: true }))
    const t = setInterval(() => { if (Date.now() - last >= IDLE_MIN * 60000) setLock((l) => l || { at: last + IDLE_MIN * 60000, idle: true }) }, 10000)
    // 다른 탭에서 같은 세션 저장소를 쓰지는 않지만, 이 탭에서 저장값이 지워지면(로그아웃) 따라간다
    return () => { clearInterval(t); ACTIVITY.forEach((e) => window.removeEventListener(e, on, { capture: true })) }
  }, [setLock])
  return [lock, setLock]
}

// 뒤의 업무 화면은 그대로 둔 채(입력 중이던 내용 유지) 덮개로 흐리고, 조작·포커스·스크린리더를 막는다
function Privacy({ user, lock, onBack }) {
  const [now, setNow] = useState(() => new Date())
  const box = useRef(null)
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t) }, [])
  useEffect(() => {
    const prev = document.activeElement
    const back = () => box.current?.querySelector('.privacy-back')
    // 뒤 화면(열린 창·토스트 포함, 나중에 붙는 것까지)은 inert + aria-hidden
    const hide = (e) => { if (e !== box.current && e.nodeType === 1 && e.tagName !== 'SCRIPT') { e.inert = true; e.setAttribute('aria-hidden', 'true') } }
    const show = (e) => { if (e.nodeType === 1) { e.inert = false; e.removeAttribute('aria-hidden') } }
    ;[...document.body.children].forEach(hide)
    const mo = new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach(hide)))
    mo.observe(document.body, { childList: true })
    // 키보드는 자리 비움 카드 안에서만: Tab은 '업무로 돌아가기'에 머물고, 뒤 화면의 단축키(Esc로 창 닫기, Ctrl K 등)는 받지 않는다
    const key = (e) => {
      if (e.key === 'Tab') { e.preventDefault(); back()?.focus() }
      e.stopPropagation() // '업무로 돌아가기' 위의 Enter·Space 는 기본 동작이라 그대로 눌린다
    }
    const keep = (e) => { if (!box.current?.contains(e.target)) back()?.focus() }
    window.addEventListener('keydown', key, true)
    document.addEventListener('focusin', keep, true)
    back()?.focus()
    return () => {
      mo.disconnect()
      window.removeEventListener('keydown', key, true)
      document.removeEventListener('focusin', keep, true)
      ;[...document.body.children].forEach(show)
      prev?.focus?.({ preventScroll: true })
    }
  }, [])
  const mins = Math.floor((now - lock.at) / 60000)
  return createPortal(
    <div className="privacy" ref={box} role="dialog" aria-modal="true" aria-labelledby="privacy-title" aria-describedby="privacy-hint">
      <div className="privacy-col">
        <time className="privacy-clock" dateTime={now.toISOString()}>{now.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })}</time>
        <p className="privacy-date">{now.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' })}</p>
        <div className="privacy-user"><RoleAvatar role={user.role} size={21} /><div><b id="privacy-title">{displayName(user.name)}</b><small>{ROLE[user.role]}</small></div></div>
        <span className="privacy-pill"><EyeOff size={14} aria-hidden="true" />{lock.idle ? `${IDLE_MIN}분 동안 작업이 없어 화면을 가렸습니다` : '자리 비움'} · {mins < 1 ? '방금' : `${mins}분 전부터`}</span>
        <button type="button" className="btn primary privacy-back" onClick={onBack}>업무로 돌아가기</button>
        <p className="privacy-hint" id="privacy-hint">개인정보 보호를 위해 내용을 가렸습니다. 돌아가면 보던 화면 그대로 이어집니다.</p>
        <p className="city-tag">진주시 · 행정 구조대</p>
      </div>
    </div>,
    document.body,
  )
}

function Footer() {
  return (
    <footer className="foot">
      <span>© {new Date().getFullYear()} 행정 구조대. All rights reserved.</span>
      <span>진주시 협약 과제 · 내부 업무용 시스템 · 개인정보 무단 열람·유출 금지</span>
    </footer>
  )
}

function Login({ onLogin }) {
  const [v, setV] = useState({ username: '', password: '' })
  const [show, setShow] = useState(false)
  const [caps, setCaps] = useState(false)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    if (!v.username.trim() || !v.password) return setError(new Error('아이디와 비밀번호를 입력하세요.'))
    setBusy(true)
    setError(null)
    try {
      const r = await api.post('/api/auth/login', { ...v, username: v.username.trim() })
      setToken(r.token)
      onLogin(r.user)
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }
  // 마우스 위치를 CSS 변수로 넘겨 배경 불빛이 따라오게 한다
  const follow = (e) => {
    const el = e.currentTarget
    el.style.setProperty('--gx', `${e.clientX}px`)
    el.style.setProperty('--gy', `${e.clientY}px`)
  }
  return (
    <div className="auth" onPointerMove={follow}>
      <div className="auth-notice"><ShieldCheck size={14} />진주시 내부 행정업무 시스템 · 인가된 담당자만 이용할 수 있습니다</div>
      <div className="auth-light" aria-hidden="true" />
      <aside className="auth-hero">
        <div className="auth-hero-main">
          <div className="auth-brand"><span className="tile"><img src="/jinju-logo.png" alt="진주시" width="72" height="53" /></span><div><b>행정 구조대</b><small>진주시 통합 행정 시스템</small></div></div>
          <div className="auth-eyebrow">AI 에이전트와 함께하는 진주시 인건비 정산</div>
          <h2>흩어진 행정 자료를<br />한 화면에서 검증하고 마감합니다.</h2>
          <p>참여자 관리부터 인건비 계산, 4대보험 귀속, 제출 양식 출력까지 월 마감 전 과정을 에이전트가 함께 처리합니다.</p>
          <AuthSteps />
        </div>
        <p className="auth-city">진주시청 · {CITY_HALL}</p>
        <JinjuScape />
        <Lanterns />
      </aside>
      <div className="auth-form">
        <form onSubmit={submit} onKeyDown={(e) => { if (composing(e)) e.preventDefault() }}>
          <div className="auth-org">
            <img src="/jinju-logo.png" alt="참진주 진주시" width="72" height="53" />
            <span className="sep" aria-hidden="true" />
            <img className="slogan-img" src="/jinju-slogan.png" alt="부강한 진주 행복한 시민" width="218" height="28" />
          </div>
          <h1>행정 구조대 로그인</h1>
          <p>진주시 업무 담당자 전용입니다.<br />발급받은 계정으로 로그인하세요.</p>
          <ErrorBox error={error} />
          <div className="form">
            <label className="field"><span>아이디</span><input className="input" autoFocus autoComplete="username" required value={v.username} onChange={(e) => setV({ ...v, username: e.target.value })} /></label>
            <label className="field"><span>비밀번호</span>
              <div className="pw">
                <input className="input" type={show ? 'text' : 'password'} autoComplete="current-password" required value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} onKeyDown={(e) => setCaps(e.getModifierState('CapsLock'))} onKeyUp={(e) => setCaps(e.getModifierState('CapsLock'))} onBlur={() => setCaps(false)} aria-describedby={caps ? 'caps' : undefined} />
                <button type="button" className="icon-btn" style={{ width: 36, height: 36 }} onClick={() => setShow(!show)} aria-label={show ? '비밀번호 숨기기' : '비밀번호 보기'}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>
              </div>
              {caps && <small id="caps" className="caps"><TriangleAlert size={13} />Caps Lock이 켜져 있습니다</small>}
            </label>
            <button className="btn primary" style={{ height: 48, marginTop: 8 }} disabled={busy}>{busy && <Loader2 size={16} className="spin" />}{busy ? '로그인 중…' : '로그인'}</button>
          </div>
          <p className="auth-help">계정이 없거나 잠겼다면 시스템 관리자에게 문의하세요.</p>
          <div className="auth-secure"><ShieldAlert size={15} /><p>인가된 진주시 업무 담당자만 사용할 수 있습니다. 모든 접속·열람 기록이 저장되며, 개인정보를 무단으로 열람·유출하면 관계 법령에 따라 처벌받을 수 있습니다.</p></div>
        </form>
        <Footer />
      </div>
    </div>
  )
}

// 새로고침 때 계정을 확인하는 동안의 첫 화면. index.html 의 같은 모양(.boot, 스타일도 거기)을 이어받고, 오래 걸리면 지금 하는 일을 바꿔 알린다
const BOOT_MSG = [[0, '불러오는 중입니다'], [900, '계정을 확인하고 있습니다'], [2200, '담당 범위와 권한을 불러오고 있습니다'], [5000, '서버 응답이 늦습니다. 잠시만 기다려 주세요']]
const BOOT_TIMEOUT = 15000
// 서버가 잠깐 안 될 때 로그인을 풀어 버리지 않고, 다시 시도하거나 로그인 화면으로 갈지 고르게 한다
function Boot({ error, onRetry, onLogin }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (error) return
    const ts = BOOT_MSG.slice(1).map(([ms], k) => setTimeout(() => setI(k + 1), ms))
    return () => ts.forEach(clearTimeout)
  }, [error])
  useEffect(() => {
    if (!error) return
    window.addEventListener('online', onRetry) // 인터넷이 다시 연결되면 저절로 다시 시도
    return () => window.removeEventListener('online', onRetry)
  }, [error, onRetry])
  return (
    <div className="boot shown" role={error ? 'alert' : 'status'} aria-live="polite">
      <div className="boot-card">
        <span className="boot-tile"><img src="/jinju-logo.png" alt="진주시" width="56" height="41" /></span>
        <b>행정 구조대</b><small>진주시 통합 행정 시스템</small>
        {error ? (
          <div className="boot-err">
            <p><TriangleAlert size={15} />서버에 연결하지 못했습니다</p>
            <small>{navigator.onLine === false ? '인터넷 연결이 끊겨 있습니다. 연결되면 저절로 다시 시도합니다.' : '잠시 뒤 다시 시도해 주세요. 계속되면 시스템 관리자에게 문의하세요.'}</small>
            <div className="boot-actions">
              <button className="btn primary" onClick={onRetry} autoFocus><RotateCw size={15} />다시 시도</button>
              <button className="btn ghost" onClick={onLogin}>로그인 화면으로</button>
            </div>
          </div>
        ) : (
          <>
            <div className="boot-bar" aria-hidden="true"><i /></div>
            <p className="boot-msg"><span key={i}>{BOOT_MSG[i][1]}</span></p>
          </>
        )}
      </div>
      <p className="boot-foot">진주시청 · 52789 경상남도 진주시 동진로 155</p>
    </div>
  )
}

// 사이드바 사용자 카드를 누르면 여는 내 계정 정보. 담당 범위는 코드 대신 사업·부서 이름으로 보여 준다
function Account({ user, menus, onClose }) {
  const names = useDeptNames()
  const scopes = user.scopes ?? []
  const scopeText = (sc) => `${sc.project_code ? projName(names, sc.project_code) : '전체 사업'} · ${sc.department_code ? names?.get(sc.department_code) ?? sc.department_code : '전체 부서'}`
  const state = user.locked ? ['잠김', 'bad'] : user.is_active === false ? ['사용 중지', 'bad'] : ['사용 중', 'ok']
  const rows = [
    ['아이디', user.username],
    ['역할', ROLE[user.role] ?? user.role],
    ['담당 범위', scopes.length ? scopes.map((sc, k) => <span key={k} className="badge">{scopeText(sc)}</span>) : <span className="badge">전체 사업 · 전체 부서</span>],
    user.pii_access !== undefined && ['개인정보 출력', user.pii_access ? '허용 · 주민번호 조회·출력 가능' : '없음'],
    ["계정 상태", <span key="st" className={`acct-state ${state[1]}`}>{state[0]}</span>],
    ['볼 수 있는 메뉴', `${menus}개`],
  ].filter((r) => r && r[1] !== undefined && r[1] !== null)
  // 화면 가리기·비밀번호 변경·로그아웃은 사이드바·상단에 이미 있어 여기선 정보만 보여 준다
  return (
    <Modal title="내 계정" onClose={onClose}>
      <div className="acct-head">
        <RoleAvatar role={user.role} size={24} />
        <div><b>{displayName(user.name)}</b><small>{ROLE[user.role] ?? user.role}</small></div>
        <p className="city-tag">진주시 · 행정 구조대</p>
      </div>
      <dl className="acct">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </Modal>
  )
}

function ChangePassword({ forced, onDone, onClose }) {
  return (
    <FormModal
      title={forced ? '비밀번호를 변경해 주세요' : '비밀번호 변경'}
      intro={forced ? '관리자가 만든 비밀번호는 변경한 뒤에 사용할 수 있습니다.' : '변경하면 다른 기기의 로그인은 종료됩니다.'}
      fields={[
        { name: 'current_password', label: '현재 비밀번호', type: 'password', required: true, maxLength: 128 },
        { name: 'new_password', label: '새 비밀번호', type: 'password', required: true, hint: '8자 이상 128자 이하', maxLength: 128,
          validate: (v, all) => (v.length < 8 ? '8자 이상 입력하세요.' : v === all.current_password ? '현재 비밀번호와 다른 비밀번호를 입력하세요.' : null) },
      ]}
      submitLabel="변경"
      onSubmit={async (v) => { await api.post('/api/auth/password', v); onDone(); return '비밀번호를 변경했습니다.' }}
      onClose={onClose}
    />
  )
}

// 모든 화면이 공유하는 사업·부서·업무월
function ContextBar() {
  const { user, scope, setScope, scopeLock } = useApp()
  const { data: all } = useApi('/api/departments')
  const names = useDeptNames()
  // 부서 담당자·부서장은 계정에 지정된 자기 부서만 고를 수 있다 (다른 부서는 목록에도 내지 않는다)
  const dept = isDeptRole(user.role)
  const own = ownScope(user)
  const depts = dept ? (all || []).filter((d) => own.some((o) => o.department_code === d.department_code && (!o.project_code || o.project_code === d.project_code))) : all
  const projects = dept
    ? [...new Set([...own.map((o) => o.project_code).filter(Boolean), ...(depts || []).map((d) => d.project_code)])].sort()
    : [...new Set([...(names?.projects?.list || []).map((p) => p.project_code), ...(depts || []).map((d) => d.project_code)])].sort()
  const deptOpts = (depts || []).filter((d) => d.project_code === scope.project_code)
  // 맡은 사업이 하나뿐이면 고를 필요 없이 바로 선택한다
  useEffect(() => {
    if (!scope.project_code && projects.length === 1) setScope({ ...scope, project_code: projects[0], department_code: '' })
  }, [projects.length]) // eslint-disable-line react-hooks/exhaustive-deps
  // 부서 역할: 고른 사업·부서가 자기 범위 밖이면(다른 계정으로 쓰던 저장값 등) 자기 부서로 되돌리고, 부서가 하나면 바로 고른다
  useEffect(() => {
    if (!dept || !own.length) return
    const ok = own.some((o) => o.department_code === scope.department_code && (!o.project_code || o.project_code === scope.project_code))
    if (ok) return
    const first = own.find((o) => !scope.project_code || !o.project_code || o.project_code === scope.project_code) || own[0]
    setScope({ ...scope, project_code: first.project_code || scope.project_code, department_code: first.department_code })
  }, [dept, own.length, scope.project_code, scope.department_code]) // eslint-disable-line react-hooks/exhaustive-deps
  // 부서 역할이 아닌 계정: 다른 계정으로 고른 사업·부서가 남아 있는데 지금 계정이 볼 수 없으면 되돌린다.
  // (부서 역할은 위에서 자기 부서로 맞추므로 여기서는 건드리지 않는다)
  // 사업·부서 목록을 둘 다 불러온 뒤에만 판단한다(불러오는 중이거나 실패했을 때는 그대로 둔다).
  useEffect(() => {
    if (dept || !depts || !names) return
    if (scope.project_code && !projects.includes(scope.project_code)) {
      setScope({ ...scope, project_code: projects.length === 1 ? projects[0] : '', department_code: '' })
    } else if (scope.department_code && !deptOpts.some((d) => d.department_code === scope.department_code)) {
      setScope({ ...scope, department_code: '' })
    }
  }, [dept, depts, names, scope.project_code, scope.department_code]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="ctx" role="group" aria-label="조회 범위" title={scopeLock || undefined}>
      <div className="ctx-item">
        <label htmlFor="ctx-p">사업</label>
        <select id="ctx-p" value={scope.project_code} disabled={!!scopeLock} title={scope.project_code ? projName(names, scope.project_code) : '전체'}
          onChange={(e) => setScope({ ...scope, project_code: e.target.value, department_code: '' })}>
          {!dept && <option value="">전체</option>}
          {/* 저장돼 있던 사업이 목록에 없어도 사라지지 않게 */}
          {scope.project_code && !projects.includes(scope.project_code) && <option value={scope.project_code}>{projName(names, scope.project_code)}</option>}
          {projects.map((p) => <option key={p} value={p}>{projName(names, p)}</option>)}
        </select>
      </div>
      <span className="ctx-sep" />
      <div className="ctx-item">
        <label htmlFor="ctx-d">부서</label>
        <select id="ctx-d" value={scope.department_code} title={scope.department_code ? names?.get(scope.department_code) ?? scope.department_code : '전체'} onChange={(e) => setScope({ ...scope, department_code: e.target.value })} disabled={!scope.project_code || !!scopeLock}>
          {!dept && <option value="">전체</option>}
          {/* 부서 목록을 아직 못 불러왔어도 고정된 자기 부서는 보이게 */}
          {dept && scope.department_code && !deptOpts.some((d) => d.department_code === scope.department_code) && <option value={scope.department_code}>{names?.get(scope.department_code) ?? scope.department_code}</option>}
          {deptOpts.map((d) => <option key={d.department_code} value={d.department_code}>{d.department_name}</option>)}
        </select>
      </div>
      <span className="ctx-sep" />
      <div className="ctx-item">
        <label htmlFor="ctx-m">업무월</label>
        <input id="ctx-m" type="month" disabled={!!scopeLock} value={scope.work_month} onChange={(e) => setScope({ ...scope, work_month: e.target.value || defaultWorkMonth() })} />
      </div>
    </div>
  )
}

// ⌘K / Ctrl+K 로 여는 메뉴 검색
// 검색어가 없을 때 위에 띄우는 추천 할 일 (마감을 막는 일부터)
// 역할마다 할 일이 달라 추천도 다르다. 메뉴에 없는 화면은 추천하지 않는다
const SUGGEST = [
  ['/validation', '반영을 막는 검증 오류 해결', '', null, TriangleAlert, '추천', [OFFICER, ADMIN]],
  ['/changes?field=bank_account&confirmed=false', '지급을 막는 계좌 변경 확인', '', null, Wallet, '추천', [OFFICER, ADMIN]],
  ['/payroll?tab=people', '재계산이 필요한 급여 보기', '', null, Calculator, '추천', [OFFICER, ADMIN]],
  ['/board', '부서별 제출 현황 확인', '', null, ListChecks, '추천', [OFFICER, ADMIN]],
  ['/submissions', '이번 달 우리 부서 자료 제출', '', null, Send, '추천', [STAFF]],
  ['/approvals', '승인을 기다리는 제출 검토', '', null, ClipboardCheck, '추천', [HEAD, ADMIN]],
]

function Palette({ items, role, onClose }) {
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const hits = items.filter(([, label, code, , , g]) => !q || `${label} ${code} ${g}`.toLowerCase().includes(q.toLowerCase()))
  const list = q ? hits : [...SUGGEST.filter(([to, , , , , , roles]) => roles.includes(role) && items.some(([t]) => t === to.split('?')[0])), ...hits]
  const go = (it) => { if (it) { nav(it[0]); onClose() } }
  const key = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setI((i + 1) % Math.max(list.length, 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setI((i - 1 + list.length) % Math.max(list.length, 1)) }
    else if (e.key === 'Enter') { if (!composing(e)) go(list[i]) }
    else if (e.key === 'Escape') onClose()
  }
  return (
    <div className="overlay palette-wrap" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-label="메뉴 검색">
        <div className="palette-input"><Search size={18} /><input autoFocus placeholder="메뉴나 할 일로 이동 (예: 인건비, 계좌 변경)" value={q} onChange={(e) => { setQ(e.target.value); setI(0) }} onKeyDown={key} /></div>
        <div className="palette-list" role="listbox">
          {!list.length && <div className="empty" style={{ padding: 24 }}>일치하는 메뉴가 없습니다.</div>}
          {list.map((it, n) => {
            const [to, label, , , I, g] = it
            return (
              <div key={to + label} role="option" aria-selected={n === i} className={`palette-item${n === i ? ' on' : ''}`} onMouseEnter={() => setI(n)} onClick={() => go(it)}>
                <I size={17} /><span>{label}</span><span className={`group${g === '추천' ? ' tip' : ''}`}>{g}</span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function Shell({ user, logout, setUser }) {
  const [pw, setPw] = useState(false)
  const [acct, setAcct] = useState(false)
  const [bye, setBye] = useState(false)
  const [pal, setPal] = useState(false)
  const [lock, setLock] = usePrivacy()
  // 직접 접거나 펼친 선택이 우선, 없으면 1280px 미만 화면에서 자동으로 접는다
  const [pref, setPref] = useState(() => localStorage.getItem('sidebar') || '')
  const [narrow, setNarrow] = useState(() => matchMedia(NARROW).matches)
  useEffect(() => { const m = matchMedia(NARROW); const on = () => setNarrow(m.matches); m.addEventListener('change', on); return () => m.removeEventListener('change', on) }, [])
  const collapsed = pref ? pref === 'collapsed' : narrow
  const loc = useLocation()
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const [intro, setIntro] = useState(() => !calm && !sessionStorage.getItem('intro'))
  const [tour, setTour] = useState(null)
  // 인트로가 끝난 뒤, 처음 보는 화면이면 투어를 띄운다
  useEffect(() => { if (!intro && !tourSeen(loc.pathname)) setTour(loc.pathname); else setTour(null) }, [loc.pathname, intro])
  const { data: unread } = useApi('/api/notifications/unread-count', { _: loc.pathname })
  const groups = useMemo(() => navOf(user.role), [user.role])
  const items = groups.flatMap(([g, list]) => list.map((it) => [...it, g]))
  const home = homeOf(user.role)
  // 권한 없는 화면 주소로 들어와 처음 화면으로 돌아왔으면 한 번 알린다 (안내 표시는 주소 기록에서 지운다)
  const { toast } = useApp()
  const nav = useNavigate()
  const told = useRef(null)
  useEffect(() => {
    if (!loc.state?.denied || told.current === loc.key) return
    told.current = loc.key
    toast(`그 화면은 ${ROLE[user.role] ?? '현재'} 계정으로 쓸 수 없어 처음 화면(${LABEL_FOR[user.role]?.[home] ?? SCREENS[home]?.[0] ?? '알림'})으로 이동했습니다.`, 'error')
    nav(loc.pathname + loc.search, { replace: true, state: null })
  }, [loc.key]) // eslint-disable-line react-hooks/exhaustive-deps
  const cur = items.find(([to]) => to === loc.pathname) || (loc.pathname === '/notifications' && ['', '알림', '', null, Bell, '내 알림'])

  // 메뉴는 묶음 이름만 보이고, 누르면 펼친다. 지금 화면이 속한 묶음은 자동으로 펼친다
  const [opened, setOpened] = useState(() => new Set(JSON.parse(localStorage.getItem('nav-open') || '[]')))
  const saveOpen = (n) => { localStorage.setItem('nav-open', JSON.stringify([...n])); setOpened(n) }
  const curGroup = cur?.[5]
  useEffect(() => { if (curGroup && !opened.has(curGroup)) saveOpen(new Set([...opened, curGroup])) }, [curGroup]) // eslint-disable-line react-hooks/exhaustive-deps
  // 아이콘만 보일 때, 올린(또는 포커스한) 항목 이름을 오른쪽에 바로 띄운다
  const [tip, setTip] = useState(null)
  const onTip = (e) => {
    const el = collapsed && e.target.closest?.('[data-tip]')
    if (!el) return setTip(null)
    const r = el.getBoundingClientRect()
    setTip({ text: el.dataset.tip, sub: el.dataset.tipSub, x: r.right + 12, y: r.top + r.height / 2 })
  }
  const flip = (g) => { const n = new Set(opened); if (n.has(g)) n.delete(g); else n.add(g); saveOpen(n) }

  // 탭 제목에 화면 이름과 안 읽은 알림 수를 보여준다
  const n = unread?.count || 0
  useEffect(() => { document.title = lock ? '자리 비움 · 행정 구조대' : `${n ? `(${n > 99 ? '99+' : n}) ` : ''}${cur ? `${cur[1]} · ` : ''}행정 구조대 · 진주시` }, [cur?.[1], n, !lock]) // eslint-disable-line react-hooks/exhaustive-deps
  // 내용을 내리면 상단 바에 그림자를 깐다
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(scrollY > 4)
    on()
    addEventListener('scroll', on, { passive: true })
    return () => removeEventListener('scroll', on)
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPal((p) => !p) }
      // '/'로 표 검색창에 바로 들어간다 (입력 중이면 그대로 둔다)
      else if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.target.closest('input, textarea, select, [contenteditable]')) {
        const s = document.querySelector('.content .table-tools input')
        if (s) { e.preventDefault(); s.focus(); s.select() }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // 카드 하이라이트가 마우스를 따라가도록 위치를 CSS 변수로 넘긴다
  useEffect(() => {
    const move = (e) => {
      const c = e.target.closest?.('.card')
      if (!c) return
      const r = c.getBoundingClientRect()
      c.style.setProperty('--mx', `${e.clientX - r.left}px`)
      c.style.setProperty('--my', `${e.clientY - r.top}px`)
    }
    document.addEventListener('pointermove', move, { passive: true })
    return () => document.removeEventListener('pointermove', move)
  }, [])
  const toggle = () => { const v = collapsed ? 'open' : 'collapsed'; localStorage.setItem('sidebar', v); setPref(v) }
  const mac = /Mac/.test(navigator.platform)

  return (
    <div className={`shell${collapsed ? ' collapsed' : ''}`}>
      <aside className="sidebar" onMouseOver={onTip} onFocus={onTip} onMouseLeave={() => setTip(null)} onBlur={() => setTip(null)} onScroll={() => setTip(null)}>
        <button type="button" className="brand" onClick={toggle} data-tip="메뉴 펼치기" title={collapsed ? undefined : '메뉴 접기'} aria-expanded={!collapsed}><Logo /><span className="brand-text">행정 구조대<small>진주시 통합 행정 시스템</small></span></button>
        <nav className="nav" aria-label="주 메뉴">
          {groups.map(([g, list]) => {
            const open = collapsed || opened.has(g)
            return (
              <div key={g} className={`nav-sec${open ? ' open' : ''}`}>
                <button type="button" className="nav-group" onClick={() => flip(g)} aria-expanded={open} disabled={collapsed} aria-label={`${g} 메뉴 ${open ? '접기' : '펼치기'}`}>
                  <span>{g}</span><ChevronDown size={15} className="nav-chev" />
                </button>
                <div className="nav-items" inert={!open}>
                  <div>
                    {list.map(([to, label, , , I]) => (
                      <NavLink key={to} to={to} end={to === '/'} data-tip={label} aria-label={label}><I size={18} aria-hidden="true" /><span>{label}</span></NavLink>
                    ))}
                  </div>
                </div>
              </div>
            )
          })}
        </nav>
        <div className="sidebar-foot">
          <button type="button" className="user-card" onClick={() => setAcct(true)} data-tip={displayName(user.name)} data-tip-sub={`${ROLE[user.role]} · 내 계정 보기`} aria-label={`${displayName(user.name)} · 내 계정 보기`}>
            <RoleAvatar role={user.role} size={16} />
            <div className="user-text"><b>{displayName(user.name)}</b><small>{ROLE[user.role]}</small></div>
            <ChevronRight size={15} className="user-go" aria-hidden="true" />
          </button>
          <button className="side-btn" onClick={() => setPw(true)} data-tip="비밀번호 변경" aria-label="비밀번호 변경"><KeyRound size={17} /><span>비밀번호 변경</span></button>
          <button className="side-btn" onClick={() => setBye(true)} data-tip="로그아웃" aria-label="로그아웃"><LogOut size={17} /><span>로그아웃</span></button>
          <button className="side-btn" onClick={toggle} data-tip="메뉴 펼치기" aria-label={collapsed ? '메뉴 펼치기' : '메뉴 접기'}>{collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}<span>메뉴 접기</span></button>
        </div>
      </aside>
      <div className="main">
        <header className={`topbar${scrolled ? ' scrolled' : ''}`}>
          <a className="org-mark" href="https://www.jinju.go.kr" target="_blank" rel="noreferrer" title="진주시청 누리집 (새 창)"><img src="/jinju-logo.png" alt="진주시" width="44" height="32" /></a>
          {cur && <div className="crumb">{cur[5]}<ChevronRight size={14} /><b>{cur[1]}</b></div>}
          <div className="spacer" />
          <ContextBar />
          <button className="kbd-btn" onClick={() => setPal(true)} aria-label={`메뉴 검색 (${mac ? '⌘' : 'Ctrl'} K)`}><Search size={15} /><span style={{ flex: 1, textAlign: 'left' }}>메뉴 검색</span><kbd>{mac ? <><Command size={11} />K</> : 'Ctrl K'}</kbd></button>
          {/* 아이콘 버튼은 한 묶음으로 두어 줄바꿈 때 따로 떨어지지 않게 한다 */}
          <div className="top-icons">
          <button className="icon-btn" onClick={() => { setPal(false); setLock({ at: Date.now(), idle: false }) }} aria-label="자리 비움 (화면 가리기)" title="자리 비움 · 화면 가리기"><EyeOff size={19} /></button>
          <button className="icon-btn" onClick={() => setTour(loc.pathname)} aria-label="이 화면 안내 보기" title="이 화면 안내 보기"><CircleHelp size={19} /></button>
          <NavLink to="/notifications" className="icon-btn" aria-label={`알림${unread?.count ? ` ${unread.count}건` : ''}`}>
            <Bell size={19} />{unread?.count > 0 && <span className="dot" key={unread.count}>{unread.count > 99 ? '99+' : unread.count}</span>}
          </NavLink>
          </div>
        </header>
        <main className="content" key={loc.pathname}>
          <PageBoundary key={loc.pathname}>
          <Routes>
            {items.map(([to, , , C]) => <Route key={to} path={to} element={<C />} />)}
            {/* 처음 화면이 대시보드가 아닌 역할은 '/'로 들어오면 안내 없이 처음 화면으로 */}
            {home !== '/' && <Route path="/" element={<Navigate to={home} replace />} />}
            {Object.keys(SCREENS).filter((to) => to !== '/' && !items.some(([t]) => t === to)).map((to) => <Route key={to} path={to} element={<Denied home={home} />} />)}
            <Route path="/notifications" element={<Notifications />} />
            <Route path="*" element={<Navigate to={home} replace />} />
          </Routes>
          </PageBoundary>
        </main>
        <Footer />
      </div>
      {tour && <Tour key={tour} path={tour} onDone={() => setTour(null)} />}
      {intro && <Intro user={user} onDone={() => { sessionStorage.setItem('intro', '1'); setIntro(false) }} />}
      {collapsed && tip && <div className="nav-tip" style={{ left: tip.x, top: tip.y }} aria-hidden="true">{tip.text}{tip.sub && <small>{tip.sub}</small>}</div>}
      {pal && <Palette items={items} role={user.role} onClose={() => setPal(false)} />}
      {lock && <Privacy user={user} lock={lock} onBack={() => setLock(null)} />}
      {acct && <Account user={user} menus={items.length} onClose={() => setAcct(false)} />}
      {bye && (
        <Modal title="로그아웃할까요?" onClose={() => setBye(false)} footer={<>
          <button className="btn" onClick={() => setBye(false)} autoFocus>취소</button>
          <button className="btn danger" onClick={logout}><LogOut size={16} />로그아웃</button>
        </>}>
          <p className="muted" style={{ margin: 0 }}>저장하지 않은 입력은 사라집니다. 다시 쓰려면 아이디와 비밀번호로 로그인해야 합니다.</p>
        </Modal>
      )}
      {pw && <ChangePassword onDone={() => setUser({ ...user, must_change_password: false })} onClose={() => setPw(false)} />}
    </div>
  )
}

export default function App() {
  const [user, setUser] = useState(null)
  const [booting, setBooting] = useState(!!getToken())
  const [toasts, setToasts] = useState([])
  const [scope, setScopeState] = useState(() => ({
    project_code: '', department_code: '', ...JSON.parse(localStorage.getItem('scope') || '{}'), work_month: defaultWorkMonth(),
  }))
  const setScope = (s) => { setScopeState(s); localStorage.setItem('scope', JSON.stringify({ project_code: s.project_code, department_code: s.department_code })) }

  // action: { label, run } 을 주면 알림 안에 버튼을 띄운다(예: 되돌리기). 누를 시간을 주려고 조금 더 오래 보여 준다.
  const toast = useCallback((msg, type, action) => {
    const id = Math.random()
    const close = () => setToasts((t) => t.filter((x) => x.id !== id))
    setToasts((t) => [...t, { id, msg, type, action: action && { ...action, run: () => { close(); action.run() } } }])
    setTimeout(close, action ? 8000 : 3500)
  }, [])

  const [bootErr, setBootErr] = useState(null)
  // 401·403만 로그인 만료로 보고, 서버·네트워크 오류나 응답 없음(15초)은 토큰을 지우지 않고 다시 시도를 묻는다
  const checkMe = useCallback(() => {
    setBootErr(null)
    setBooting(true)
    const late = new Promise((_, no) => setTimeout(() => no(new Error('timeout')), BOOT_TIMEOUT))
    Promise.race([api.get('/api/auth/me'), late])
      .then(setUser, (e) => { if (e?.status === 401 || e?.status === 403) setToken(null); else setBootErr(e) })
      .finally(() => setBooting(false))
  }, [])
  useEffect(() => {
    if (getToken()) checkMe()
    const expired = () => { clearLock(); setUser(null); toast('로그인이 만료되었습니다.', 'error') }
    window.addEventListener('auth:expired', expired)
    return () => window.removeEventListener('auth:expired', expired)
  }, [toast, checkMe])

  const logout = async () => {
    clearLock()
    await api.post('/api/auth/logout').catch(() => {})
    setToken(null)
    setUser(null)
  }

  // 편집 창이 열려 있는 동안 상단 범위를 잠근다 (값은 잠근 이유 문구)
  const [scopeLock, setScopeLock] = useState(null)
  const ctx = useMemo(() => ({ user, scope, setScope, toast, scopeLock, setScopeLock }), [user, scope, toast, scopeLock]) // eslint-disable-line react-hooks/exhaustive-deps

  let body
  if (booting || bootErr) body = <Boot key={bootErr ? 'err' : 'load'} error={bootErr} onRetry={checkMe} onLogin={() => { setToken(null); setBootErr(null) }} />
  else if (!user) body = <Login onLogin={setUser} />
  else if (user.must_change_password) body = <div className="auth" style={{ display: 'block' }}><ChangePassword forced onDone={() => setUser({ ...user, must_change_password: false })} onClose={logout} /></div>
  else body = <BrowserRouter><Shell user={user} logout={logout} setUser={setUser} /></BrowserRouter>

  return (
    <AppCtx.Provider value={ctx}>
      {body}
      <div className="toasts" aria-live="polite">{toasts.map((t) => <div key={t.id} className={`toast ${t.type || ''}`} role={t.type === 'error' ? 'alert' : 'status'}>{t.type === 'error' ? <XCircle size={18} /> : <CheckCircle2 size={18} />}<span>{t.msg}</span>{t.action && <button type="button" className="toast-act" onClick={t.action.run}>{t.action.label}</button>}</div>)}</div>
    </AppCtx.Provider>
  )
}
