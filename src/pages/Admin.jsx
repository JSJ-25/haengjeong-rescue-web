import { useState } from 'react'
import { Plus } from 'lucide-react'
import { api } from '../api'
import { Badge, Person, Card, PageHead, REASON, ROLE, Stat, Table, dt, num, useApi, useModal, useUrlState, resetDeptNames, useDeptNames, projName, LABEL, WORK_KIND, INSURANCE } from '../ui'
import { displayName } from '../names'
import { AUDIT_FIELD, AUDIT_VALUE } from '../auditLabels'

const ROLE_OPTS = Object.entries(ROLE)
// 목록에 이름이 있는 부서면 이름으로, 없으면(잘못 저장된 코드) 그렇다고 표시한다
const deptLabel = (names, code) => names?.get(code) ?? `${code}(목록에 없음)`
const showScopes = (sc, names) => (sc.length ? sc.map((s) => [s.project_code ? projName(names, s.project_code) : '전체', s.department_code && deptLabel(names, s.department_code)].filter(Boolean).join(' · ')).join(', ') : '전체')

// 담당 범위는 코드를 직접 치지 않고 사업·부서 목록에서 체크해서 고른다.
// 값 키: 'sc_all'(제한 없음), 'sc|사업코드|'(사업 전체), 'sc|사업코드|부서코드'(부서)
const scKey = (s) => `sc|${s.project_code || ''}|${s.department_code || ''}`
const scopeFields = (names, current = []) => {
  const projects = [...new Set([...(names?.projects?.list || []).map((p) => p.project_code), ...(names?.list || []).map((d) => d.project_code)])].sort()
  const fields = [
    { name: 'sc_all', label: '전체 사업·부서 (제한 없음)', type: 'checkbox', full: true },
    ...projects.flatMap((p) => [
      { name: scKey({ project_code: p }), label: `${projName(names, p)} · 사업 전체`, type: 'checkbox', full: true },
      ...(names?.list || []).filter((d) => d.project_code === p).map((d) => ({ name: scKey(d), label: `　└ ${d.department_name}`, type: 'checkbox' })),
    ]),
  ]
  // 이미 저장된 범위 중 목록에 없는 것(예: 잘못된 부서 코드)도 체크박스로 보여 줘서 지울 수 있게 한다
  const known = new Set(fields.map((f) => f.name))
  const unknown = current.filter((s) => !known.has(scKey(s)))
  return [...fields, ...unknown.map((s) => ({ name: scKey(s), label: `목록에 없는 범위: ${s.project_code || '전체'} · ${s.department_code || '사업 전체'}`, type: 'checkbox', full: true }))]
}
const scopeInitial = (scopes) => (scopes.length ? Object.fromEntries(scopes.map((s) => [scKey(s), true])) : { sc_all: true })
const readScopes = (v) => {
  if (v.sc_all) return []
  const picked = Object.keys(v).filter((k) => k.startsWith('sc|') && v[k]).map((k) => {
    const [, p, d] = k.split('|')
    return { project_code: p || null, department_code: d || null }
  })
  // 사업 전체를 골랐으면 그 사업의 부서 범위는 겹치므로 뺀다
  const whole = new Set(picked.filter((s) => !s.department_code).map((s) => s.project_code))
  const out = picked.filter((s) => !s.department_code || !whole.has(s.project_code))
  // 아무것도 고르지 않으면 서버는 '전체'로 본다. 실수로 모든 자료가 열리지 않게 직접 고르게 한다.
  if (!out.length) throw new Error('담당 범위를 하나 이상 고르세요. 제한 없이 모두 보게 하려면 "전체 사업·부서 (제한 없음)"을 체크하세요.')
  return out
}
const SCOPE_INTRO = '담당 범위: 사업 전체 또는 부서를 체크하세요. "전체 사업·부서"를 체크하면 다른 선택과 관계없이 모든 자료를 봅니다.'

export function Users() {
  const names = useDeptNames()
  const [modal, open] = useModal()
  const users = useApi('/api/users')

  const create = () => open({
    title: '계정 만들기', cols: true,
    intro: `처음 로그인할 때 비밀번호를 바꾸도록 요구됩니다.\n${SCOPE_INTRO}`,
    initial: { role: 'department_staff' },
    fields: [
      { name: 'username', label: '아이디', required: true }, { name: 'name', label: '이름', required: true },
      { name: 'password', label: '초기 비밀번호', type: 'password', required: true, hint: '8자 이상' },
      { name: 'role', label: '역할', type: 'select', required: true, options: ROLE_OPTS },
      { name: 'pii_access', label: '개인정보 출력 권한 (주민번호 조회·출력)', type: 'checkbox', full: true },
      ...scopeFields(names),
    ],
    onSubmit: async (v) => {
      await api.post('/api/users', { username: v.username, name: v.name, password: v.password, role: v.role, pii_access: !!v.pii_access, scopes: readScopes(v) })
      users.reload()
    },
  })

  const edit = (u) => {
    const unknown = scopeFields(names, u.scopes).filter((f) => f.label.startsWith('목록에 없는 범위'))
    open({
      title: <>{u.name} ({u.username})</>, cols: true,
      intro: [SCOPE_INTRO, unknown.length ? `목록에 없는 범위가 ${unknown.length}개 있습니다. 잘못 저장된 범위라면 체크를 풀고 맞는 부서를 고르세요.` : null].filter(Boolean).join('\n'),
      initial: { name: u.name, role: u.role, pii_access: u.pii_access, is_active: u.is_active, ...scopeInitial(u.scopes) },
      fields: [
        { name: 'name', label: '이름', maxLength: 50 }, { name: 'role', label: '역할', type: 'select', required: true, options: ROLE_OPTS },
        { name: 'password', label: '비밀번호 초기화', type: 'password', hint: '입력하면 다음 로그인 때 변경을 요구합니다.' },
        { name: 'pii_access', label: '개인정보 출력 권한', type: 'checkbox' },
        { name: 'is_active', label: '계정 사용', type: 'checkbox' },
        u.locked && { name: 'unlock', label: '잠금 해제', type: 'checkbox', full: true },
        ...scopeFields(names, u.scopes),
        { ...REASON, required: false },
      ],
      onSubmit: async (v) => {
        await api.patch(`/api/users/${u.id}`, {
          name: v.name, role: v.role, scopes: readScopes(v), pii_access: !!v.pii_access, is_active: !!v.is_active,
          password: v.password || null, locked: v.unlock ? false : null, reason: v.reason || null,
        })
        users.reload()
      },
    })
  }

  return (
    <>
      <PageHead tag="NFR-09" title="계정·권한" desc="역할과 사업·부서 범위로 볼 수 있는 자료가 정해집니다.">
        <button className="btn primary" onClick={create}><Plus size={16} />계정 만들기</button>
      </PageHead>
      <Card>
        {/* 행을 눌러 바로 수정 창이 열리면 권한을 잘못 바꾸기 쉬워, 수정은 버튼으로만 연다 */}
        <Table {...users} rows={users.data} columns={[
          { key: 'name', label: '이름', render: (r) => <Person name={r.name} role={r.role} /> },
          { key: 'username', label: '아이디', render: (r) => <span className="mono">{r.username}</span> },
          { key: 'role', label: '역할', render: (r) => ROLE[r.role] },
          { key: 'scopes', label: '범위', render: (r) => showScopes(r.scopes, names) },
          { key: 'pii', label: '개인정보', render: (r) => (r.pii_access ? <Badge v="needs_review">출력 가능</Badge> : '-') },
          { key: 's', label: '상태', render: (r) => (r.locked ? <Badge v="rejected">잠김</Badge> : r.is_active ? <Badge v="active">사용</Badge> : <Badge v="exited">중지</Badge>) },
          { key: 'a', label: '', sort: false, render: (r) => <button className="btn sm" onClick={() => edit(r)} aria-label={`${r.name} 계정 수정`}>수정</button> },
        ]} />
      </Card>
      {modal}
    </>
  )
}

export function Departments() {
  const [modal, open] = useModal()
  const list = useApi('/api/departments')
  const set = (d) => open({
    title: d ? '부서 이름 변경' : '부서 등록', initial: d || {},
    // 이름을 바꿀 때 코드를 고치면 다른 부서가 새로 생기므로 코드는 잠근다
    fields: [
      { name: 'project_code', label: '사업코드', required: true, disabled: !!d }, { name: 'department_code', label: '부서코드', required: true, disabled: !!d },
      { name: 'department_name', label: '부서 이름', required: true }, { ...REASON, required: false },
    ],
    onSubmit: async (v) => { await api.put(`/api/departments/${encodeURIComponent(v.project_code)}/${encodeURIComponent(v.department_code)}`, { name: v.department_name, reason: v.reason || null }); resetDeptNames(); list.reload() },
  })
  return (
    <>
      <PageHead title="부서 관리" desc="사업·부서 코드에 이름을 붙입니다. 상단 선택 목록에 쓰입니다."><button className="btn primary" onClick={() => set(null)}><Plus size={16} />부서 등록</button></PageHead>
      <Card>
        <Table {...list} rows={list.data} empty="등록된 부서가 없습니다." columns={[
          { key: 'project_code', label: '사업' }, { key: 'department_code', label: '부서코드', render: (r) => <span className="mono">{r.department_code}</span> },
          { key: 'department_name', label: '부서 이름', render: (r) => <b>{r.department_name}</b> },
          { key: 'a', label: '', sort: false, render: (r) => <button className="btn sm" onClick={() => set(r)} aria-label={`${r.department_name} 이름 변경`}>이름 변경</button> },
        ]} />
      </Card>
      {modal}
    </>
  )
}

// 감사 로그의 행위·대상 코드를 읽을 수 있는 이름으로 바꾼다. 목록에 없는 코드는 그대로 보여 준다.
const AUDIT_ACTION = {
  'attendance.create': '출결 입력', 'attendance.update': '출결 수정', 'change.confirm': '전월 대비 변경 확인', 'change.detect': '전월 대비 변경 감지',
  'deadline.create': '마감 일정 등록', 'deadline.update': '마감 일정 수정', 'agency_deadline.create': '기관 마감 등록',
  'export.file': '제출 양식 파일 생성', 'export_format.settings': '양식 설정 변경', 'ingest.cancel': '엑셀 반영 취소', 'ingest.commit': '엑셀 반영',
  'insurance.confirm': '4대보험 귀속 확정', 'insurance.reclassify': '4대보험 타 사업 분리', 'insurance.upload': '4대보험 고지 업로드', 'insurance.workplace': '사업장 연결 변경',
  'insurance_report.mark': '자격 신고 완료 표시', 'notification.read': '알림 읽음', 'ocr.original.read': '스캔 원본 열람', 'ocr.upload': '스캔 출석부 업로드',
  'participation.create': '참여자 등록', 'participation.exit': '퇴사 처리', 'participation.replacement': '대체 인력 연결', 'participation.transfer': '부서 이동',
  'payroll.calculate': '인건비 계산', 'payroll.recalculate_after_payment': '지급 후 재계산', 'payroll_rule.create': '계산 규칙 등록',
  'person.resident_num.view': '주민번호 조회', 'person.update': '인적 정보 수정', 'retention.purge': '개인정보 파기', 'settlement.calculate': '중도 입·퇴사 정산',
  'signed_document.download': '서명 문서 내려받기', 'signed_document.upload': '서명 문서 올리기', 'signed_document.void': '서명 문서 무효 처리',
  'submission.approve': '제출 승인', 'submission.draft.save': '제출 임시저장', 'submission.official_doc.attach': '공문 첨부', 'submission.reject': '제출 반려', 'submission.submit': '제출',
  'submitted_row.update': '제출 행 수정', 'user.create': '계정 생성', 'user.lock': '계정 잠금', 'user.update': '계정 수정',
  'work_item.create': '업무 생성', 'work_item.status': '업무 상태 변경', 'work_item.ex02_deferred': '자격 신고 업무 보류', 'work_item.export_deferred': '양식 업무 보류',
  'agency_reminder.sent': '기관 마감 알림 발송', 'agency_reminder.no_recipient': '기관 마감 알림 받는 사람 없음',
  'deadline_reminder.sent': '마감 독촉 알림 발송', 'deadline_reminder.no_recipient': '마감 독촉 알림 받는 사람 없음', 'deadline_reminder.skipped': '마감 독촉 알림 건너뜀',
  'agency_deadline.update': '기관 마감 수정', 'payroll_rule.update': '계산 규칙 수정', 'ocr_result.review': '스캔 판독 결과 확인', 'bulk_registration.file': '일괄 등록 파일 생성',
  'submission_delegation.create': '대리 제출 지정', 'submission_delegation.revoke': '대리 제출 해제', 'submission_delegation.submit': '대리 제출',
  'submission_targets.adjust': '제출 대상 조정', 'submission_targets.confirm': '제출 대상 확정', 'submission_targets.refresh': '제출 대상 새로고침',
  'validation_issue.confirm': '검증 오류 확인',
}
const AUDIT_TARGET = {
  attendance: '출결', deadline_reminder: '마감 독촉 알림', agency_reminder_delivery: '기관 마감 알림', change_detection: '전월 대비 변경', deadline_schedule: '마감 일정', agency_deadline: '기관 마감', data_source_file: '올린 파일',
  export_file: '제출 양식 파일', export_format: '제출 양식', insurance_record: '4대보험 고지', insurance_report: '자격 신고', insurance_workplace: '사업장',
  mid_term_settlement: '중도 정산', monthly_payroll: '월 급여', notification: '알림', ocr_result: '스캔 판독 결과', participation: '참여', participation_replacement: '대체 인력',
  payroll_rule_setting: '계산 규칙', person: '인적 정보', signed_document: '서명 문서', submission: '부서 제출', submission_version: '제출 버전', submitted_row: '제출 행',
  user_account: '계정', validation_issue: '검증 오류', work_item: '업무', retention: '개인정보 파기',
}
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/
// 서버 값을 읽을 수 있게 바꾼다. 내부 번호(ID)는 계정이면 이름으로, 아니면 '내부 번호'로만 보이고 전체 값은 마우스를 올리면 보인다.
function AuditVal({ k, x, who, depts }) {
  if (x === undefined) return '-'
  if (x === null || x === '') return <span className="muted">(비어 있음)</span>
  if (typeof x === 'boolean') return x ? '예' : '아니요'
  if (Array.isArray(x) && x.every((v) => v === null || typeof v !== 'object')) return x.length ? x.map((v, i) => <span key={i}>{i > 0 && ', '}<AuditVal k={k} x={v} who={who} depts={depts} /></span>) : <span className="muted">(없음)</span>
  if (typeof x === 'object') {
    return (
      <details className="audit-raw">
        <summary className="muted">상세 데이터 보기</summary>
        <pre>{JSON.stringify(x, null, 2)}</pre>
      </details>
    )
  }
  const v = String(x)
  if (UUID.test(v)) return who[v] || <span className="muted" title={v}>내부 번호</span>
  if (ISO_TIME.test(v)) return dt(v)
  if (/department_code/.test(k)) return depts?.get(v) ?? v
  if (/project_code/.test(k)) return projName(depts, v)
  if (k === 'role') return ROLE[v] ?? v
  if (k === 'insurance_type') return INSURANCE[v] ?? v
  // 바뀐 항목 목록(field·fields)은 값이 필드 이름이므로 항목 이름표로 바꾼다
  if (k === 'field' || k === 'fields') return AUDIT_FIELD[v] ?? v
  return AUDIT_VALUE[v] ?? LABEL[v]?.[0] ?? WORK_KIND[v] ?? v
}
// 바뀐 항목만 전·후로 나란히 보여 준다
function AuditChange({ before, after, who, depts }) {
  const keys = [...new Set([...Object.keys(before || {}), ...Object.keys(after || {})])]
  const changed = keys.filter((k) => JSON.stringify(before?.[k]) !== JSON.stringify(after?.[k]))
  if (!changed.length) return <span className="muted">-</span>
  return (
    <details>
      <summary className="muted">{changed.length}개 항목</summary>
      <table className="audit-chg">
        <thead><tr><th>항목</th><th>전</th><th>후</th></tr></thead>
        <tbody>{changed.map((k) => (
          <tr key={k}>
            <td title={k}>{AUDIT_FIELD[k] ?? k}</td>
            <td><AuditVal k={k} x={before?.[k]} who={who} depts={depts} /></td>
            <td><b><AuditVal k={k} x={after?.[k]} who={who} depts={depts} /></b></td>
          </tr>
        ))}</tbody>
      </table>
    </details>
  )
}

export function AuditLogs({ embedded }) {
  const [f, setF] = useState({ target_type: '', target_id: '' })
  const [offset, setOffset] = useState(0)
  const logs = useApi('/api/audit-logs', { ...f, limit: 50, offset })
  // 처리자는 ID로만 오므로 계정 목록과 맞춰 이름을 보여 준다(감사 로그는 관리자만 보므로 계정 목록을 볼 수 있다)
  const users = useApi('/api/users')
  const depts = useDeptNames()
  const who = Object.fromEntries((users.data || []).map((u) => [u.id, `${displayName(u.name)} (${u.username})`]))
  // 표 검색이 보이는 이름으로도 찾을 수 있게 이름을 행에 붙여 둔다
  const rows = logs.data?.map((r) => ({
    ...r,
    action_name: AUDIT_ACTION[r.action] ?? r.action,
    target_name: AUDIT_TARGET[r.target_type] ?? r.target_type,
    actor_name: r.actor_id ? who[r.actor_id] ?? `알 수 없는 계정 (${r.actor_id.slice(0, 8)})` : '시스템 자동 처리',
  }))
  return (
    <>
      {!embedded && <PageHead tag="NFR-10" title="감사 로그" desc="개인정보 조회·출력, 수정, 승인 등 모든 중요 행위가 남습니다. 표 검색으로 처리자·행위를 찾을 수 있습니다." />}
      <Card title="기록" actions={<div className="filters">
        <select className="input sm" value={f.target_type} aria-label="대상 종류" onChange={(e) => { setOffset(0); setF({ ...f, target_type: e.target.value }) }}>
          <option value="">모든 대상</option>
          {Object.entries(AUDIT_TARGET).sort((a, b) => a[1].localeCompare(b[1], 'ko')).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        {f.target_id && <button type="button" className="btn sm" onClick={() => { setOffset(0); setF({ ...f, target_id: '' }) }} title={f.target_id}>한 대상만 보는 중 · 해제</button>}
      </div>}>
        <Table {...logs} rows={rows} columns={[
          { key: 'created_at', label: '시각', render: (r) => dt(r.created_at) },
          { key: 'actor_name', label: '처리자' },
          { key: 'action_name', label: '행위', render: (r) => <span title={r.action}>{r.action_name}</span> },
          // 대상은 내부 번호 대신 종류만 보이고, 누르면 같은 대상의 기록만 모아 본다
          { key: 'target_name', label: '대상', render: (r) => <button type="button" className="link-btn" title="이 대상의 기록만 보기" onClick={() => { setOffset(0); setF({ target_type: r.target_type, target_id: r.target_id }) }}>{r.target_name}</button> },
          { key: 'reason', label: '사유' },
          { key: 'chg', label: '변경 내용', sort: false, render: (r) => <AuditChange before={r.before} after={r.after} who={who} depts={depts} /> },
        ]} />
        <Pager offset={offset} setOffset={setOffset} count={logs.data?.length} />
      </Card>
    </>
  )
}

export function SystemErrors() {
  const [kind, setKind] = useUrlState('kind')
  const [offset, setOffset] = useState(0)
  const errs = useApi('/api/system-errors', { kind, limit: 50, offset })
  return (
    <>
      <PageHead tag="NFR-18" title="오류 이력" desc="오류 메시지는 개인정보가 섞일 수 있어 종류와 코드 위치만 보입니다. 같은 오류가 반복되면 시각과 위치를 Back 담당자에게 알려 주세요." />
      <Card title="오류" actions={<select className="input sm" value={kind} onChange={(e) => { setOffset(0); setKind(e.target.value) }} aria-label="종류">
        <option value="">전체</option><option value="server_error">API 오류</option><option value="task_failure">작업 실패</option>
      </select>}>
        <Table {...errs} rows={errs.data} empty="기록된 오류가 없습니다." columns={[
          { key: 'created_at', label: '시각', render: (r) => dt(r.created_at) },
          { key: 'kind', label: '종류', render: (r) => <Badge v={r.kind === 'task_failure' ? 'needs_review' : 'rejected'}>{r.kind === 'task_failure' ? '작업 실패' : 'API 오류'}</Badge> },
          { key: 'source', label: '발생', render: (r) => <span className="mono">{r.source}</span> },
          { key: 'error_type', label: '오류 종류', render: (r) => <span className="mono">{r.error_type}</span> },
          { key: 'location', label: '위치', render: (r) => <span className="mono">{r.location}</span> },
        ]} />
        <Pager offset={offset} setOffset={setOffset} count={errs.data?.length} />
      </Card>
    </>
  )
}

function Pager({ offset, setOffset, count }) {
  return (
    <div className="card-head" style={{ borderTop: '1px solid var(--border)', borderBottom: 0, justifyContent: 'flex-end' }}>
      <button className="btn sm" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 50))}>이전</button>
      <button className="btn sm" disabled={count < 50} onClick={() => setOffset(offset + 50)}>다음</button>
    </div>
  )
}

export function Retention() {
  const [modal, open] = useModal()
  const p = useApi('/api/retention/preview')
  const d = p.data
  const purge = () => open({
    title: '지금 파기', danger: true,
    intro: `보유기간이 지난 자료를 되돌릴 수 없게 지웁니다. 대상: 사람 ${d.people}명, 제출 행 ${d.submitted_rows}건, 파일 ${d.files}개.`,
    fields: [REASON], submitLabel: '파기',
    onSubmit: async (v) => { const r = await api.post('/api/retention/purge', v); p.reload(); return `${r.people}명, 파일 ${r.files}개를 파기했습니다.` },
  })
  return (
    <>
      <PageHead tag="NFR-08" title="개인정보 파기" desc={d ? `보유기간 ${d.retention_years}년 · 기준일 ${d.cutoff} 이전 자료. 매월 자동으로 파기됩니다.` : ''}>
        <button className="btn danger" disabled={!d || !(d.people + d.submitted_rows + d.files)} onClick={purge}>지금 파기</button>
      </PageHead>
      <div className="grid grid-4">
        <Stat label="파기 대상 인원" value={num(d?.people)} unit="명" />
        <Stat label="제출 행" value={num(d?.submitted_rows)} unit="건" />
        <Stat label="파일" value={num(d?.files)} unit="개" />
      </div>
      {modal}
    </>
  )
}
